---
title: 'Fix Redis WRONGTYPE Operation Against a Key Holding the Wrong Kind of Value'
date: '2026-12-29'
lang: 'en'
category: 'troubleshooting'
tags: ['redis', 'wrongtype', 'troubleshooting', 'spring-boot', 'caching']
summary: 'Diagnose Redis WRONGTYPE errors with TYPE and TTL, identify key collisions and serializer mismatches, and recover safely without blindly deleting production data.'
draft: false
---

A Redis command fails with `WRONGTYPE Operation against a key holding the wrong kind of value`. It may happen after changing a Spring Boot cache implementation, reusing a key name in another service, or running a list command against data written as a string. The error is precise: the command expects one Redis data type, but the key currently stores another. **It does not mean that Redis itself is corrupt.**

This guide shows how to identify the actual type, track down the writer, choose a safe recovery, and stop the problem from returning. The examples use standard Redis CLI commands applicable to Redis Open Source 6.2, 7.x and 8.x unless stated otherwise. Check the deployed server's command availability, ACL permissions, and client-library behavior before proceeding. The diagnostic commands were reviewed against official Redis documentation; **no live Redis server was available for the CLI examples in this article**. Commands that mutate data are marked explicitly.

## 1. Recognize the error and its scope

Redis stores one value of a particular data type at each key. Common types include strings, lists, sets, sorted sets, hashes and streams. A command works only with compatible types. For example, `GET` reads string values, `LRANGE` reads lists and `HGET` reads a field in a hash. Using `HGET` against a string key causes a type error rather than silently converting the key.

The official Redis [WRONGTYPE reference](https://redis.io/docs/latest/develop/reference/errors/common/wrongtype/) documents the message and notes that client libraries may wrap it in different exceptions. A Java client might surface a `JedisDataException`, a Lettuce exception, or an exception translated by a higher-level Spring Data Redis layer. The actionable evidence is the **Redis command and key**, not just the Java exception class.

There are several distinct possibilities:

- An application changed its data model from a string to a hash but kept the old key namespace.
- Two services generate the same Redis key, but one uses `SET` and the other `LPUSH` or `HSET`.
- A cache abstraction creates a string key that conflicts with a manually maintained list or hash.
- An operator connects to the wrong instance, database or cluster, seeing an unrelated key with the same name.
- A serialization change makes the value unreadable to the application. **Serialization problems can occur without WRONGTYPE** if Redis still sees the same underlying type.

Do not respond by running `FLUSHDB`, `FLUSHALL`, a broad `KEYS *` scan, or deleting an unfamiliar key. Those actions can damage unrelated workloads, hide the collision temporarily, or introduce avoidable latency.

## 2. Gather context before making changes

First establish which service, environment and key produced the error. Record the failing operation, sanitized key name, application version and approximate time. Avoid copying credentials, personal data or cached values into shared tickets or logs. If the exception message does not include a key, enable targeted application-level instrumentation for the operation in an approved environment; do not indiscriminately log Redis payloads.

Use a Redis CLI session authenticated through your organization's supported method. Examples below assume that `redis-cli` is already connected to the correct server and database. Prefer TLS and a scoped ACL account in production; do not put passwords on a shell command line. In Redis Cluster, commands must be routed to the correct key slot, so use the client/cluster endpoint that supports redirects where appropriate.

Check basic server identity and selected database without displaying values:

```redis
PING
INFO server
CLIENT INFO
```

`INFO server` includes server metadata; `CLIENT INFO` returns connection information on supported releases. Redis Cluster uses database zero, while a standalone deployment can expose multiple logical databases. Confirm the application uses the same endpoint, DB selection and key prefix as your diagnostic connection. `PING` alone only confirms connectivity, not that you selected the right data store.

For a known failing key, begin with read-only inspection:

```redis
TYPE app:orders:pending
EXISTS app:orders:pending
TTL app:orders:pending
```

`TYPE` returns the stored type or `none` if the key is absent. `EXISTS` returns whether the key currently exists. `TTL` reports seconds remaining, `-1` when the key exists without expiration, or `-2` when it no longer exists. These commands do not show the underlying data. A disappearing key or changing type is evidence of concurrent writers, expiration or recreation; retry carefully rather than assuming a single stable observation.

The official [TYPE command](https://redis.io/docs/latest/commands/type/) and [Redis keyspace guide](https://redis.io/docs/latest/develop/use/keyspace/) explain the model. The output must guide your next action: if the application executes `LRANGE` but `TYPE` returns `string`, reading it with `LRANGE` is invalid; do not guess the payload format from the key's name.

## 3. Match the command to the actual type

Choose a bounded, read-only command that matches the value. These are **examples to adapt**, not instructions to dump potentially sensitive production data:

| `TYPE` result | Typical compatible inspection | Common mismatch |
| --- | --- | --- |
| `string` | `STRLEN key` | `HGET`, `LRANGE`, `SMEMBERS` |
| `hash` | `HLEN key` | `GET`, `LRANGE` |
| `list` | `LLEN key` | `GET`, `HGET` |
| `set` | `SCARD key` | `GET`, `LRANGE` |
| `zset` | `ZCARD key` | `GET`, `HGET` |
| `stream` | `XLEN key` | `GET`, `LRANGE` |
| `none` | Recheck existence and writer | A stale log or key expiry |

For example, suppose your application calls `HGET app:account:42 name` but `TYPE app:account:42` says `string`. You can check its length, without retrieving the potentially sensitive value:

```redis
STRLEN app:account:42
TTL app:account:42
```

If the type is `hash`, investigate the actual argument list, the database selection and whether the key was replaced between your checks. A type read and a subsequent command are **not atomic**; another client can change the key in between. Redis module types and newer data structures may not fit this simple table. Rely on the deployed version's documentation before choosing a type-specific command.

Do not assume that a serialized JSON document is a Redis hash. `SET app:account:42 '{...}'` creates a Redis **string**, regardless of the characters inside. RedisJSON and other modules have separate commands and type semantics; applying plain `HGET` to their keys is not a supported conversion strategy.

## 4. Find the conflicting writer without blocking Redis

A repeated WRONGTYPE usually means an incorrect command path or **key-name collision**. Search application source for the exact key-building function, including cache names, prefixes, separators and tenant identifiers. Inventory every writer, not just the reader that throws the exception. Look for code paths using `SET`, `HSET`, `LPUSH`, `SADD`, and framework-managed cache operations on the same derived key.

If you must discover related keys and are authorized to inspect key names, use incremental scanning with a narrow pattern:

```redis
SCAN 0 MATCH app:orders:* COUNT 100
```

`SCAN` returns a new cursor and a batch of keys. Continue with the returned cursor until the cursor is `0`; one call is **not a complete search**. `COUNT` is a hint, not a strict batch size, and keys may appear more than once or change during iteration. The official [SCAN reference](https://redis.io/docs/latest/commands/scan/) explains these guarantees. Do not replace it with `KEYS *` in a busy production database; even `SCAN` has resource costs and should be scoped and throttled if needed.

If the collision only occurs during deployments, compare the producer and consumer release timelines and serializer settings. Other useful clues include a recent change from `StringRedisTemplate` to a hash-oriented repository, a renamed cache, or two environments accidentally sharing an endpoint. Logging a hash of the key name or a sanitized prefix often suffices; the actual payload is rarely necessary.

A subtle Spring Data Redis pitfall is mistaking **Java object serialization** for **Redis key type**. A serializer decides the bytes stored inside a Redis value, while APIs such as `opsForValue()`, `opsForHash()` and `opsForList()` select Redis commands with different type expectations. Changing a serializer alone does not convert existing Redis strings into hashes. Conversely, incompatible serializers may cause deserialization failures even when `TYPE` correctly reports `string`.

## 5. Reproduce the mechanism safely in a disposable database

Use a fresh, isolated Redis instance or an approved throwaway database, never a shared production key. The following snippet **changes data** under an example namespace. It documents the expected Redis behavior, but was not executed as part of this article:

```redis
SET demo:wrongtype:account "active"
TYPE demo:wrongtype:account
HGET demo:wrongtype:account status
```

The `TYPE` reply should be `string`; the `HGET` request is expected to fail with the WRONGTYPE error because the key holds a string rather than a hash. This result is described from the Redis command contract, not presented as a captured terminal log.

To demonstrate the compatible type, use a **different disposable key**, so the first example remains intact for inspection:

```redis
HSET demo:wrongtype:hash status active
TYPE demo:wrongtype:hash
HGET demo:wrongtype:hash status
```

Here, `TYPE` should be `hash` and `HGET` should retrieve `active`. Compare the two key definitions. Their names are arbitrary: the server enforces the actual type of the stored value, not a suffix in the key name.

Remove the disposable keys only after confirming they belong to your test and contain no shared data:

```redis
UNLINK demo:wrongtype:account demo:wrongtype:hash
```

`UNLINK` is a destructive write: the keys become inaccessible, with memory reclamation performed asynchronously. The official [UNLINK documentation](https://redis.io/docs/latest/commands/unlink/) describes this behavior. Do not copy the deletion command with production key names.

## 6. Choose a production-safe recovery

**Fix the writer or reader first.** If a producer uses a string while the consumer expects a hash, decide which representation is canonical. Modify and review the code path that disagrees with that contract; deploy it through the normal approval process. Document the Redis type for each shared key prefix, including ownership, expiration policy and serializer.

When old cached values are truly disposable, a migration may allocate a new versioned namespace such as `app:v2:account:42`. Roll out the new reader and writer together, keep the old namespace during a bounded compatibility period, and stop producing old keys. Versioned keys make rollback simpler than deleting arbitrary live keys. Set an explicit expiry on cache entries when the application semantics allow it.

If a key is durable application state rather than a cache, do **not** simply delete it. Plan an idempotent migration that reads the legacy representation using its correct command, validates the parsed value, writes the new representation to a different key, and switches readers after verifying completeness. Back up the data under your organization's recovery process. Cross-key migrations are not automatically atomic; consider concurrent writers, transaction semantics and cutover order. In Redis Cluster, multi-key transactional operations have additional key-slot constraints.

Even when a destructive replacement is authorized, check ownership and type immediately beforehand, and remember the time-of-check/time-of-use race. A successful `TYPE` check does not lock a key. If atomic conditional migration is required, design and test an appropriate Lua script or transaction for the deployed Redis version and topology rather than attempting a fragile sequence of CLI commands.

**Never use `FLUSHDB`, `FLUSHALL`, or broad wildcard deletions as a routine fix.** A transient cache recovery does not justify erasing unrelated user sessions, queues, rate-limit counters or application state. On managed services, deletion, backup and restore capabilities vary: follow service-specific runbooks.

## 7. Verify resolution and prevent recurrence

After the code or namespace change, verify both the **type** and the application's actual operation:

```redis
TYPE app:v2:account:42
TTL app:v2:account:42
```

Expect the type that matches the updated contract. The TTL depends on whether the key should expire; `-1` is not inherently a failure for durable keys. Then run an authorized, non-destructive application request that previously failed. Verify that new writes and reads agree, that the old key no longer receives writes, and that no other service still expects the legacy schema. Check error-rate telemetry for the specific command and namespace without logging values or exposing credentials.

A useful engineering regression test should cover these cases: an absent key; the expected type; a key accidentally created with an incompatible type; concurrent creation or replacement; and a cache entry written with the previous serializer. The test should assert meaningful application behavior, not just suppress the exception. Tests in an isolated Redis instance or container are stronger than mocking the Redis client because they exercise actual server type enforcement.

For prevention, give each key family a documented prefix, version, owner, Redis type and lifecycle. For example, reserve `app:session:str:*` for strings and `app:cart:hash:*` for hashes, while recognizing that naming conventions are **not server-side type constraints**. Add integration tests around shared key builders, especially when multiple languages or frameworks access the same Redis deployment.

## 8. Troubleshooting and rollback checklist

| Observation | Likely next step |
| --- | --- |
| `TYPE` says `none` | Check expiration, environment, database and concurrent recreation; reproduce with a controlled writer. |
| Key type differs from the command | Locate conflicting writers, align the schema, and migrate safely. |
| `TYPE` looks correct but Java still fails | Capture the real failing command/key and check serializer, mapping and timing. |
| Works locally but fails after deploy | Compare key prefixes, client databases, old cached values and deployment order. |
| Intermittent errors | Investigate multiple producers and races; repeated manual deletion only masks them. |
| ACL denies diagnostic commands | Request scoped read-only access rather than broadening production privileges. |
| Cluster behaves differently from standalone | Verify slot routing and database assumptions before interpreting results. |

Rollback means reverting the application to a representation it can still read, not necessarily restoring every key from an expired cache. If you introduced a versioned namespace and retained the old one, switch clients back through the normal deployment process while stopping incompatible writers. If you permanently deleted or overwrote state, recovery requires a tested backup or regeneration procedure; Redis does not offer an automatic undo for `UNLINK`. Document any data-loss risk before approving the change.

A useful escalation report contains the sanitized failing command, expected and observed `TYPE`, TTL, application release, client library, server version, topology and relevant timestamps. It does not require plaintext values, tokens, customer data or full Redis dumps.

## Official references and related guides

- [Redis: WRONGTYPE error](https://redis.io/docs/latest/develop/reference/errors/common/wrongtype/)
- [Redis: TYPE](https://redis.io/docs/latest/commands/type/)
- [Redis: Keyspace and data types](https://redis.io/docs/latest/develop/use/keyspace/)
- [Redis: SCAN](https://redis.io/docs/latest/commands/scan/)
- [Redis: UNLINK](https://redis.io/docs/latest/commands/unlink/)

For adjacent operational issues, see [PostgreSQL blocking sessions](/en/troubleshooting/find-blocking-sessions-postgresql/) or the full [troubleshooting collection](/en/troubleshooting/).
