---
title: 'Java HashMap get() Returns Null After Changing a Key: Diagnosis and Fix'
date: '2027-01-01'
lang: 'en'
category: 'troubleshooting'
tags: ['java', 'hashmap', 'equals', 'hashcode', 'mutable-keys']
summary: 'Find out why a Java HashMap lookup returns null after a key is modified, reproduce the failure, repair key design, and test safer immutable alternatives.'
draft: false
---

You put an entry into a Java `HashMap`, update one field on its key object, and then `map.get(key)` returns `null`. Even stranger, iterating over `entrySet()` still displays the entry. The map has not necessarily discarded the value. A mutable key may have violated the assumptions used to locate its entry.

This guide separates four different situations: a key changed after insertion; `equals()` and `hashCode()` disagree; a key is genuinely absent; and a key is associated with a **null value**. It provides a minimal reproduction, a tested Java program, diagnostic steps, a repair strategy, and prevention guidance. The examples use Java 8-compatible syntax and only the standard library; the executable program was compiled and run with the JDK version recorded in the editorial review. Java records are discussed as an option for Java 16 and later, but the runnable example does not require them.

The official [Map API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html) specifically warns that changing a key in a way that affects equality while it remains in a map leaves behavior unspecified. The [Object API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html) explains why consistent `equals()` and `hashCode()` results are essential. This is a programming-contract problem, not evidence of a corrupt JVM or a `HashMap` storage leak.

## 1. Recognize the symptom before changing data

A typical failure sequence has three steps:

1. Construct a key such as a customer reference with an editable `code` field.
2. Insert it using `map.put(key, value)` while `code` has its original value.
3. Change `code` and request `map.get(key)` again.

A lookup depends on the key's current hash and equality behavior. In the ordinary case, the original entry is indexed using the hash computed at insertion. Changing a participating field can cause a later lookup to search a different bucket or fail its stored-hash comparison. The exact layout is implementation-dependent; do not build recovery code around specific buckets or internal node fields.

Check the context before concluding that mutation is responsible:

| Observation | What it suggests | Next check |
| --- | --- | --- |
| `get(key) == null`, `containsKey(key) == true` | Key may intentionally map to `null` | Inspect the recorded value and insertion logic |
| `get(key) == null`, `containsKey(key) == false`, but entry iteration shows the key | Key's hash/equality may have changed | Compare fields before and after insertion |
| `get(new EquivalentKey(...)) == null` | Different equality/hash rules, mutation, or genuinely absent entry | Inspect both methods and input values |
| Intermittent behavior under concurrent updates | Unsupported unsynchronized access or key mutation | Reproduce in single-threaded isolation |

A `HashMap` permits null values. Therefore, `get()` returning null is ambiguous unless you also test `containsKey()` with a **stable, valid key**. When the key itself is mutated, even `containsKey()` can fail, so a false result does not establish that the entry was deleted. The [HashMap API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html) documents both null-valued mappings and synchronization restrictions.

## 2. Reproduce the bug with one intentionally bad key

The following deliberately unsafe key changes the value used in `hashCode()` and `equals()` after insertion:

```java
static final class MutableKey {
    private String code;
    MutableKey(String code) { this.code = code; }
    void setCode(String code) { this.code = code; }
    @Override public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof MutableKey)) return false;
        return java.util.Objects.equals(code, ((MutableKey) other).code);
    }
    @Override public int hashCode() { return java.util.Objects.hashCode(code); }
}
```

The key is not broken merely because it has a setter. It becomes unsuitable for use as a hash-based key **when the field that participates in its equality/hash identity changes while the key is stored**. Other mutable fields that do not influence either method may be safe to change, although immutable key types are easier to reason about.

A common source of the problem is using every property of a mutable entity in automatically generated `equals()` and `hashCode()` methods. Updating the display name, address, or state then unexpectedly changes its map identity. In a backend service this can happen across a DTO mapper, an ORM entity setter, or a cache population step. Identify the exact fields used for identity before selecting a fix.

## 3. Run a self-contained reproduction and regression test

Install a JDK (Java 8 or newer) and confirm the compiler and runtime are available:

```bash
java -version
javac -version
```

Save the following complete program as `HashMapMutableKeyDemo.java` and run:

```bash
javac HashMapMutableKeyDemo.java
java HashMapMutableKeyDemo
```

```java
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;

public class HashMapMutableKeyDemo {
    static final class MutableKey {
        private String code;
        MutableKey(String code) { this.code = code; }
        void setCode(String code) { this.code = code; }
        @Override public boolean equals(Object other) {
            if (this == other) return true;
            if (!(other instanceof MutableKey)) return false;
            return Objects.equals(code, ((MutableKey) other).code);
        }
        @Override public int hashCode() { return Objects.hashCode(code); }
        @Override public String toString() { return "MutableKey(" + code + ")"; }
    }

    static final class StableKey {
        private final String code;
        StableKey(String code) { this.code = Objects.requireNonNull(code); }
        @Override public boolean equals(Object other) {
            if (this == other) return true;
            if (!(other instanceof StableKey)) return false;
            return code.equals(((StableKey) other).code);
        }
        @Override public int hashCode() { return code.hashCode(); }
    }

    static void check(boolean condition, String label) {
        if (!condition) throw new AssertionError(label);
    }

    static void testMutationFailure() {
        Map<MutableKey, String> map = new HashMap<>();
        MutableKey key = new MutableKey("account-A");
        map.put(key, "saved");
        check("saved".equals(map.get(key)), "initial lookup");
        key.setCode("account-B");
        check(map.get(key) == null, "mutated key is not found");
        check(!map.containsKey(key), "mutated key lookup misses");
        check(map.size() == 1, "entry was not removed");
        check(map.entrySet().iterator().next().getKey() == key,
              "the entry still references the same key object");
    }

    static void testStableKey() {
        Map<StableKey, String> map = new HashMap<>();
        map.put(new StableKey("account-A"), "saved");
        check("saved".equals(map.get(new StableKey("account-A"))),
              "equal immutable key retrieves value");
        check(map.get(new StableKey("account-B")) == null,
              "different identity is absent");
    }

    static void testExplicitNullValue() {
        Map<String, String> map = new HashMap<>();
        map.put("present-but-null", null);
        check(map.get("present-but-null") == null, "null value");
        check(map.containsKey("present-but-null"), "null mapping exists");
        check(!map.containsKey("missing"), "missing key is distinct");
    }

    public static void main(String[] args) {
        testMutationFailure();
        testStableKey();
        testExplicitNullValue();
        System.out.println("All HashMap key checks passed");
    }
}
```

The program uses a deliberately selected pair of distinct string values to make the broken lookup reproducible on a standard JDK. **A changed key does not guarantee a visible miss for every possible input**: different hash codes can collide or resolve to the same table index, and the result is not specified by the `Map` contract. The test verifies the illustrated case, not a universal promise that every key mutation returns null.

A successful run prints `All HashMap key checks passed`; if a check fails, the program throws `AssertionError` and does not print that line. Nothing here modifies an external service or database. The small test is intended for isolated diagnosis, not a benchmark or evidence that an application's thread-safety issues are solved.

## 4. Find which field makes the lookup unstable

Start with the creation and insertion sites. Search your codebase for the construction of map keys, calls to `put()`, and setters or mapping code that later touch those same objects. Review inherited methods as well as methods generated by IDEs, Lombok, or records. Record the fields used in `equals()` and `hashCode()`; they should describe the same logical identity.

Use an IDE debugger to compare the key's identity fields just before insertion and at the failed lookup. You can also temporarily log a safe diagnostic fingerprint:

```java
System.out.println("key hash before insertion: " + key.hashCode());
// Insert the key, then inspect any application changes to its identity fields.
System.out.println("key hash at lookup: " + key.hashCode());
```

Do not print secrets, tokens, personally identifiable data, or complete cache values. Hash codes are only diagnostic hints: two different keys can share a hash, and a matching hash does not prove equality. If you can reproduce only in production, add bounded, access-controlled instrumentation to a non-sensitive staging environment first rather than dumping every entry from a large map.

Test `equals()` for reflexivity, symmetry, and transitivity; verify equal keys have equal hash codes. The converse is *not* required. A different but equal key should retrieve a value when the map's state and key contracts are valid. If `get()` returns null while `containsKey()` returns true, inspect whether the value was intentionally null before diagnosing mutation.

Do not use `entrySet()` iteration as a long-term replacement for `get()`. It scans entries in `O(n)` time and does not restore the map's key contract. Iteration is a useful observation in a controlled diagnostic session, not a safe production workaround.

## 5. Fix the model: use a stable identity as the map key

The most reliable fix is a value object whose equality-relevant fields cannot change. In Java 8, use a final class with final fields and matching equality/hash implementations, as in `StableKey` above. Defensive copying is also necessary when those fields refer to mutable arrays, lists, or date objects. Making the top-level reference final is insufficient if the referenced state remains mutable.

When available, Java records provide concise data-carrier types. For example, with Java 16 or later:

```java
record CustomerKey(String customerId, String region) {
    CustomerKey {
        java.util.Objects.requireNonNull(customerId);
        java.util.Objects.requireNonNull(region);
    }
}
```

This record is stable because both components are strings. Records are **shallowly immutable**: a record containing a mutable list would still require a defensive copy or a different key design. Avoid using database entity objects as hash keys when their equality-relevant state can change during persistence or mapping.

Often a map keyed by a validated string identifier is sufficient and simpler. An immutable identifier also makes cache invalidation explicit: if a business object's ID changes, that is a change of identity, not merely a property setter.

## 6. Repair a map that already contains mutated keys

**Preferred option: rebuild the map from authoritative source data** using validated immutable keys. This is especially important if keys have already changed and the map may contain logical duplicates or entries created under conflicting equality identities. Take a snapshot under suitable synchronization or stop writes before rebuilding. Decide and document how duplicate identities should be handled; do not silently discard one entry.

For an isolated, single-threaded map where you still control the key **before** it changes, perform remove, modify, and reinsert in that order:

```java
// Only do this while oldKey is still unchanged and findable.
String value = map.remove(oldKey);
// Change the underlying object only after it is no longer a map key.
// Insert using a new immutable key that represents the new identity.
```

This snippet is an ordering reminder, not a complete migration utility. A null return from `remove()` can mean there was no mapping or that its value was null; check existence *before* removing if the distinction matters. If the key **has already changed**, ordinary `remove(mutatedKey)` can miss the entry. Do not assume that putting the same object under its new hash repairs the old entry: that can produce multiple internal mappings referencing the same mutable object.

If you cannot rebuild from source, a carefully controlled migration can walk `entrySet()`, copy every value into a fresh map under new stable keys, and resolve duplicates explicitly before switching references. Preserve the old map until verification succeeds. Avoid structural changes to the original map during a for-each iteration except those explicitly supported by its iterator. In a concurrent service, synchronize around the whole migration or design a safe cutover; `HashMap` is not thread-safe for unsynchronized structural writes.

### Verification and rollback

After rebuilding, verify the expected entry count, sample representative keys (including before/after update cases), null-value policy, and domain-specific uniqueness constraints. Re-run the original failed operation. Do not depend on iteration order for verification: `HashMap` does not promise a stable encounter order.

Rollback by keeping an untouched snapshot or reconstructible source, restoring the previous application release only if its key design is safe for the previous data. A rollback of *code alone* cannot repair entries that were already indexed under mutated keys. If recovery is from a persistent cache, use a documented invalidation and reload plan rather than broadly clearing unrelated cache namespaces.

## 7. Other causes that look similar

If the problem persists after changing key design, inspect these alternatives:

- **Wrong object for lookup:** two objects may look similar in debugger output while differing in identity fields. Test actual equality and hash contracts, not `toString()` output.
- **Broken custom implementation:** `equals()` compares one set of fields while `hashCode()` uses another, or either method depends on time or external state. Make both deterministic for the key's lifetime.
- **Null mappings:** `get()` is ambiguous when values may be null; pair with `containsKey()` only after confirming a stable key.
- **Concurrency:** `HashMap` requires external synchronization for concurrent structural modification. Switching to `ConcurrentHashMap` does not make mutable keys safe, and it does not permit null values.
- **Serialization boundaries:** a deserialized or reconstructed key may not compare equal to the original object if equality is based on reference identity. Define an explicit domain identity where appropriate.

Do not use `IdentityHashMap` as a generic solution: it changes equality semantics to object identity and is intended for specialized cases. Consult its [official API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/IdentityHashMap.html) before considering it. Likewise, moving to `TreeMap` does not generally solve mutable-key problems; mutation can violate ordering assumptions there instead.

## 8. Prevention checklist and related guides

At code-review time, ask whether a field participating in key equality can ever change through a setter, mapper, framework lifecycle, or nested mutable object. Prefer stable identifiers and defensive copies. Add a unit test that inserts a key and verifies a separately constructed equal key can retrieve it after unrelated fields change. Add negative tests for absent keys and explicitly null values. Document ownership when a map is shared across threads.

For a different kind of hash-based problem, see [Prefix Sum and HashMap in Java](/en/tutorials/prefix-sum-hashmap-java-count-subarrays/); it uses stable integer sums as keys. For another Java algorithm using ordered data, see [Binary Search Boundaries in Java](/en/tutorials/binary-search-lower-upper-bound-java/). You can also browse the [troubleshooting collection](/en/troubleshooting/).

## Official references

- [Oracle Java 21 Map API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html) — explicit warning about mutable keys and equality.
- [Oracle Java 21 HashMap API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html) — null values, key lookup and threading notes.
- [Oracle Java 21 Object API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html) — `equals()` and `hashCode()` contracts.
- [Oracle Java 21 IdentityHashMap API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/IdentityHashMap.html) — identity-based comparison as a different, specialized contract.
