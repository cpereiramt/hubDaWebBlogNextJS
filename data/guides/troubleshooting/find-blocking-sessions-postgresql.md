---
title: 'How to Find Blocking Sessions in PostgreSQL'
date: '2026-12-01'
lang: 'en'
category: 'troubleshooting'
tags: ['postgresql', 'sql', 'database', 'locking']
summary: 'Find which PostgreSQL session is blocking a query, follow the lock queue, and verify recovery using pg_stat_activity and pg_blocking_pids.'
draft: false
---

An UPDATE that usually finishes in milliseconds can spend most of its time waiting for another transaction. A schema migration can cause a similar symptom across many requests. Start by finding the waiting backend and the session ahead of it. With that evidence, you can decide whether to let the work finish, roll back an abandoned transaction, or change how a migration acquires its locks.

The examples target PostgreSQL 18. Use a separate connection to the same primary and database as the affected workload, with autocommit enabled for diagnostics. For visibility across roles, use an approved monitoring role with access to activity details, such as a role granted `pg_read_all_stats`. Ordinary roles can see full details for their own sessions and may see restricted fields for other sessions. The SQL examples were reviewed against the PostgreSQL 18 documentation.

## 1. Confirm the query is waiting for a lock

Capture a fresh view while the incident is happening. Use this read-only query from a separate connection:

```sql
SELECT pid,
       application_name,
       usename,
       wait_event,
       clock_timestamp() - query_start AS statement_age,
       clock_timestamp() - xact_start AS transaction_age
FROM pg_stat_activity
WHERE datname = current_database()
  AND wait_event_type = 'Lock'
ORDER BY query_start NULLS LAST;
```

Each row identifies a session currently waiting for a heavyweight lock. `statement_age` measures time since the statement started. It can include work done before the wait. A `transactionid` wait can appear when a statement tries to update a row changed by another uncommitted transaction. A `relation` wait points toward a lock on a relation, such as a table or index. The wait event helps narrow the investigation. The next query identifies blockers.

An empty result calls for a fresh sample during the symptom and a check of your database and role. An application request can also wait for a pool connection before PostgreSQL receives any SQL. An active backend waiting on I/O needs a different investigation. If you keep the monitoring connection inside a transaction, statistics views can reuse information across queries. End that transaction before collecting another sample.

## 2. Find the blocker and follow the queue

The query below samples the direct blockers for each lock waiter in the current database. It omits raw SQL text, which can contain values that should stay out of incident tickets and logs.

```sql
WITH waiters AS MATERIALIZED (
    SELECT pid, application_name, pg_blocking_pids(pid) AS blocker_pids
    FROM pg_stat_activity
    WHERE datname = current_database()
      AND wait_event_type = 'Lock'
)
SELECT DISTINCT
       w.pid AS waiting_pid,
       w.application_name AS waiting_app,
       p.pid AS blocking_pid,
       b.application_name AS blocking_app,
       b.usename AS blocking_role,
       b.backend_start AS blocking_backend_start,
       b.state AS blocking_state,
       b.wait_event_type AS blocking_wait_type,
       b.xact_start AS blocking_transaction_started
FROM waiters AS w
CROSS JOIN LATERAL unnest(w.blocker_pids) AS p(pid)
LEFT JOIN pg_stat_activity AS b ON b.pid = p.pid
ORDER BY waiting_pid, blocking_pid;
```

Read each row as **waiting PID → blocking PID**. If a blocking PID also appears in the waiting column, follow that next edge. For example, when an application request waits behind a migration, and the migration waits behind an open reporting transaction, the reporting transaction is the first dependency to investigate. Canceling the queued migration can still be the right operational decision if it is safe to defer.

The function includes both conflicting lock holders and sessions waiting ahead in the queue. A blocker PID of zero indicates a prepared transaction holding a conflicting lock. In that case, ask the owner of the two-phase commit coordinator to investigate, using `pg_prepared_xacts` for context. Resolving a prepared transaction requires knowing the coordinator's intended outcome. A missing activity row for a nonzero PID can result from a session exiting during the sample. Capture a second sample before acting, and avoid tight polling because blocker lookups briefly take exclusive access to shared lock-manager state.

## 3. Interpret the blocker's state before intervening

- **Idle in transaction.** The client still has a transaction open while PostgreSQL waits for its next command. Look for a missing commit or rollback, a paused debugger, or application code doing network I/O between SQL statements. Ask the owner to close the transaction deliberately. A rollback discards its uncommitted work.
- **Active.** Check the blocker’s own wait type and how long its transaction has been open. It may be progressing, or it may itself be blocked. If the owner cancels the active statement, follow up on the transaction outcome and recheck the queue.
- **Queued migration.** If a DDL statement requires an exclusive lock, later traffic can wait behind it while the migration itself waits for an older transaction. Verify the chain and coordinate pausing or canceling the migration before scheduling another attempt.

Match the PID to its backend start time, application name, and role immediately before any administrative action. If a client cannot close an abandoned transaction, session termination should go through the database operator. Termination disconnects the client and can roll back its uncommitted changes. Once a blocker clears, rerun both diagnostic queries and verify that the affected request or job recovers at the application layer. Check for failed requests that need reconciliation before retrying writes.

## 4. Reproduce a row-lock wait in a disposable database

Open three separate connections to the same disposable database with the same test role. First, in session A, create and seed a dedicated table. Keep client autocommit on so the setup becomes visible to the other sessions.

```sql
CREATE SCHEMA lock_wait_demo;
CREATE TABLE lock_wait_demo.counter (
    id integer PRIMARY KEY,
    value integer NOT NULL
);
INSERT INTO lock_wait_demo.counter (id, value) VALUES (1, 0);
```

In session A, begin a transaction and leave it open after the update:

```sql
BEGIN;
UPDATE lock_wait_demo.counter SET value = value + 1 WHERE id = 1;
SELECT pg_backend_pid() AS session_a_pid;
```

In session B, run a competing update. The timeout gives you up to one minute to inspect the wait in session C:

```sql
BEGIN;
SET LOCAL lock_timeout = '60s';
UPDATE lock_wait_demo.counter SET value = value + 10 WHERE id = 1;
```

While session B is waiting, run the blocker query from section 2 in session C. Expect the result to show B as the waiter and A as its blocker. A should appear idle in transaction after its last statement finishes. A plain read of the row from C can still access the last committed value during this row-level write conflict.

Run `ROLLBACK;` in A to release the lock and discard its increment. If B has yet to time out, its UPDATE can now finish. Run `ROLLBACK;` in B as well, whether its UPDATE finished or timed out. In C, verify that the wait disappears and the committed value is still zero, then remove the test objects:

```sql
SELECT value FROM lock_wait_demo.counter WHERE id = 1;
DROP TABLE lock_wait_demo.counter;
DROP SCHEMA lock_wait_demo;
```

If you missed the sampling window, roll back both transactions before repeating the two UPDATE steps.

## 5. Reduce the chance of another queue

Keep transactions short. Move network calls and user interactions outside the transaction where application semantics permit it. For batch jobs, inspect the actual commit boundary. Smaller independently committable chunks can reduce lock hold time, but they also change partial-progress and restart behavior. Review idempotency and recovery before changing the chunk size.

For a transactional migration, set a bounded wait inside the migration tool's transaction before the lock-acquiring statement. For example:

```sql
SET LOCAL lock_timeout = '3s';
```

Choose the budget for the workload. The timeout applies per lock acquisition, so it does not bound the entire migration. If it fires, roll back the failed transaction and assess the queue before retrying. Configure `statement_timeout` separately when you also need an execution time budget. Transaction-local settings expire at transaction end, which matters for pooled connections. For a statement that must run outside a transaction block, use a dedicated migration connection with a session-scoped setting and close that connection afterward.

For related SQL tooling, see the [SELECT formatting guide](/en/tutorials/format-select-sql/).

## Official references

- [PostgreSQL 18 system information functions](https://www.postgresql.org/docs/18/functions-info.html)
- [PostgreSQL 18 activity monitoring and wait events](https://www.postgresql.org/docs/18/monitoring-stats.html)
- [PostgreSQL 18 table and row locks](https://www.postgresql.org/docs/18/explicit-locking.html)
- [PostgreSQL 18 client timeouts](https://www.postgresql.org/docs/18/runtime-config-client.html)
