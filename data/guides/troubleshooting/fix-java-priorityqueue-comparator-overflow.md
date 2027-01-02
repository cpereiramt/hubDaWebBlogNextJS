---
title: 'Fix Java PriorityQueue Wrong Ordering Caused by Comparator Overflow'
date: '2027-01-02'
lang: 'en'
category: 'troubleshooting'
tags: ['java', 'priorityqueue', 'comparator', 'integer-overflow', 'troubleshooting']
summary: 'Diagnose wrong PriorityQueue poll order caused by subtraction comparators, replace unsafe arithmetic with Integer.compare, and test min-heap and max-heap behavior.'
draft: false
---

A Java integer priority queue seems to work for small values, yet a negative extreme or a very large positive number suddenly appears at the wrong end of the queue. A common cause is a comparator that returns `a - b` or `b - a`. Those expressions look like comparisons, but they are arithmetic performed in 32-bit signed integers. When subtraction overflows, its result can have the opposite sign from the correct comparison.

This troubleshooting guide explains how to distinguish a **broken comparator** from normal `PriorityQueue` behavior, reproduce a failure, implement safe min-heap and max-heap ordering, and verify the fix with a standalone Java program. It also addresses `int[]` entries, tie-breaking, mutable priorities, iteration order, and production rollout. The examples use Java 8-compatible APIs and can be compiled with Java 21. No Spring Boot project or external library is required.

The relevant search intent is specific: *Java PriorityQueue wrong order comparator overflow*, *PriorityQueue b - a incorrect*, and *Java max heap Integer.MIN_VALUE*. A discussion of max-heap comparator overflow on [Stack Overflow](https://stackoverflow.com/questions/71328352/java-collections-reverseorder-vs-comparator) and another about [wrong `PriorityQueue` order](https://stackoverflow.com/questions/26784670/wrong-order-in-java-util-priorityqueue-and-specific-comparator) provide qualitative evidence that developers encounter these distinct problems. These discussions do not supply verified search volumes or SEO rankings.

## 1. Identify the symptom before changing code

First, decide what “wrong order” means. Java's priority queue is a heap, **not a fully sorted list**. `peek()` reports a highest-priority element according to its comparator; `poll()` removes it and restores the heap property. Printing the queue or iterating over it is **not** a sorted traversal, even when the comparator is correct. The [Java `PriorityQueue` API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html) explicitly warns that its iterator does not guarantee priority order.

| Observation | Likely explanation | First check |
| --- | --- | --- |
| `poll()` produces an obviously wrong minimum with extreme integers | Subtraction overflow or invalid comparator | Test the sign of `compare(MIN_VALUE, 1)` |
| `System.out.println(queue)` looks unsorted but repeated `poll()` is correct | Normal heap representation | Drain a copy with `poll()` |
| Large values appear first when small values were expected | Reversed comparator or accidental max-heap | Inspect comparator direction |
| Equal priorities appear in inconsistent order | Ties have no stable order guarantee | Add a deterministic secondary key |
| Order changes after a queued object's priority field is updated | Heap is not automatically re-ordered after mutation | Remove and reinsert, or use immutable entries |

A default priority queue of integers is a **min-heap**: the smallest integer is polled first. To obtain a max-heap, supply a reverse comparator. Neither behavior implies that `toString()`, `iterator()`, or `forEach()` provides sorted output.

## 2. Reproduce the overflow with two integers

Consider the tempting min-heap comparator:

```java
Comparator<Integer> unsafeMin = (a, b) -> a - b;
```

For ordinary values, it appears correct: `3 - 8` is negative, so `3` is placed before `8`. Now compare `Integer.MIN_VALUE` (−2,147,483,648) and `1`. The mathematical difference is −2,147,483,649, which does not fit in a Java `int`. Java integer arithmetic wraps, producing `2,147,483,647` instead: a **positive** result. The comparator falsely says that the smallest possible integer is greater than `1`.

The reverse expression is equally unsafe:

```java
Comparator<Integer> unsafeMax = (a, b) -> b - a;
```

Both functions can violate the comparator's sign contract. With some combinations they can also break transitivity; the heap algorithm is allowed to rely on a consistent ordering, so there is no reliable patch at the queue level. Avoid treating one incorrect sample ordering as a guarantee of exactly which invalid ordering will appear for all inputs and JDK builds.

Do not “fix” subtraction by calling `Math.abs(a - b)`, negating the result, or using `-Integer.compare(a, b)` out of habit. The first two do not define the intended ordering; negating an arbitrary comparator return value can overflow when it equals `Integer.MIN_VALUE`. Prefer reversing the *arguments* to `Integer.compare` or using the library's reverse comparator.

## 3. Use comparators that cannot overflow

The direct safe replacements are concise:

```java
Comparator<Integer> minOrder = Integer::compare;
Comparator<Integer> maxOrder = (a, b) -> Integer.compare(b, a);
PriorityQueue<Integer> minHeap = new PriorityQueue<>(minOrder);
PriorityQueue<Integer> maxHeap = new PriorityQueue<>(maxOrder);
```

For boxed integers, `Comparator.reverseOrder()` is another readable max-heap option:

```java
PriorityQueue<Integer> largestFirst =
    new PriorityQueue<>(Comparator.reverseOrder());
```

`Integer.compare` compares values without computing their difference. It returns the appropriate sign for all 32-bit integers, including both extremes. `Comparator.reverseOrder()` uses the reverse of natural ordering. The contracts are documented in the official [Java `Comparator` API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html) and [Java `Integer` API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Integer.html).

For arrays representing jobs, events, or coordinates, compare the specific priority field instead of subtracting array elements:

```java
PriorityQueue<int[]> jobs = new PriorityQueue<>(
    Comparator.<int[]>comparingInt(job -> job[1])
              .thenComparingInt(job -> job[0])
);
```

This orders jobs by ascending priority at index `1`, then breaks ties with the ID at index `0`. Validate every array's length before offering it to the queue; a comparator expecting `job[1]` will fail for shorter arrays. The comparator is not responsible for validating domain input.

To rank the highest priority first, use `Comparator.comparingInt(...).reversed()`, which reverses the whole comparison, or reverse just the selected key and retain the intended secondary ordering. Be explicit: reversing the whole comparator also reverses tie-breaking. If a priority value is a `long`, use `Long.compare` or `Comparator.comparingLong` instead of casting down to `int`.

## 4. Run a complete reproducible Java test

Save this class as `PriorityQueueComparatorFix.java`. It uses only standard Java APIs and checks both extreme inputs and ordinary values. Tests also distinguish the unsorted iterator from the ordered `poll()` contract. They intentionally verify that subtraction is invalid without assuming the queue's precise failure shape for every input.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.PriorityQueue;

public class PriorityQueueComparatorFix {
    static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    static List<Integer> drain(PriorityQueue<Integer> queue) {
        List<Integer> values = new ArrayList<>();
        while (!queue.isEmpty()) values.add(queue.poll());
        return values;
    }

    static List<Integer> expected(Integer[] values, boolean descending) {
        List<Integer> sorted = new ArrayList<>(Arrays.asList(values));
        Collections.sort(sorted);
        if (descending) Collections.reverse(sorted);
        return sorted;
    }

    static void verify(Integer[] input) {
        PriorityQueue<Integer> minHeap = new PriorityQueue<>(Integer::compare);
        PriorityQueue<Integer> maxHeap = new PriorityQueue<>(Comparator.reverseOrder());
        minHeap.addAll(Arrays.asList(input));
        maxHeap.addAll(Arrays.asList(input));
        check(drain(minHeap).equals(expected(input, false)), "min heap mismatch");
        check(drain(maxHeap).equals(expected(input, true)), "max heap mismatch");
    }

    public static void main(String[] args) {
        Comparator<Integer> broken = (a, b) -> a - b;
        check(broken.compare(Integer.MIN_VALUE, 1) > 0,
              "expected to reproduce subtraction overflow");
        check(Integer.compare(Integer.MIN_VALUE, 1) < 0,
              "safe comparison returned wrong sign");
        check(Integer.compare(1, Integer.MIN_VALUE) > 0,
              "antisymmetry check failed");

        verify(new Integer[] {});
        verify(new Integer[] {5});
        verify(new Integer[] {3, 1, 2, 3, -1});
        verify(new Integer[] {Integer.MIN_VALUE, 1, 0, Integer.MAX_VALUE});
        verify(new Integer[] {Integer.MIN_VALUE, Integer.MAX_VALUE, -1, 0, 1});

        int[] domain = {Integer.MIN_VALUE, -2, 0, 1, Integer.MAX_VALUE};
        for (int a : domain) {
            for (int b : domain) {
                check(Integer.signum(Integer.compare(a, b)) ==
                      -Integer.signum(Integer.compare(b, a)),
                      "comparator antisymmetry failed");
                for (int c : domain) {
                    verify(new Integer[] {a, b, c});
                }
            }
        }

        PriorityQueue<int[]> jobs = new PriorityQueue<>(
            Comparator.<int[]>comparingInt(job -> job[1])
                      .thenComparingInt(job -> job[0]));
        jobs.offer(new int[] {7, Integer.MAX_VALUE});
        jobs.offer(new int[] {4, Integer.MIN_VALUE});
        jobs.offer(new int[] {2, Integer.MIN_VALUE});
        check(jobs.poll()[0] == 2, "tie-breaking failed");
        check(jobs.poll()[0] == 4, "priority ordering failed");
        check(jobs.poll()[0] == 7, "last priority failed");

        System.out.println("All PriorityQueue comparator checks passed");
    }
}
```

From a terminal with JDK 8 or later installed, run:

```bash
javac PriorityQueueComparatorFix.java
java PriorityQueueComparatorFix
```

If every assertion passes, the program prints `All PriorityQueue comparator checks passed`. Any failed check raises `AssertionError`; an empty queue returns an empty result in the drain utility without calling `poll()` on it. These are local deterministic checks, not benchmark claims or a substitute for validating the comparator against your application's real domain.

### Why compare sorted results instead of array representations?

A heap may store elements in any internal arrangement satisfying its heap invariant. An array snapshot from `toArray()` or a string representation is not a sorted result. The test extracts every value through `poll()` and compares that sequence with a separately sorted list. It checks the contract callers actually depend on.

For extra confidence in an application with compound priorities, generate randomized inputs with a fixed seed and compare polled elements to an independently sorted oracle. When testing an actual service, add domain-specific constraints such as “earlier deadline first, and lower ID on ties.” Use deliberately extreme inputs rather than only uniformly small numbers.

## 5. Diagnose remaining wrong-order reports

If replacing subtraction did not resolve the symptom, investigate in this order:

1. **How is order observed?** Replace log statements that print the queue with a non-destructive test that copies the queue and repeatedly calls `poll()` on the copy. `new PriorityQueue<>(existingQueue)` generally preserves a source priority queue's ordering, but keep the original untouched during diagnostics.
2. **Which direction is intended?** For a min-heap, `compare(a,b)` is negative when `a` should be returned first. For a max-heap, reverse that relation. Test a pair like `2` and `9`, followed by `Integer.MIN_VALUE` and `Integer.MAX_VALUE`.
3. **Are comparator rules consistent?** Check sign symmetry, transitivity, and zero comparisons. If two distinct records compare as zero, the queue may return them in either order unless a second key is supplied.
4. **Are elements mutable?** Changing an element's priority after insertion does not trigger an automatic heap rebuild. Remove the existing item and offer a new immutable entry. Rebuilding the whole queue can be simpler for bulk updates.
5. **Are there nulls or incompatible types?** `PriorityQueue` does not permit `null` entries. If natural ordering is used, elements must be mutually comparable. A `ClassCastException` or `NullPointerException` suggests a different problem from integer overflow.
6. **Is concurrency involved?** `PriorityQueue` is not synchronized. For simultaneous producers and consumers, use an appropriate concurrent queue such as `PriorityBlockingQueue`, and still ensure a valid comparator and a clear tie policy.

When the symptom appears only for some large values, log the two comparator inputs in an isolated environment and compare the sign of the old subtraction with the sign of `Integer.compare`. Do not log confidential payloads; capture only approved identifiers or numeric priorities. Avoid changing the priority rule and incident logging in the same uncontrolled production change.

## 6. Correctness, complexity, and performance trade-offs

A priority queue is useful when you repeatedly need the next highest-priority item without sorting the entire collection after each insertion. According to the Java API, insertion and `poll()` take `O(log n)` time and `peek()` takes constant time; finding an arbitrary item with `contains` or `remove(Object)` requires linear time. Draining all `n` elements is `O(n log n)`. Storage is `O(n)`.

A correct `Integer.compare` and a subtraction comparator both perform constant-time work per comparison. The important difference here is correctness, not a promised speedup. Choosing `comparingInt` or `reverseOrder` can also make the direction clearer in code review. A composite comparator with a secondary key remains `O(1)` per comparison when it reads a constant number of primitive fields.

An alternative is to maintain a sorted `List`, but repeated inserts can shift elements, and full sorting after each change can cost considerably more for an incremental workload. `TreeSet` can support ordering but has distinct uniqueness semantics: entries comparing as zero cannot both be retained as separate set elements. Do not substitute it for a heap without assessing duplicates and update behavior.

Priority queues are also not stable by default. If FIFO among equal priorities matters, add a monotonically increasing sequence number as a secondary key, and compare it with `Long.compare`. Ensure that the sequence mechanism is safe for your concurrency model and that overflow/restart policies are defined for very long-lived systems.

## 7. Deploy the fix safely and roll back if needed

Keep the change narrowly scoped to comparator construction. Before rollout, record test cases exercising negative, positive, minimum, maximum, duplicate, and equal-priority values. Add automated tests for `poll()` order rather than iteration order. Ensure the production code does not mutate comparison fields on enqueued objects.

For persisted jobs, verify that the expected ordering is compatible with business rules, especially if clients previously depended on a broken comparator. If priorities are visible in data stores or events, audit both producers and consumers. A comparator change may alter which queued job runs next; coordinate a maintenance window where necessary.

A safe release sequence is: deploy the corrected comparator to a staging environment; replay a representative, sanitized set of priorities; compare with an independent sorted oracle; then roll out progressively while monitoring processing order and queue age. For rollback, keep the previous release artifact and configuration available, but **do not blindly restore an overflow-prone comparator** as a long-term remedy. If a business regression requires rollback, pause affected scheduling, restore a validated rule, and retain diagnostic examples for a proper fix.

Do not edit the internal heap array by reflection to “repair” an existing queue. Rebuild from immutable elements under controlled synchronization, or drain and reinsert via public methods after verifying that the source data is trustworthy. If tasks have side effects, avoid replaying them simply to recreate a queue.

## 8. Interview takeaways and related guides

In coding interviews, the pair `Integer.MIN_VALUE` and `1` is a fast counterexample to `(a, b) -> a - b`. State the comparator contract: negative means the first argument comes before the second, zero means tied priority, and positive means it comes after. Mention that a heap exposes only the next priority through `peek()` or `poll()`; its iterator need not be sorted.

If a question asks for the k smallest values, maintain an appropriately oriented heap and explain the `O(n log k)` processing cost with `O(k)` extra storage. If it asks for a fully ordered output, poll all elements or sort independently. For other data-structure interview patterns, see [Monotonic Stack in Java](/en/tutorials/monotonic-stack-next-greater-element-java/) and [Binary Search Boundaries in Java](/en/tutorials/binary-search-lower-upper-bound-java/). Those solve different classes of problems; neither replaces comparator correctness.

### Official references

- [Java SE 21 PriorityQueue API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html) — heap ordering and complexity guarantees; iterator is not sorted.
- [Java SE 21 Comparator API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html) — comparison contract, reversal, and key-extraction helpers.
- [Java SE 21 Integer API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Integer.html) — `Integer.compare` handles all signed integer values without subtracting them.
