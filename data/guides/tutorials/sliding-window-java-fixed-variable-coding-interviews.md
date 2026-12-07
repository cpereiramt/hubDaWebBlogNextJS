---
title: 'Sliding Window in Java: Fixed and Variable Windows for Coding Interviews'
date: '2026-12-07'
lang: 'en'
category: 'tutorials'
tags: ['java', 'algorithms', 'data-structures', 'sliding-window', 'coding-interviews']
summary: 'Learn how to recognize sliding-window problems in Java, compare brute-force and linear-time solutions, and test fixed-size and variable-size windows with edge cases.'
draft: false
---

You are given an array and asked to find the best *contiguous* segment. The obvious solution is to inspect every segment, but that can repeat the same work many times. A **sliding window** keeps track of a segment while its boundaries move, so you update only what enters or leaves it. This is a frequent pattern in coding interviews because the difficult part is not writing a loop: it is identifying exactly what state the window must preserve.

This guide uses **Java 21**, although the examples use standard APIs available in Java 8 and later. It covers two original, interview-style tasks: the maximum sum of a fixed number of consecutive integers and the longest consecutive segment containing no repeated integer. Both work on arrays rather than strings so character encoding does not distract from the algorithm. You can compile and execute one self-contained Java file, inspect its assertions, and adapt the methods to an online judge. The examples and their test results below are explicitly identified where executed.

## 1. Recognize the pattern before choosing it

A window is an interval bounded by `left` and `right`. Most implementations use inclusive boundaries (`left <= right`), but half-open intervals work as well when used consistently. Ask three questions before coding:

1. **Is the answer about consecutive elements?** An arbitrary subset or subsequence is not the same as a contiguous segment.
2. **Can the state change incrementally?** A running sum, frequency table, or set can often be updated without rescanning everything.
3. **When can the left boundary move safely?** A fixed-size window moves one step at a time. A variable window usually shrinks until an invariant becomes true again.

For a fixed length `k`, the current window contains exactly `k` items. For a variable length, the current window must satisfy a condition such as *no duplicate values*. The common mental model is **expand, repair, evaluate**: extend to the right, repair a violated invariant by advancing the left boundary, and then update the best answer.

Do not equate sliding window with every two-pointer technique. Two pointers can also start at opposite ends of a sorted array. Sliding windows usually track a contiguous range whose boundaries move forward. The [USACO Guide discussion of two pointers](https://usaco.guide/silver/two-pointers) distinguishes those uses; its [sliding-window material](https://usaco.guide/gold/sliding-window) expands the approach to more demanding window state.

### Prerequisites and setup

You need a JDK (Java 21 recommended), a terminal, and a text editor. Confirm the compiler and runtime:

```bash
java -version
javac -version
```

Save the complete listing in section 4 as `SlidingWindowExamples.java`. From the directory containing that file, run:

```bash
javac SlidingWindowExamples.java
java SlidingWindowExamples
```

Windows PowerShell uses the same `javac` and `java` commands if the JDK is on your `PATH`. No external libraries, accounts, network services, or paid APIs are required. A Java 8 or later JDK is enough for this particular source file; Java 21 is the version used for the local compile/run verification described below.

## 2. Fixed-size window: maximum sum of k consecutive values

**Problem.** Given an integer array `values` and an integer `k`, return the largest sum among all contiguous segments of length exactly `k`. For example, in `[3, -2, 5, 1, -1, 4]` with `k = 3`, the candidate sums are `6`, `4`, `5`, and `4`. The answer is `6`.

The contract matters: the array must be non-null, `1 <= k <= values.length`, and negative numbers are allowed. The method below rejects invalid inputs with `IllegalArgumentException`. It returns `long` because summing valid `int` values can exceed the range of `int`.

### Baseline: recompute each segment

An understandable first attempt uses an outer loop for every possible starting position and an inner loop for its `k` elements:

```java
static long maxFixedSumBruteForce(int[] values, int k) {
    validateFixed(values, k);
    long best = Long.MIN_VALUE;
    for (int start = 0; start <= values.length - k; start++) {
        long sum = 0;
        for (int j = start; j < start + k; j++) {
            sum += values[j];
        }
        best = Math.max(best, sum);
    }
    return best;
}
```

This is `O((n - k + 1) * k)` time and `O(1)` auxiliary space. When `k` grows with `n`, the time can approach `O(n²)`. There is no need to add the `k - 1` overlapping elements again when moving to the next window.

### Improvement: subtract outgoing, add incoming

First sum indices `0` through `k - 1`. When the window moves right, remove `values[right - k]` and add `values[right]`. Keep the maximum after each move.

```java
static long maxFixedSum(int[] values, int k) {
    validateFixed(values, k);
    long current = 0;
    for (int i = 0; i < k; i++) current += values[i];
    long best = current;

    for (int right = k; right < values.length; right++) {
        current += (long) values[right] - values[right - k];
        best = Math.max(best, current);
    }
    return best;
}
```

The invariant is precise: after each iteration, `current` is the sum of the last `k` elements ending at `right`. Initializing `best` to the first window is important. Using `0` instead would incorrectly report `0` when every possible sum is negative.

Time is `O(n)` because each array element enters and leaves at most once, and extra space is `O(1)`. Casting before subtraction avoids overflow in the intermediate expression. The final answer fits into a `long` for any Java `int[]` because its maximum possible size is bounded by an `int` array length.

## 3. Variable-size window: longest segment with unique integers

**Problem.** Given an integer array, return the length of its longest contiguous segment with no repeated values. For `[2, 7, 2, 9, 4, 9, 5]`, one longest valid segment is `[7, 2, 9, 4]`, so the answer is `4`. The input may be empty; the answer then is `0`. The method rejects null arrays.

A brute-force approach starts at each index and expands until the first duplicate, using a new `HashSet` for each start. In the worst case it visits `O(n²)` elements and needs `O(n)` additional space. The better approach does not restart the scan at every left boundary.

### Incremental invariant with last-seen indices

Keep a map from each value to the index where it was most recently seen. When processing index `right`:

1. Look up `values[right]` in the map.
2. If its previous index is **inside** the current window, set `left` to one position past that index.
3. Record the new index in the map.
4. Measure the valid window as `right - left + 1` and update the best length.

```java
static int longestDistinct(int[] values) {
    if (values == null) throw new IllegalArgumentException("values must not be null");
    java.util.Map<Integer, Integer> lastSeen = new java.util.HashMap<>();
    int left = 0;
    int best = 0;

    for (int right = 0; right < values.length; right++) {
        Integer previous = lastSeen.put(values[right], right);
        if (previous != null && previous >= left) {
            left = previous + 1;
        }
        best = Math.max(best, right - left + 1);
    }
    return best;
}
```

Why compare `previous >= left`? Suppose the array is `[2, 7, 2, 9, 7]`. When the second `2` arrives, the window moves to start after the first `2`. Later, an older last-seen index may be outside the current window. Moving `left` backward would reintroduce duplicates. The left boundary must **never decrease**.

For `[2, 7, 2, 9, 4, 9, 5]`, the important transitions are:

| `right` | New value | `left` after update | Valid window | Best length |
| --- | --- | --- | --- | --- |
| 0 | 2 | 0 | `[2]` | 1 |
| 1 | 7 | 0 | `[2, 7]` | 2 |
| 2 | 2 | 1 | `[7, 2]` | 2 |
| 3 | 9 | 1 | `[7, 2, 9]` | 3 |
| 4 | 4 | 1 | `[7, 2, 9, 4]` | 4 |
| 5 | 9 | 4 | `[4, 9]` | 4 |
| 6 | 5 | 4 | `[4, 9, 5]` | 4 |

With a hash map, expected time is `O(n)`, assuming expected constant-time hash operations, and extra space is `O(d)`, where `d` is the number of distinct values recorded (`d <= n`). Java's `HashMap` documentation explains the conditions behind expected constant-time `get` and `put`; a worst-case guarantee of linear runtime for every possible input is not appropriate for hash-based operations. See [Oracle's Java 21 `HashMap` documentation](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html).

## 4. Complete runnable Java example and tests

This complete class combines both techniques, a brute-force oracle for comparison, and deterministic tests. The tests do not depend on Java's disabled-by-default `assert` keyword: `check` always throws on a mismatch. In a real application, put the test code in a dedicated test class or JUnit suite instead of the production entry point.

```java
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

public class SlidingWindowExamples {
    static void validateFixed(int[] values, int k) {
        if (values == null || k < 1 || k > values.length) {
            throw new IllegalArgumentException("require non-null values and 1 <= k <= length");
        }
    }

    static long maxFixedSumBruteForce(int[] values, int k) {
        validateFixed(values, k);
        long best = Long.MIN_VALUE;
        for (int start = 0; start <= values.length - k; start++) {
            long sum = 0;
            for (int j = start; j < start + k; j++) sum += values[j];
            best = Math.max(best, sum);
        }
        return best;
    }

    static long maxFixedSum(int[] values, int k) {
        validateFixed(values, k);
        long current = 0;
        for (int i = 0; i < k; i++) current += values[i];
        long best = current;
        for (int right = k; right < values.length; right++) {
            current += (long) values[right] - values[right - k];
            best = Math.max(best, current);
        }
        return best;
    }

    static int longestDistinct(int[] values) {
        if (values == null) throw new IllegalArgumentException("values must not be null");
        Map<Integer, Integer> lastSeen = new HashMap<>();
        int left = 0;
        int best = 0;
        for (int right = 0; right < values.length; right++) {
            Integer previous = lastSeen.put(values[right], right);
            if (previous != null && previous >= left) left = previous + 1;
            best = Math.max(best, right - left + 1);
        }
        return best;
    }

    static int longestDistinctBruteForce(int[] values) {
        if (values == null) throw new IllegalArgumentException("values must not be null");
        int best = 0;
        for (int start = 0; start < values.length; start++) {
            java.util.Set<Integer> seen = new java.util.HashSet<>();
            for (int end = start; end < values.length; end++) {
                if (!seen.add(values[end])) break;
                best = Math.max(best, end - start + 1);
            }
        }
        return best;
    }

    static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    public static void main(String[] args) {
        check(maxFixedSum(new int[]{3, -2, 5, 1, -1, 4}, 3) == 6, "fixed example");
        check(maxFixedSum(new int[]{-8, -3, -5}, 2) == -8, "all negative");
        check(maxFixedSum(new int[]{Integer.MAX_VALUE, Integer.MAX_VALUE}, 2)
                == 2L * Integer.MAX_VALUE, "large sum");
        check(maxFixedSum(new int[]{9}, 1) == 9, "one element");
        check(longestDistinct(new int[]{2, 7, 2, 9, 4, 9, 5}) == 4, "variable example");
        check(longestDistinct(new int[]{}) == 0, "empty array");
        check(longestDistinct(new int[]{4, 4, 4}) == 1, "all repeated");
        check(longestDistinct(new int[]{-1, -2, -1, -3}) == 3, "negative keys");

        // Exhaustively compare optimized methods with simple oracles
        // for arrays of length 0..5 drawn from {-1, 0, 1}.
        for (int n = 0; n <= 5; n++) {
            int total = (int) Math.pow(3, n);
            for (int mask = 0; mask < total; mask++) {
                int[] values = new int[n];
                int x = mask;
                for (int i = 0; i < n; i++) {
                    values[i] = (x % 3) - 1;
                    x /= 3;
                }
                check(longestDistinct(values) == longestDistinctBruteForce(values),
                        "distinct mismatch: " + Arrays.toString(values));
                for (int k = 1; k <= n; k++) {
                    check(maxFixedSum(values, k) == maxFixedSumBruteForce(values, k),
                            "sum mismatch: " + Arrays.toString(values) + ", k=" + k);
                }
            }
        }
        System.out.println("All sliding-window checks passed");
    }
}
```

**Expected output** when all checks succeed:

```text
All sliding-window checks passed
```

This exact self-contained source was compiled and executed with a local OpenJDK 21 compiler/runtime during article preparation; this is a narrow verification of the examples, **not** a benchmark or proof about arbitrary production inputs. The exhaustive loop compares both optimized methods against their independent baseline implementations for all arrays of length zero through five over three values. It also checks negative sums, maximum integer values, repeated values and empty input. Run the commands yourself to confirm the output on your JDK.

The compiled `.class` file is only a local build artifact; it does not belong in the repository's editorial PR. Remove it with `rm SlidingWindowExamples.class` on Unix-like shells or `Remove-Item SlidingWindowExamples.class` in PowerShell if desired.

## 5. Interview explanation: prove the invariant and analyze costs

For a fixed-size window, start by explaining that the sum of the new segment equals the old sum **minus the element leaving plus the element entering**. The initialization costs `O(k)`, and the subsequent `n - k` moves each cost `O(1)`, giving `O(n)` total time and constant additional space. Negative values do not break this relationship: the window size is fixed, so no monotonicity assumption is needed.

For a variable-size window with unique elements, explain that the map stores the most recent position of each value. After processing each `right`, the interval `[left, right]` contains no duplicates. If the new value repeats inside the interval, all earlier starts up through that last occurrence are invalid, so moving `left` to `previous + 1` is both necessary and sufficient. Because `left` never decreases, no valid longer interval is lost. The map grows with the number of distinct values, and each input index is handled once, assuming expected `O(1)` hash operations.

A useful way to show understanding is to distinguish **amortized** work from a nested loop's appearance. Another common implementation of a variable window has an inner `while` loop that shrinks the left boundary. It can still be `O(n)` if each boundary moves forward at most `n` times across the entire algorithm. A `while` inside a `for` does not automatically mean quadratic time. This observation appears in the [USACO Guide's two-pointer explanation](https://usaco.guide/silver/two-pointers).

### Where sliding window does not apply directly

Suppose a question asks for the shortest subarray with sum at least a threshold. A common approach expands while the sum is too small and shrinks while it is large enough. **That reasoning depends on non-negative elements.** With negative values, removing an element can *increase* the sum and adding one can *decrease* it; the straightforward two-pointer invariant breaks. Negative-capable variants may need prefix sums and an appropriate data structure such as a monotonic deque. Do not mechanically apply a non-negative-array solution to arbitrary signed input.

Likewise, a fixed-window sum is not the same as the maximum-sum subarray with *no fixed length*. That other problem is commonly solved with Kadane's algorithm. The state, objective, and allowed boundary moves determine the technique, not the presence of an array in the prompt.

## 6. Troubleshooting and edge cases

| Symptom | Likely cause | Correction |
| --- | --- | --- |
| Best sum becomes `0` for all-negative input | `best` started at zero | Initialize with the first valid window or `Long.MIN_VALUE`. |
| Large positive sums turn negative | `int` overflow | Accumulate and return `long`; cast before intermediate subtraction. |
| A duplicate still appears in the variable window | Left boundary was moved backward or a stale map index was used | Move `left` only when `previous >= left`. |
| Array index exception | Invalid `k`, or inconsistent inclusive/exclusive endpoints | Validate `1 <= k <= n` and write down the boundary convention. |
| A proposed two-pointer sum algorithm fails with negatives | Monotonicity assumption is false | Reconsider the method; use a negative-safe technique for that specific objective. |
| Performance is unexpectedly quadratic | Recomputing every window from scratch | Maintain incremental state or compare with a baseline oracle. |

If you are translating these examples to strings, specify whether the interview problem concerns UTF-16 code units, Unicode code points, or grapheme clusters. Java `char` represents a UTF-16 code unit, so a `char`-indexed algorithm is not automatically correct for every user-perceived character. The integer-array example avoids making an implicit Unicode claim.

### Alternatives, rollback, and production considerations

For very small arrays, a brute-force solution is easier to audit and can serve as a reference implementation. For many fixed-size aggregates such as sums, prefix sums also answer each window query in constant time after `O(n)` preprocessing, but use `O(n)` additional storage. For sliding-window *maximum or minimum* rather than sum, a monotonic deque is often the appropriate structure; a single running total is insufficient. For unique-element windows, a frequency map plus a shrink loop is an alternative to last-seen indices and can adapt to constraints such as at most `m` distinct values.

There is no data migration or persistent state to roll back in this guide. If adapting the examples causes incorrect answers, revert to the known-correct brute-force implementation and compare both on short generated inputs before optimizing again. Do not accept uncontrolled input sizes for an online service merely because the algorithm is linear: memory for a hash map still grows with distinct values. Avoid printing sensitive input arrays in application logs; the test messages here operate only on synthetic data.

## 7. Practice checklist for your next coding interview

Before coding, restate the input contract: nullability, empty arrays, negative numbers, window length, and what to return if no valid segment exists. State the brute-force complexity, describe the maintained window invariant, and justify why each boundary move is safe. Then trace a short example on paper and test the cases that most often expose mistakes: all negatives, all duplicates, no duplicates, single element, full-length window and integer overflow.

Once you can explain these two patterns without looking at the code, try adapting them to **maximum average of `k` items**, **minimum-length valid window on non-negative input**, or **at most `m` distinct integers**. These are prompts for original practice, not copies of specific proprietary challenge statements. If you are also preparing for backend interviews, the [Spring Boot configuration validation tutorial](/en/tutorials/validate-configuration-properties-spring-boot/) is a separate example of turning an assumed invariant into an explicit runtime check. For deployment-oriented interview practice, see [Spring Boot liveness and readiness probes on Kubernetes](/en/tutorials/configure-spring-boot-liveness-readiness-probes-kubernetes/).

## Official and educational references

- [Oracle Java SE 21: `HashMap` API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html) — map operation behavior and its expected-time caveat.
- [Oracle Java SE 21: `Map` API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html) — map semantics, including lookup and replacement operations.
- [USACO Guide: Two Pointers](https://usaco.guide/silver/two-pointers) — forward-moving pointers and window reasoning.
- [USACO Guide: Sliding Window](https://usaco.guide/gold/sliding-window) — additional window-state techniques and problem classes.

Documentation and educational references were consulted while preparing the article. The local Java 21 compile and execution apply only to the complete listing above. No search metrics, production performance data, or third-party challenge test results are claimed.
