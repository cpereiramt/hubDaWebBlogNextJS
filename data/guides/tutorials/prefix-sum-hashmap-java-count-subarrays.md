---
title: 'Prefix Sum and HashMap in Java: Count Subarrays with a Target Sum'
date: '2026-12-18'
lang: 'en'
category: 'tutorials'
tags: ['java', 'algorithms', 'prefix-sum', 'hashmap', 'coding-interviews']
summary: 'Count contiguous subarrays with a target sum in Java using prefix sums and a HashMap, with negative numbers, overflow-safe arithmetic, and runnable tests.'
draft: false
---

Given an integer array, how many non-empty contiguous subarrays add up to a target? A nested loop solves the problem, but it visits every possible interval. A prefix sum and a frequency map let you count those intervals without enumerating them. Unlike the usual sum-based sliding window, this technique also works when the input contains negative numbers.

This tutorial develops the counting algorithm from a quadratic baseline, traces a mixed-sign example, and verifies a runnable Java implementation against an independent brute-force method. The goal is not to memorize a map trick but to explain why the lookup works in a coding interview.

## 1. Define the problem and the prerequisites

Use JDK 21 with a terminal and a text editor. No Maven, Gradle, external dependencies, or online judge account is needed. The code uses standard Java APIs and accepts a non-null integer array and an integer target. It returns a long count; empty input returns zero. The input is never modified.

For example, take the array `[4, -2, 3, -3, 2]` and target `2`. There are four matching intervals:

- Indices 0 through 1: `[4, -2]`.
- Indices 0 through 3: `[4, -2, 3, -3]`.
- Indices 2 through 4: `[3, -3, 2]`.
- Index 4 alone: `[2]`.

Two intervals with the same sum count separately if their boundaries differ. A subarray must be contiguous, unlike a subsequence. You need the number of intervals, not just whether a match exists, the longest match, or a list of all matches.

Check that the JDK is available:

```bash
java -version
javac -version
```

## 2. Start with a quadratic baseline

Fix a starting index and extend the right boundary one element at a time. Keep a running sum for that starting index. Increment the count whenever the sum equals the target. This avoids recomputing each interval from scratch, but still performs n(n + 1)/2 additions for an array of length n.

The baseline takes O(n²) time and O(1) auxiliary space. It is useful when the input is small and especially valuable as a reference implementation for automated tests. The optimized algorithm must produce exactly the same answer, even when the array contains zeros or negative integers.

Do not break the inner loop when the sum exceeds the target: a later negative value can reduce it again. For the same reason, discarding elements from a variable-length sliding window solely because the current sum is too large is not generally valid.

## 3. Derive the prefix-sum identity

Define P(i) as the sum of the first i elements, with P(0) equal to zero. An interval starting at index l and ending just before index r has sum P(r) - P(l). We want that difference to equal the target k.

Rearranging gives `P(l) = P(r) - k`. Once the current prefix P(r) is known, every earlier prefix with that required value corresponds to exactly one matching interval ending at r. The count of matching intervals ending at r is therefore the number of occurrences of that required prefix.

Maintain a frequency map whose keys are prefix values and whose values are their occurrence counts. Start with prefix zero occurring once, representing the empty prefix before the array. This is a boundary marker, not a counted empty subarray.

For each element:

1. Add it to the running prefix.
2. Look up the number of earlier prefixes equal to the running prefix minus the target.
3. Add that frequency to the result.
4. Record the current prefix in the map for future iterations.

The sequence of steps is essential. Looking up before recording ensures that only earlier boundaries are considered. When the target is zero, recording first would include an empty interval ending at the current boundary.

A set cannot replace this frequency map. Repeated prefix values represent different starting boundaries, and each contributes a separate match.

## 4. Trace the algorithm with negative numbers

Start with running prefix zero, frequency of zero equal to one, and answer zero. For the example above, the required prefix is always the running sum minus two.

| Index | Value | Current prefix | Required prefix | Earlier matches | Total |
| --- | --- | --- | --- | --- | --- |
| 0 | 4 | 4 | 2 | 0 | 0 |
| 1 | -2 | 2 | 0 | 1 | 1 |
| 2 | 3 | 5 | 3 | 0 | 1 |
| 3 | -3 | 2 | 0 | 1 | 2 |
| 4 | 2 | 4 | 2 | 2 | 4 |

At the final index, prefix two has already occurred twice, after indices 1 and 3. Subtracting it from the current prefix four yields two matching subarrays. Storing only the most recent boundary would lose one of them.

The loop invariant is that immediately before the lookup for boundary r, the map contains exactly the prefixes P(0) through P(r - 1), including repetitions, and the answer includes every matching interval ending before r. The lookup counts all valid starts for r without double counting, then insertion restores the invariant for the next boundary. After the final iteration every possible right boundary has been processed.

## 5. Implement and verify the Java solution

Save the entire following example as `PrefixSumSubarrays.java`. It includes the optimized implementation, an independent quadratic oracle and a deterministic test runner. The random tests use a fixed seed so failures can be reproduced.

```java
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.Random;

public class PrefixSumSubarrays {
    public static long countSubarrays(int[] values, int target) {
        Map<Long, Long> frequencies = new HashMap<>();
        frequencies.put(0L, 1L);
        long prefix = 0L;
        long count = 0L;

        for (int value : values) {
            prefix += value;
            count += frequencies.getOrDefault(prefix - target, 0L);
            frequencies.put(prefix, frequencies.getOrDefault(prefix, 0L) + 1L);
        }
        return count;
    }

    static long bruteForce(int[] values, int target) {
        long count = 0L;
        for (int start = 0; start < values.length; start++) {
            long sum = 0L;
            for (int end = start; end < values.length; end++) {
                sum += values[end];
                if (sum == target) count++;
            }
        }
        return count;
    }

    static void check(int[] values, int target, long expected) {
        long actual = countSubarrays(values, target);
        if (actual != expected) {
            throw new AssertionError(Arrays.toString(values)
                    + ", target=" + target + ", expected=" + expected
                    + ", actual=" + actual);
        }
    }

    public static void main(String[] args) {
        check(new int[]{4, -2, 3, -3, 2}, 2, 4L);
        check(new int[]{}, 0, 0L);
        check(new int[]{7}, 7, 1L);
        check(new int[]{7}, 0, 0L);
        check(new int[]{0, 0, 0}, 0, 6L);
        check(new int[]{1, -1, 1, -1}, 0, 4L);
        check(new int[]{-3, -1, -2}, -3, 2L);
        check(new int[]{1, 2, 3}, 99, 0L);
        check(new int[]{Integer.MAX_VALUE, 1, Integer.MIN_VALUE}, 0, 1L);
        check(new int[]{Integer.MAX_VALUE, Integer.MAX_VALUE}, -2, 0L);
        check(new int[100_000], 0, 5_000_050_000L);

        Random random = new Random(20261218L);
        for (int t = 0; t < 5_000; t++) {
            int[] values = new int[random.nextInt(25)];
            for (int i = 0; i < values.length; i++) {
                values[i] = random.nextInt(11) - 5;
            }
            int target = random.nextInt(31) - 15;
            check(values, target, bruteForce(values, target));
        }
        System.out.println("PASS: 11 fixed cases and 5000 differential tests");
    }
}
```

Compile and run:

```bash
javac PrefixSumSubarrays.java
java PrefixSumSubarrays
```

On Java 21 you can also compile and run the source directly using the source-file launcher:

```bash
java PrefixSumSubarrays.java
```

The source-file launcher was executed on OpenJDK 21.0.13.1 for this tutorial, and produced the following output:

```text
PASS: 11 fixed cases and 5000 differential tests
```

If an assertion fails, the exception reports the array, target, expected count and actual count. A passing randomized test is not a mathematical proof, but it supplements the invariant with combinations that may not appear in a limited hand-written suite. The large all-zero case avoids running the quadratic oracle on an unnecessarily expensive input.

## 6. Complexity and numerical limits

The optimized loop performs a constant number of map operations per element. With the usual amortized hash-table behavior and well-distributed keys, the expected runtime is O(n); it is not an unconditional worst-case linear-time guarantee. There can be n + 1 distinct prefix values, so auxiliary space is O(n) in the worst case. Resizing, allocation and boxing of long keys and counts have real memory costs in Java; this example does not claim measured throughput or latency.

All arithmetic that can grow beyond an integer uses long. For example, two consecutive maximum integer values have a mathematical sum of 4,294,967,294, not -2. An integer accumulator could wrap and create a false match. An all-zero input of length 100,000 contains 5,000,050,000 non-empty subarrays summing to zero; an integer result would overflow.

With an int array and int target, the maximum array length is bounded by the range of Java integer indices, and even the largest possible prefix magnitude, its difference from the target, and the maximum subarray count fit in a signed long. Using a long frequency also avoids a theoretical overflow when a prefix repeats at every boundary. If you generalize the interface to long-valued inputs or targets, reassess those bounds; long itself is not unlimited.

## 7. Diagnose common failures

| Symptom | Likely cause | Verification |
| --- | --- | --- |
| Missing matches that begin at index zero | Initial zero prefix omitted | A single element equal to the target must return one |
| Too many zero-sum matches | Current prefix inserted before the lookup | Three zeros must produce six, not nine |
| Missing repeated matches | A set or single index replaces the frequency | The mixed-sign example must return four |
| Unexpected matches for large integers | Integer overflow | Two maximum integers with target -2 must return zero |
| Too many results on empty input | Counting the seeded prefix as an interval | Empty input must return zero |

When debugging, log the prefix, required prefix, matching frequency and total before recording the current prefix. Compare that log with the trace table. Reproduce the smallest failing input before optimizing the map or changing the loop. If the optimized solution fails, temporarily use the verified quadratic method on small arrays while correcting the invariant; for large inputs, do not substitute it blindly because the runtime cost may be unacceptable.

## 8. Choose the right technique in an interview

Prefix sums alone are enough when the task asks for many range-sum queries on an unchanged array: precompute the prefixes and subtract two boundaries per query. When the question asks for the number of intervals with a particular sum, add a frequency map so you can count matching earlier boundaries without storing the full prefix array.

If the problem instead requests the longest interval of a given sum, store the earliest index of each prefix rather than its frequency. If it requests all intervals, store starting indices and account for potentially quadratic output. Those are different contracts, even though the same prefix identity applies.

For fixed-size windows, an incremental window is simpler. For variable-size sum constraints with non-negative numbers, a sliding window may also be appropriate when its shrinking rule is justified; exact counts with zeros need extra care. Read [Sliding Window in Java](/en/tutorials/sliding-window-java-fixed-variable-coding-interviews/) for boundary invariants. For pair sums rather than contiguous ranges, compare [Two Pointers in Java](/en/tutorials/two-pointers-pair-sum-java-coding-interviews/).

In an interview, state the contract, show the quadratic baseline, derive the prefix identity, explain why frequencies and the initial zero matter, and then discuss complexity and numerical bounds. Test the mixed-sign, zero-target and overflow cases before declaring the algorithm complete.

## Official references

- [Java 21 HashMap API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html): performance assumptions and resizing behavior.
- [Java 21 Map API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html): default lookup and replacement semantics.
- [Java Language Specification, Java SE 21, integer operations](https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.2.2): integer arithmetic and overflow behavior.
