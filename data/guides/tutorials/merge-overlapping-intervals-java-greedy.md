---
title: 'Merge Overlapping Intervals in Java: Sorting, Greedy Scan, and Tests'
date: '2026-12-28'
lang: 'en'
category: 'tutorials'
tags: ['java', 'algorithms', 'intervals', 'greedy', 'coding-interviews']
summary: 'Learn to merge overlapping closed intervals in Java with a sorting-and-scan algorithm, trace the invariant, handle edge cases, and run exhaustive tests.'
draft: false
---

Suppose a service collects maintenance windows from several teams. One team reserves minutes 2 through 7, another reserves 5 through 9, and a third reserves 14 through 16. Reporting each window independently exaggerates the number of separate interruptions: the first two belong to one continuous block. **Merging overlapping intervals** turns such a collection into sorted, non-overlapping ranges that represent the same covered points.

This is also an interview pattern. The challenge is not a complicated data structure; it is choosing the correct ordering, maintaining a precise invariant, and deciding what it means for intervals to touch. This tutorial uses an original maintenance-window example, a quadratic baseline, an `O(n log n)` Java solution, a walkthrough, and tests. The solution targets **closed integer intervals** `[start, end]`, where both endpoints belong to the range. Under that contract, `[2, 5]` and `[5, 8]` merge. Scheduling systems that treat an ending appointment as not occupying its end timestamp often use half-open ranges `[start, end)` instead; that changes the touching rule.

The code relies only on standard Java APIs available in Java 8 and later. The examples were prepared for Java 21; no Spring Boot, dependencies, credentials, or network calls are required. Input is an array of pairs of signed 32-bit integers. We reject malformed intervals rather than silently correcting them, and we do not mutate the caller's input.

## 1. Recognize the interval-merging pattern

Look for a task that asks you to combine time blocks, ranges of IDs, occupied segments, or geometric projections into a minimal set of disjoint ranges. A defining feature is that the **union** of the original intervals must be preserved, even if one original interval is entirely contained in another.

For example:

```text
Input:  [[6, 9], [2, 4], [3, 7], [13, 15], [15, 18]]
Sorted: [[2, 4], [3, 7], [6, 9], [13, 15], [15, 18]]
Output: [[2, 9], [13, 18]]
```

The chain `[2, 4]`, `[3, 7]`, `[6, 9]` becomes one interval, although the first and third do not overlap directly. The second group merges at endpoint `15`. This transitive effect is the most important detail: comparing only adjacent pairs from the **original input order** is not enough.

Before writing code, ask the interviewer four questions. Are intervals closed or half-open? Is `start <= end` guaranteed? Can the input be empty or include negative and extreme integer values? May the method reorder or mutate its input? For this implementation, they are closed, invalid pairs are rejected, empty input is allowed, and input is left unchanged.

If the task instead asks for the maximum number of simultaneous meetings, the next useful pattern is a sweep line with start/end events. If it asks for one pair summing to a target, consult [Two Pointers in Java](/en/tutorials/two-pointers-pair-sum-java-coding-interviews/). For boundary lookups in already sorted data, see [Binary Search: Lower and Upper Bound](/en/tutorials/binary-search-lower-upper-bound-java/). These are different operations, despite all involving ordered arrays.

## 2. Why brute force is tempting but inefficient

A direct approach repeatedly examines every pair of intervals. Whenever two ranges overlap, replace them with their union, remove the consumed range, and restart until no pair can merge. This is easy to describe, but there may be many rounds of comparisons, and removing elements from an array-backed collection introduces further copying. A simple repeated-scan implementation can require `O(n^3)` work in an adversarial arrangement; particular implementations that use a connected-component graph inspect `O(n^2)` pairs and require additional bookkeeping.

There is a more helpful observation. When intervals are sorted by increasing start, all intervals that connect into the same merged block appear consecutively. Once a new start is strictly greater than the current block's end, no *later* interval can start early enough to connect back to that block. Thus, we can finalize it without rescanning previously processed ranges.

The optimized strategy has two phases:

1. **Sort** by start coordinate. With array rows, use an integer comparator that does not subtract endpoints, because subtraction can overflow.
2. **Scan** left to right. Keep the start and farthest end of the current merged block. If the next interval starts before or at that end, extend the end with `Math.max`. Otherwise, emit the completed block and start another.

Sorting costs `O(n log n)` comparisons in the worst case for the object-array comparator overload used here; the sweep processes every row once in `O(n)` time. If the data is guaranteed to arrive already sorted by start, the scan alone takes `O(n)` time. The output itself may contain all `n` intervals, so the space occupied by the returned result can be `O(n)` even if the input is presorted.

## 3. Establish the greedy invariant

After processing the first `i` sorted input intervals, the output list contains every completed block in sorted order, and the active pair `[currentStart, currentEnd]` is the union of the last connected block among those processed. All completed blocks end **strictly before** `currentStart` under the closed-interval touching policy.

Take the next sorted pair `[start, end]`. Because starts never decrease, there are only two cases:

- `start <= currentEnd`: the new pair overlaps or touches the active block. Keep `currentStart`, and update `currentEnd = max(currentEnd, end)`.
- `start > currentEnd`: the new pair is disjoint from the active block. Every future start is at least `start`, so no future interval can connect to the old block. Emit it and make `[start, end]` active.

This reasoning explains both **correctness** and why a single pass suffices after sorting. Notice the use of `max`, not just `end`: if `[2, 20]` is followed by `[5, 7]`, replacing 20 with 7 would shrink the union and lose data. Also notice why comparing to the end of the *last raw input interval* fails on overlapping chains. The comparison must be against the current **merged** end.

## 4. Trace the optimized algorithm

Consider the unsorted input shown earlier. After sorting, we process five ranges:

| Incoming range | Current before | Decision | Current after / emitted |
| --- | --- | --- | --- |
| `[2, 4]` | none | Initialize | `[2, 4]` |
| `[3, 7]` | `[2, 4]` | Overlaps | `[2, 7]` |
| `[6, 9]` | `[2, 7]` | Overlaps | `[2, 9]` |
| `[13, 15]` | `[2, 9]` | Disjoint | Emit `[2, 9]`; start `[13, 15]` |
| `[15, 18]` | `[13, 15]` | Touches | `[13, 18]` |

At the end, emit the remaining active block. The result is `[[2, 9], [13, 18]]`. Writing down this table is a useful way to detect misplaced `add` calls and missing finalization. You should add a merged interval only when a gap appears or the loop finishes, **not** once for every input interval.

The touching case is a business-rule decision, not a universal truth. For closed ranges, `[4, 4]` is a nonempty single-point interval and merges with `[1, 4]`. For half-open ranges, `[4, 4)` is empty, and `[1, 4)` followed by `[4, 7)` does not overlap. Changing `<=` to `<` can implement a different adjacency policy, but a fully correct half-open implementation should also define whether empty intervals are accepted and what output they represent.

## 5. Complete runnable Java solution

Save the following as `MergeIntervals.java`. This is a self-contained demonstration with validation, a non-mutating implementation, example checks, and deterministic exhaustive tests. Use `Integer.compare` for ordering: subtracting endpoints can overflow for values near `Integer.MIN_VALUE` and `Integer.MAX_VALUE`.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

public class MergeIntervals {
    // Closed intervals [start, end]. Input is not mutated.
    static int[][] merge(int[][] intervals) {
        if (intervals == null) {
            throw new IllegalArgumentException("interval array must not be null");
        }
        int[][] sorted = new int[intervals.length][2];
        for (int i = 0; i < intervals.length; i++) {
            int[] pair = intervals[i];
            if (pair == null || pair.length != 2 || pair[0] > pair[1]) {
                throw new IllegalArgumentException("invalid interval at index " + i);
            }
            sorted[i] = pair.clone();
        }
        if (sorted.length == 0) return new int[0][2];

        Arrays.sort(sorted, Comparator.comparingInt(pair -> pair[0]));
        List<int[]> result = new ArrayList<>();
        int start = sorted[0][0];
        int end = sorted[0][1];
        for (int i = 1; i < sorted.length; i++) {
            int nextStart = sorted[i][0];
            int nextEnd = sorted[i][1];
            if (nextStart <= end) {
                end = Math.max(end, nextEnd);
            } else {
                result.add(new int[] {start, end});
                start = nextStart;
                end = nextEnd;
            }
        }
        result.add(new int[] {start, end});
        return result.toArray(new int[result.size()][]);
    }

    static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    // Independent finite-domain oracle: compare covered integer points.
    // Used only on small coordinates; never for huge real-world ranges.
    static void checkAgainstOracle(int[][] intervals) {
        int[][] merged = merge(intervals);
        boolean[] inputCoverage = new boolean[9];
        boolean[] outputCoverage = new boolean[9];
        for (int[] p : intervals) {
            for (int x = p[0]; x <= p[1]; x++) inputCoverage[x + 4] = true;
        }
        for (int i = 0; i < merged.length; i++) {
            int[] p = merged[i];
            check(p[0] <= p[1], "reversed output interval");
            if (i > 0) check(merged[i - 1][1] < p[0], "output still merges");
            for (int x = p[0]; x <= p[1]; x++) outputCoverage[x + 4] = true;
        }
        check(Arrays.equals(inputCoverage, outputCoverage), "coverage mismatch");
    }

    static void enumerate(int[][] sample, int depth, int maxDepth) {
        if (depth == maxDepth) {
            checkAgainstOracle(sample);
            return;
        }
        for (int a = -2; a <= 2; a++) {
            for (int b = a; b <= 2; b++) {
                sample[depth] = new int[] {a, b};
                enumerate(sample, depth + 1, maxDepth);
            }
        }
    }

    public static void main(String[] args) {
        int[][] input = {{6, 9}, {2, 4}, {3, 7}, {13, 15}, {15, 18}};
        int[][] before = Arrays.stream(input).map(int[]::clone).toArray(int[][]::new);
        check(Arrays.deepEquals(merge(input), new int[][] {{2, 9}, {13, 18}}),
              "sample output");
        check(Arrays.deepEquals(input, before), "input was modified");
        check(merge(new int[0][2]).length == 0, "empty input");
        check(Arrays.deepEquals(merge(new int[][] {{2, 20}, {5, 7}}),
              new int[][] {{2, 20}}), "contained interval");
        check(Arrays.deepEquals(merge(new int[][] {
              {Integer.MAX_VALUE, Integer.MAX_VALUE},
              {Integer.MIN_VALUE, Integer.MIN_VALUE}}),
              new int[][] {{Integer.MIN_VALUE, Integer.MIN_VALUE},
                           {Integer.MAX_VALUE, Integer.MAX_VALUE}}),
              "extreme values");
        boolean rejected = false;
        try { merge(new int[][] {{4, 3}}); }
        catch (IllegalArgumentException expected) { rejected = true; }
        check(rejected, "invalid interval accepted");
        for (int n = 0; n <= 3; n++) enumerate(new int[n][2], 0, n);
        System.out.println("All interval merging checks passed");
    }
}
```

Run from the directory containing that source file:

```bash
java -version
javac -version
javac MergeIntervals.java
java MergeIntervals
```

If all the checks pass, the program prints `All interval merging checks passed`. If an invariant or coverage assertion fails, it throws `AssertionError` instead. The test enumerates all lists of length zero through three over the 15 valid closed intervals with endpoints between -2 and 2. Unlike a test that calls the same optimized method twice, the finite-domain oracle checks **coverage of each integer point** and verifies that output intervals remain strictly separated. Its bounded domain is intentional: allocating a point-by-point grid for arbitrary endpoints would be impractical.

The oracle's `x++` loop is safe here because it only sees coordinates between -2 and 2. Do not reuse this enumeration trick on the extreme-value example: incrementing from `Integer.MAX_VALUE` would overflow. The production algorithm never increments endpoints and works with those extremes because it compares them rather than subtracting them.

## 6. Edge cases and common interview mistakes

| Scenario | Expected behavior | Common error |
| --- | --- | --- |
| Empty input | Return empty output | Read the first interval before checking length |
| One interval | Return a value-equivalent interval | Return the caller's mutable row directly |
| Equal intervals | Return one interval | Emit both because starts tie |
| `[1, 10]`, `[3, 4]` | Return `[1, 10]` | Replace end with 4 instead of taking `max` |
| `[1, 2]`, `[2, 3]` | Merge for closed ranges | Use `<` without deciding endpoint semantics |
| Negative coordinates | Merge by numeric order | Assume all values are positive |
| Extreme int endpoints | Sort correctly | Compare using `a[0] - b[0]` and overflow |
| Malformed row | Reject | Read `pair[1]` without validation |
| Unsorted input | Correct output after sorting | Scan in original order |
| Null input | Reject with a useful error | Unexpected `NullPointerException` |

In production, review whether accepting degenerate closed intervals such as `[7, 7]` fits the domain. Time ranges may need a time-zone-aware type and explicit boundaries; integers are appropriate for this tutorial but not a complete calendar model. If the input already meets a stronger contract (for example, it is always sorted), validation and copying can be tailored to that contract, but avoid changing semantics silently.

Another frequent error is claiming `O(1)` auxiliary space because the sweep stores only two integers. This ignores the defensive input copy and sort workspace as well as the output. Our implementation builds an `n`-row copy and up to `n` output rows, so its total additional storage is `O(n)` (and the object sort may use additional temporary references). If an interview permits in-place sorting and overwriting, the scan can reduce explicit per-interval allocations, but such a method mutates the caller's data and still needs to account for the sort implementation's workspace.

## 7. Complexity, alternatives, and trade-offs

For `n` input intervals, validation and defensive copying take `O(n)` time. Sorting object rows with the comparator dominates at `O(n log n)` worst-case comparisons. The scan takes `O(n)` and produces at most `n` intervals. Overall time is **`O(n log n)`** and additional memory including the copied rows and result is **`O(n)`**. This is not a measured benchmark; actual runtime depends on input ordering, allocation, JVM behavior, and hardware.

If the input is presorted by start and may be read without copying, a single scan takes `O(n)`. If the task requires tracking the current set of overlapping ranges as intervals arrive online, a different ordered structure may be appropriate, and the simple one-shot sort-and-scan approach cannot promise efficient incremental updates. If intervals have priority labels or metadata, merging only their numeric coverage may discard required information; first agree on a conflict-resolution rule.

A heap is generally unnecessary when the entire batch is available. A graph of overlaps can model connectivity but costs much more for this one-dimensional union task. A sweep-line event algorithm is useful when you need overlap counts, not just the resulting union. Dynamic programming is not warranted: no branching optimization choices remain after sorting.

### How to change endpoint semantics safely

For half-open time intervals `[start, end)`, two consecutive appointments `[1, 3)` and `[3, 5)` are adjacent but do not overlap. If the task requires preserving that separation, change the overlap test to `nextStart < end`, **and** decide how to treat empty `[x, x)` ranges. The shown implementation deliberately accepts single-point closed intervals, so changing only one operator is not a general conversion to half-open semantics. Document the choice in the API and add tests around equal boundaries.

## 8. Verification, troubleshooting, and rollback

Compile and execute the complete class rather than copying isolated snippets. A missing Java compiler means a JRE or incomplete JDK configuration may be installed; compare `java -version` with `javac -version` and ensure the compiler is on `PATH`. If the class cannot be found, run `java MergeIntervals` from the directory where `javac` produced `MergeIntervals.class`, without a `.class` suffix. The source filename and public class name must match exactly.

If the sample test fails, inspect the sort comparator and confirm that `currentEnd` is updated with `max`. If the finite-domain coverage test fails, check that the final active block is added after the loop. If an interview platform expects non-touching boundaries, confirm whether its intervals are half-open before changing `<=` to `<`. Do not suppress an assertion without first reconciling the input contract.

This tutorial does not write external files, call remote APIs, or modify persistent application state. To roll back the local demonstration, delete the source and generated `MergeIntervals.class` from your scratch directory; ensure the directory contains no unrelated project files before removing anything. In an application integration, revert your own code change through version control and rerun the service's relevant tests. Avoid rewriting production scheduling data based on a new endpoint policy without a separate migration and validation plan.

## Official Java references and further reading

- [Oracle Java SE 21: Arrays.sort with Comparator](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html) — documents the object-array comparator sort used for the copied input rows.
- [Oracle Java SE 21: Comparator.comparingInt](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html) — provides an overflow-safe way to compare extracted integer keys.
- [Oracle Java SE 21: ArrayList](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html) — documents the dynamic list used to accumulate completed ranges.

For another sorted-array interview pattern, read [Lower and Upper Bound Binary Search in Java](/en/tutorials/binary-search-lower-upper-bound-java/), or explore the full [tutorial collection](/en/tutorials/).
