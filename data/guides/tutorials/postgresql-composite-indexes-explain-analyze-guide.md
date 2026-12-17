---
title: 'PostgreSQL Composite Indexes: Read EXPLAIN ANALYZE and Choose Column Order'
date: '2026-12-17'
lang: 'en'
category: 'tutorials'
tags: ['postgresql', 'sql', 'indexes', 'explain-analyze', 'query-optimization']
summary: 'Learn how to choose PostgreSQL composite B-tree index columns, inspect EXPLAIN ANALYZE plans, and validate a query optimization without misleading benchmarks.'
draft: false
---

A PostgreSQL query can filter a small set of orders and still read far more data than expected. Adding a single-column index often helps, but it is not a universal fix: the query may filter on two fields, request newest rows first, and stop after a small limit. A **composite B-tree index** can sometimes support all three requirements without an extra sort.

The interesting question is not simply whether to add more columns. It is **which columns belong in the index, in which order, and how to establish that the index improved the actual workload**. An index consumes disk space and increases write and maintenance work. PostgreSQL's planner might correctly choose a sequential scan even when a candidate index exists.

This tutorial builds a disposable example on PostgreSQL 16, explains a baseline plan, creates one candidate composite index, and shows how to inspect the result with \`EXPLAIN (ANALYZE, BUFFERS)\`. It uses a predictable test-data generator, but does **not** present invented timings, execution plans, or speedup percentages. Run the commands in your own database to obtain observations.

## 1. Prerequisites and a safe testing boundary

Use PostgreSQL 16 and its \`psql\` client; the main B-tree principles are relevant to other supported PostgreSQL versions, but examples and reference links below target version 16. You need permission to create a temporary practice database or an isolated schema and to create indexes. Use a disposable development instance, not production.

The SQL shown here changes tables and can create substantial disk I/O. Even \`EXPLAIN ANALYZE\` **executes** the statement: testing an UPDATE, DELETE, or INSERT that way can change data. The examples use SELECT only. On production systems, obtain permission and review the execution risk before creating large indexes or running repeated scans.

Start with an empty database of your own:

~~~bash
createdb index_lab
psql -v ON_ERROR_STOP=1 -d index_lab
~~~

If \`createdb\` is not on your PATH, launch \`psql\` through your approved PostgreSQL installation. Never run the cleanup command later against a database you did not create for this guide.

An isolated test dataset is useful because real order tables may contain confidential customer information or different data distributions. The generated rows use artificial customer identifiers and order statuses only.

## 2. Create a reproducible query shape

Run these commands in \`psql\`. The table represents orders from many customers with three statuses and different creation times. A generated identity column supplies a stable unique key.

~~~sql
CREATE TABLE order_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id integer NOT NULL,
    status text NOT NULL,
    created_at timestamptz NOT NULL,
    amount_cents integer NOT NULL
);

INSERT INTO order_events (customer_id, status, created_at, amount_cents)
SELECT
    (g % 1000) + 1,
    CASE WHEN g % 10 = 0 THEN 'pending'
         WHEN g % 10 = 1 THEN 'cancelled'
         ELSE 'paid' END,
    TIMESTAMPTZ '2026-01-01 00:00:00+00'
        + (g * INTERVAL '1 minute'),
    (g % 25000) + 100
FROM generate_series(1, 100000) AS g;

ANALYZE order_events;
~~~

This creates 100,000 artificial rows. That is a setup size, **not a measured benchmark**. The built-in \`ANALYZE\` command refreshes statistics that PostgreSQL's planner uses to estimate row counts and costs. Automatic statistics collection may already be enabled, but explicitly analyzing a new bulk-loaded test table makes the example more predictable.

Here is the user-facing query we want to examine:

~~~sql
SELECT id, created_at, amount_cents
FROM order_events
WHERE customer_id = 42
  AND status = 'paid'
ORDER BY created_at DESC
LIMIT 20;
~~~

This combination has a recognizable shape: **equality predicates, followed by a sort on a timestamp, followed by a small LIMIT**. The desired index might allow PostgreSQL to seek a customer's paid orders and walk timestamps from newest to oldest.

There is one subtlety in this toy data. Customer 42 corresponds to generator values ending in 41, so its orders are always marked \`paid\`; customer and status are correlated. Real systems may have independent or partially correlated fields. A composite index can still be a useful candidate, but do not use this artificial distribution to claim a representative real-world speedup.

## 3. Establish the baseline with EXPLAIN ANALYZE

Before changing anything, capture the existing plan:

~~~sql
EXPLAIN (ANALYZE, BUFFERS, VERBOSE)
SELECT id, created_at, amount_cents
FROM order_events
WHERE customer_id = 42
  AND status = 'paid'
ORDER BY created_at DESC
LIMIT 20;
~~~

Ordinary \`EXPLAIN\` shows a proposed plan without running the query. Adding \`ANALYZE\` runs it and includes observed row counts and timing. \`BUFFERS\` reports buffer activity, useful for understanding whether repeated runs benefited from cached pages. \`VERBOSE\` adds details such as output columns. The planner can choose a different plan after statistics refreshes, configuration changes, or table growth.

Read the plan from the leaf nodes upward. Depending on machine settings and data characteristics, the baseline may use a \`Seq Scan\`, \`Sort\`, or another combination. The generated table has a primary-key index on \`id\`, but that does not provide an efficient search path for \`customer_id\` and \`status\`.

Record these properties without assuming their values:

- The scan node type, and whether its \`Filter\` removed many rows.
- Estimated \`rows\` versus \`actual rows\` at the relevant nodes.
- Whether a \`Sort\` node is present and which sort method it uses.
- The \`Buffers\` counters and total \`Execution Time\`.
- Planning time separately from execution time.

A lower cost estimate is not an actual elapsed-time measurement. Costs use planner units, while actual timing and buffer counts come from execution. A plan that contains an index scan is not automatically faster than one that uses a sequential scan.

## 4. Design the first composite B-tree index

PostgreSQL's documentation explains a key property of multicolumn B-tree indexes: restrictions on the leading columns are especially effective. Equality conditions on leading columns, followed by a condition on the first non-equality column, can limit the scanned region. An index can still be used without every leading predicate, but its efficiency depends on the access pattern and planner.

For our query, start with:

~~~sql
CREATE INDEX order_events_customer_status_created_idx
ON order_events (customer_id, status, created_at DESC);
~~~

Why this order?

First, \`customer_id\` identifies one customer. Second, \`status\` narrows that customer's orders. Both are equality conditions in the example query. Finally, \`created_at DESC\` aligns with the requested ordering within a fixed customer-and-status group. Under a suitable plan, PostgreSQL can read rows in the required timestamp order and stop when it has enough results.

For this specific query, reversing the first two equality columns could also be reasonable. Do not repeat the simplistic advice that “the most selective column always goes first.” **Leading-column reuse across other important queries** is often more important. For instance, an index starting with \`customer_id\` is more promising for customer-only lookups than one starting with \`status\`, all else being equal.

The requested \`SELECT\` also reads \`id\` and \`amount_cents\`. The initial index does not contain those values, so PostgreSQL may need heap reads. That is not a flaw by itself. Keeping indexes compact can be valuable for write-heavy systems.

## 5. Compare the plan after the index

Refresh statistics again and execute the same query shape:

~~~sql
ANALYZE order_events;

EXPLAIN (ANALYZE, BUFFERS, VERBOSE)
SELECT id, created_at, amount_cents
FROM order_events
WHERE customer_id = 42
  AND status = 'paid'
ORDER BY created_at DESC
LIMIT 20;
~~~

Look for an \`Index Scan\` or another index-backed strategy referencing the new index. An \`Index Cond\` shows which predicates constrain an index scan; a \`Filter\` may still remove rows after access. If the index provides the required order, the planner may omit a separate \`Sort\` node.

There is deliberately no example of “your output should take 2 ms.” PostgreSQL plan choices vary with row distribution, statistics, work memory, the proportion of qualifying rows, cached pages, storage and parallelism. Even two back-to-back executions are not comparable without considering warm versus cold caches.

For a practical comparison, keep the query parameters and environment stable. Run multiple repetitions, separate planning and execution time, inspect buffer counts, and capture the actual plan text for your records. If the index is not selected, review the estimates rather than immediately forcing index scans through session configuration.

Also verify the SQL returns the intended rows:

~~~sql
SELECT count(*) AS matching_rows
FROM order_events
WHERE customer_id = 42
  AND status = 'paid';

SELECT id, created_at, amount_cents
FROM order_events
WHERE customer_id = 42
  AND status = 'paid'
ORDER BY created_at DESC, id DESC
LIMIT 20;
~~~

The second query uses \`id\` as a deterministic tie-breaker. **Its order is not fully supported by the three-column index above** when multiple rows share the same timestamp: the planner might sort those ties. If stable pagination needs both keys, evaluate an index including \`id DESC\` at the end and measure that distinct query. Do not silently assume an index on timestamps defines order for tied values.

## 6. Understand equality, range conditions and index ordering

Consider a related reporting query:

~~~sql
SELECT id, created_at
FROM order_events
WHERE customer_id = 42
  AND status = 'paid'
  AND created_at >= TIMESTAMPTZ '2026-02-01 00:00:00+00'
ORDER BY created_at DESC
LIMIT 20;
~~~

This is a good conceptual match for the same index: two equalities followed by a range condition on \`created_at\`. The timestamp restriction can bound index navigation, while the descending order may allow the scan to stop early. Whether the optimizer chooses that path remains an empirical question.

Now remove the customer predicate:

~~~sql
SELECT id, created_at
FROM order_events
WHERE status = 'paid'
ORDER BY created_at DESC
LIMIT 20;
~~~

The leading \`customer_id\` column is no longer constrained. The index may be less attractive, because entries are ordered by customer before status and timestamp. For a frequently executed global “latest paid orders” query, a different index beginning with \`status\` might be a better candidate. One index rarely serves every filter combination optimally.

Remember that PostgreSQL can scan a B-tree in either direction. Declaring \`DESC\` on the timestamp makes the intended ordering explicit, but for a single trailing sort column under fixed leading equalities, a backward scan can sometimes satisfy the reverse order too. Mixed ascending/descending ordering across multiple non-fixed columns requires more careful index design.

## 7. Optional covering and partial indexes: trade-offs

A covering index can store additional values through \`INCLUDE\`:

~~~sql
-- Alternative design: create only after evaluating the base index.
CREATE INDEX order_events_customer_status_created_cover_idx
ON order_events (customer_id, status, created_at DESC)
INCLUDE (id, amount_cents);
~~~

This permits a possible index-only scan when the query's needed columns are all available from the index, but **index-only does not mean heap-free in every execution**. PostgreSQL still uses visibility information, and recently modified pages can require heap checks. The additional payload increases index size and write cost. Measure before retaining both indexes; overlapping indexes often waste space.

A partial index can focus on a frequent predicate:

~~~sql
-- Alternative for a workload dominated by paid-order lookups.
CREATE INDEX order_events_paid_customer_created_idx
ON order_events (customer_id, created_at DESC)
WHERE status = 'paid';
~~~

A partial index can be smaller, but query predicates must imply its condition for the planner to use it. Parameterized queries may complicate implication because the optimizer cannot always assume a parameter equals \`paid\`. Avoid building this index merely because it appears compact in a sample dataset.

In this tutorial, these statements are **alternatives**, not required steps. If you try them, compare each candidate against the baseline in separate controlled experiments. Adding all three indexes at once hides which design is necessary.

## 8. Common traps and troubleshooting

**“PostgreSQL still does a sequential scan.”** That may be correct for a tiny table, a filter matching much of the data, or expensive heap lookups. Confirm statistics with \`ANALYZE\`, check actual qualifying rows, and avoid treating an index as a requirement.

**“Estimated rows differ greatly from actual rows.”** Data skew, correlation, or stale statistics can distort estimates. In this generated dataset, \`customer_id\` and \`status\` are correlated by construction. Real workloads may need statistics investigation, and PostgreSQL supports extended statistics for some kinds of multicolumn dependencies. An index alone cannot correct every cardinality estimate.

**“The query became slower after indexing.”** Index creation adds maintenance cost to writes. A longer execution might reflect cache state, concurrent load, an unfortunate scan choice, or simply noise. Compare multiple runs and buffer activity under similar conditions rather than trusting one number.

**“ORDER BY is still sorting.”** Verify exact ordering requirements, additional tie-breakers, NULL ordering, expressions, collations and whether the index's leading columns are constrained. A similar-looking index may not match the requested order.

**“EXPLAIN ANALYZE is safe for any statement.”** No. It executes statements. For write operations, use an approved test environment; transactions can help contain some changes but do not make every side effect reversible, particularly external or nontransactional effects. Never try diagnostic UPDATE or DELETE commands on valuable data without a deliberate safety plan.

**“A bigger index is always better.”** Every added key or included column costs space and increases write amplification. Monitor workload-level latency, index size and write overhead, not only one SELECT.

## 9. Production rollout, alternatives and rollback

On large production tables, ordinary \`CREATE INDEX\` can interfere with writes. PostgreSQL documents \`CREATE INDEX CONCURRENTLY\` to reduce blocking of concurrent writes, with important caveats: it performs more work, cannot run inside a transaction block, and failures may leave an invalid index that requires inspection and cleanup. Schedule and monitor the operation according to your database change policy.

First inspect candidate size and validity in a test environment:

~~~sql
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'order_events';

SELECT pg_size_pretty(pg_relation_size(
  'order_events_customer_status_created_idx'::regclass
)) AS candidate_index_size;
~~~

For a production rollout, agree on the baseline query identifiers, permitted DDL, operational monitoring and rollback in advance. Test the same SQL with representative data and parameters. Consider a partial index for a hot subset, a differently ordered composite index for different queries, or no new index when a sequential scan is already efficient.

If you created only the main candidate in this disposable lab and want to remove it:

~~~sql
DROP INDEX IF EXISTS order_events_customer_status_created_idx;
~~~

If you also created either optional index, drop it explicitly by its own name. Do not copy these commands blindly to production: inspect dependencies and verify that no other workload relies on the index first. Dropping an index can make other queries slower.

Finally, **only when you are certain that \`index_lab\` is the disposable database created for this exercise**, exit \`psql\` and remove the database from your shell:

~~~bash
# Exit psql first using \q
dropdb index_lab
~~~

The database removal deletes the practice data. Never use it as generic cleanup against an existing database. If you need to preserve results, retain the test environment or export plans separately before removing it.

## 10. Verification checklist and further reading

A sound optimization report should identify the query shape and parameter values, the original plan, the new index definition, the new plan, observed rows, buffers and repeatable execution measurements. It should also state the write overhead and whether the index supports other common queries. Keep the evidence separate from the hypothesis.

The expected *qualitative* outcomes are understandable: an appropriate composite index can reduce scanning and may avoid sorting; an index that does not fit the filter or sort may never be selected. This guide's examples were reviewed against PostgreSQL 16 documentation, but **the SQL was not executed in a PostgreSQL server during editorial preparation**. No timing, row-count output, or plan screenshot is claimed.

For the related operational problem of identifying blocked queries, see [Find Blocking Sessions in PostgreSQL](/en/troubleshooting/find-blocking-sessions-postgresql/). If your application's startup is tied to database readiness, the [Docker Compose PostgreSQL Healthchecks tutorial](/en/tutorials/docker-compose-healthchecks-postgresql-startup-order/) addresses a different failure mode.

Official PostgreSQL references:

- [PostgreSQL 16: Multicolumn Indexes](https://www.postgresql.org/docs/16/indexes-multicolumn.html) — leftmost-column constraints and B-tree usage.
- [PostgreSQL 16: Using EXPLAIN](https://www.postgresql.org/docs/16/using-explain.html) — plan nodes, actual execution and measurement caveats.
- [PostgreSQL 16: CREATE INDEX](https://www.postgresql.org/docs/16/sql-createindex.html) — composite, included, partial and concurrent index definitions.
- [PostgreSQL 16: ANALYZE](https://www.postgresql.org/docs/16/sql-analyze.html) — planner statistics collection.

The correct result is not “an index scan at any cost.” It is a documented improvement that remains useful when data and production workloads change.
