---
title: 'Two Pointers vs HashMap in Java: Find a Pair with a Target Sum'
date: '2026-12-10'
lang: 'en'
category: 'tutorials'
tags: ['java', 'algorithms', 'two-pointers', 'hashmap', 'coding-interviews']
summary: 'Learn when a sorted pair-sum problem needs two pointers, when an unsorted array needs a HashMap, and how to test both solutions in Java 21.'
draft: false
---

A coding interview asks you to find two *different array positions* whose values add up to a target. The first instinct is often to write two loops. That is a correct starting point, but it can cost quadratic time. A better answer depends on one detail that candidates sometimes miss: **is the input sorted, and must you return original indexes?**

For an already sorted array, pointers at opposite ends can find a pair in linear time using constant auxiliary space. For an unsorted array, a `HashMap` can preserve original positions and usually find a pair in expected linear time, trading memory for speed. Sorting the unsorted input first is possible, but it changes the complexity and can lose original indexes unless you track them.

This guide uses Java 21, with code compatible with Java 17 and later because it uses records. It provides two original, interview-style variations, a brute-force reference, a single executable Java class, exhaustive checks on small arrays, boundary conditions, and a proof of why pointer movement is safe. No external dependencies are needed.

## 1. Recognize the pair-sum pattern

Imagine the first task:

> An integer array is sorted in ascending order. Return any pair of distinct zero-based positions whose values sum to a given target, or report no pair.

For example, in `[-7, -1, 2, 4, 9]`, target `3` can be formed by `-1 + 4`; the valid indexes are `(1, 3)`. You cannot use the same index twice. Duplicated values are fine *if they occupy different positions*: `[8, 8]` can form `16`, but `[8]` cannot.

This is an **opposite-direction two-pointer** problem when the array is sorted. The sorted order gives you a safe rule for discarding candidates. It differs from the **sliding-window** pattern, where a contiguous interval expands and contracts. If you are deciding between these techniques, read our [sliding-window guide for Java coding interviews](/en/tutorials/sliding-window-java-fixed-variable-coding-interviews/) as a companion.

Ask these questions before choosing an implementation:

- Is the array guaranteed to be sorted? The opposite-end proof depends on ascending order.
- Do you need *any* valid pair, the first in some specified order, or *all* pairs? The code below returns any one pair, not a list of all answers.
- Must the output preserve positions in the *original* unsorted input? Sorting values alone does not preserve that mapping.
- Can the target or the sum exceed a signed 32-bit integer? A wide intermediate type avoids overflow.
- May you modify the input? Both methods below leave the caller's array unchanged.

The first variant is already sorted; the second is not. Keeping their contracts separate makes the algorithm choice and its trade-offs explicit.

### Prerequisites and version scope

Install a JDK 17 or newer; Java 21 is the recommended baseline for the example. A command-line terminal and a text editor are sufficient. Check that both tools are available:

```bash
java -version
javac -version
```

Save the complete listing in section 5 as `TwoPointerPairSum.java`. Compile and execute it from that directory:

```bash
javac TwoPointerPairSum.java
java TwoPointerPairSum
```

These commands also work in PowerShell when the JDK is correctly installed and exposed on `PATH`. If a Windows terminal cannot locate `java` or `javac`, see our [Windows 11 PATH troubleshooting guide](/en/troubleshooting/fix-windows-11-path-not-updating-powershell-vscode/). No database, web service, API key, or external library is required.

## 2. Start with the brute-force solution

The most direct algorithm examines every unordered pair of different indexes. For each `i`, compare it only with `j > i`. The condition `j > i` makes repeated use of one position impossible and avoids checking the same unordered pair twice.

```java
static boolean bruteHasPair(int[] values, long target) {
    for (int i = 0; i < values.length; i++)
        for (int j = i + 1; j < values.length; j++)
            if ((long) values[i] + values[j] == target) return true;
    return false;
}
```

There are `n * (n - 1) / 2` comparisons when no answer exists. Therefore, the worst-case runtime is **O(n²)** and the additional space is **O(1)**. An early match may finish sooner, but that does not change the worst-case bound.

This approach matters beyond being the slow answer: it becomes a small, independent *oracle* for testing optimized algorithms. You can exhaustively enumerate short arrays, compare whether each algorithm finds a pair when the oracle says one exists, and validate any indexes the optimized algorithm returns. That catches subtle pointer and duplicate-value mistakes without claiming that a finite test proves correctness.

## 3. Optimize an already sorted array with opposite-end pointers

Set `left = 0` and `right = n - 1`. At each step calculate the sum of the elements at those positions.

- If the sum equals the target, the two distinct indexes are the answer.
- If the sum is too small, move `left` one position right. Because values are sorted, pairing the current left value with any index at or before `right` cannot produce a larger sum than the one you just checked.
- If the sum is too large, move `right` one position left. Pairing the current right value with any index at or after `left` cannot produce a smaller sum than the one you just checked.

Stop when `left >= right`, because a one-element pair is forbidden. Each step reduces the distance between pointers; at most `n - 1` pointer moves are needed.

The core implementation is compact:

```java
static Optional<Pair> sortedPair(int[] sorted, long target) {
    if (sorted == null) throw new IllegalArgumentException("array is null");
    int left = 0, right = sorted.length - 1;
    while (left < right) {
        long sum = (long) sorted[left] + sorted[right];
        if (sum == target) return Optional.of(new Pair(left, right));
        if (sum < target) left++;
        else right--;
    }
    return Optional.empty();
}
```

The method assumes that the caller satisfies the sorted-input precondition. Checking sortedness would itself take O(n) time, but this example intentionally keeps the search method's contract explicit rather than adding another scan. A production API can validate input when its callers are not trusted.

### Walk through an example

Use the sorted input `[-7, -1, 2, 4, 9]`, with target `3`:

| Left index/value | Right index/value | Sum | Action |
| --- | --- | --- | --- |
| `0 / -7` | `4 / 9` | `2` | Too small; move left to 1 |
| `1 / -1` | `4 / 9` | `8` | Too large; move right to 3 |
| `1 / -1` | `3 / 4` | `3` | Return `(1, 3)` |

A sum smaller than the target does not justify moving the *right* pointer: it would discard large values that might be needed. Similarly, moving the left pointer when a sum is too large may discard the only workable small value. The direction is determined by the sorted-order invariant, not by intuition about the target.

This is the opposite-end method described in the [USACO Guide's two-pointer explanation](https://usaco.guide/silver/two-pointers). Unlike a hash-based approach, the pointer scan requires no auxiliary collection. The search itself takes **O(n)** time and **O(1)** additional space. If you need to sort first, the overall time is no longer just O(n).

## 4. Preserve original indexes in an unsorted array with a HashMap

Now change the task:

> Given an array in arbitrary order, return any two distinct *original* positions whose values add up to the target.

The opposite-end pointer rule is no longer safe because the current endpoints say nothing about values between them. For example, `[8, 3, 8, -2]` with target `16` has a valid pair at indexes `(0, 2)`, even though they are not adjacent. Sorting values would make it easier to run pointers, but original positions would have to be tracked separately.

Instead, walk once from left to right. For each value `x`, ask whether `target - x` has already appeared. Store the earliest index for each previously seen value in a map. **Check for a complement before inserting the current value**, so the current position cannot be paired with itself.

```java
static Optional<Pair> unsortedPair(int[] values, long target) {
    if (values == null) throw new IllegalArgumentException("array is null");
    Map<Long, Integer> seen = new HashMap<>();
    for (int i = 0; i < values.length; i++) {
        long complement = target - values[i];
        Integer previous = seen.get(complement);
        if (previous != null) return Optional.of(new Pair(previous, i));
        seen.putIfAbsent((long) values[i], i);
    }
    return Optional.empty();
}
```

For the unsorted example, the first `8` is stored as `(8 -> 0)`. The `3` is stored as `(3 -> 1)`. When the second `8` arrives, `16 - 8 = 8` is already in the map, and the method returns `(0, 2)`. If the array had only a single `8`, no match would be returned for target `16`.

The `Map` interface supports `get` and `putIfAbsent`; consult the [Oracle Java 21 Map documentation](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html) for their contracts. The [Java 21 HashMap documentation](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html) describes expected constant-time basic operations when keys are adequately dispersed. That gives the method **expected O(n)** time, with **O(n)** additional space. Do not promise an unconditional worst-case O(n) for arbitrary hash behavior.

Use `long` for both the sum and complement. If `target` is larger than `Integer.MAX_VALUE`, using an `int` complement can wrap and create false matches. Using a map with `Long` keys and `Integer` values keeps the key representation consistent. Note that `target - values[i]` itself could overflow if the caller passes an extreme `long` target; if your API truly accepts *any* `long`, use a checked subtraction or constrain the target range to the sum of two `int` values, which is the contract of this example. A target outside `[-4294967296, 4294967294]` cannot be reached by two Java `int` values. The code immediately returns no result for impossible targets before complement subtraction.

## 5. Run a complete Java example with tests

This standalone class includes both optimized algorithms and a brute-force oracle. The sorted method returns indexes in the *sorted input array*; the unsorted method returns indexes from the original input. The exhaustive check enumerates arrays of lengths 0 through 5 using values `-2` through `2`, then checks targets `-6` through `6`. It checks existence against the oracle and validates the sum and distinctness of every returned pair. Boundary checks cover empty input, a single value, duplicates, sums outside the 32-bit range, and impossible extreme `long` targets.

```java
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

public class TwoPointerPairSum {
    record Pair(int firstIndex, int secondIndex) {}

    // Input is sorted ascending; returns indexes in that same array.
    static Optional<Pair> sortedPair(int[] sorted, long target) {
        if (sorted == null) throw new IllegalArgumentException("array is null");
        int left = 0, right = sorted.length - 1;
        while (left < right) {
            long sum = (long) sorted[left] + sorted[right];
            if (sum == target) return Optional.of(new Pair(left, right));
            if (sum < target) left++;
            else right--;
        }
        return Optional.empty();
    }

    // Input can be unsorted; preserves original indexes.
    static Optional<Pair> unsortedPair(int[] values, long target) {
        if (values == null) throw new IllegalArgumentException("array is null");
        if (target < -4294967296L || target > 4294967294L) return Optional.empty();
        Map<Long, Integer> seen = new HashMap<>();
        for (int i = 0; i < values.length; i++) {
            long complement = target - values[i];
            Integer previous = seen.get(complement);
            if (previous != null) return Optional.of(new Pair(previous, i));
            seen.putIfAbsent((long) values[i], i);
        }
        return Optional.empty();
    }

    static boolean bruteHasPair(int[] values, long target) {
        for (int i = 0; i < values.length; i++)
            for (int j = i + 1; j < values.length; j++)
                if ((long) values[i] + values[j] == target) return true;
        return false;
    }

    static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    static void checkPair(int[] input, long target, Optional<Pair> found) {
        check(found.isPresent() == bruteHasPair(input, target),
                "existence mismatch for " + Arrays.toString(input) + " target=" + target);
        if (found.isPresent()) {
            Pair pair = found.get();
            check(pair.firstIndex() >= 0 && pair.firstIndex() < pair.secondIndex()
                    && pair.secondIndex() < input.length, "invalid indexes");
            check((long) input[pair.firstIndex()] + input[pair.secondIndex()] == target,
                    "invalid sum");
        }
    }

    static void enumerate(int[] values, int position) {
        if (position == values.length) {
            int[] sorted = values.clone();
            Arrays.sort(sorted);
            for (long target = -6; target <= 6; target++) {
                checkPair(sorted, target, sortedPair(sorted, target));
                checkPair(values, target, unsortedPair(values, target));
            }
            return;
        }
        for (int number = -2; number <= 2; number++) {
            values[position] = number;
            enumerate(values, position + 1);
        }
    }

    public static void main(String[] args) {
        int[] sorted = {-7, -1, 2, 4, 9};
        check(sortedPair(sorted, 3).equals(Optional.of(new Pair(1, 3))), "sorted demo");
        int[] arbitrary = {8, 3, 8, -2};
        check(unsortedPair(arbitrary, 16).equals(Optional.of(new Pair(0, 2))), "duplicate demo");
        check(sortedPair(new int[0], 0).isEmpty(), "empty array");
        check(unsortedPair(new int[]{5}, 10).isEmpty(), "one value");
        check(sortedPair(new int[]{Integer.MAX_VALUE, Integer.MAX_VALUE}, 4294967294L).isPresent(), "wide sum");
        check(unsortedPair(new int[]{Integer.MIN_VALUE, Integer.MIN_VALUE}, -4294967296L).isPresent(), "wide complement");
        check(unsortedPair(new int[]{2, 3}, Long.MAX_VALUE).isEmpty(), "impossible high target");
        check(unsortedPair(new int[]{2, 3}, Long.MIN_VALUE).isEmpty(), "impossible low target");
        for (int length = 0; length <= 5; length++) enumerate(new int[length], 0);
        System.out.println("All pair-sum checks passed");
    }
}
```

Expected output on success:

```text
All pair-sum checks passed
```

An `AssertionError` means one of the deterministic checks failed. The tests use `check(...)` rather than Java's `assert` keyword, so they run without enabling assertions with `-ea`. They test many small inputs, not all possible integers or every JVM configuration. In a real interview, explain the invariants and complexity in addition to showing the tests.

### Edge cases and contract decisions

| Input | Expected behavior | Why |
| --- | --- | --- |
| Empty or one-element array | No pair | Two distinct positions are required |
| `[8, 8]`, target `16` | Pair `(0, 1)` | Equal values at different indexes are valid |
| `[8]`, target `16` | No pair | The only value cannot be reused |
| Negative values | Supported | Ordering and complement lookup still work |
| Integer extremes | Supported | Sums and complements use `long` |
| Unsorted input passed to `sortedPair` | Contract violation | Pointer elimination is not valid |
| `null` input | `IllegalArgumentException` | Fail clearly rather than masking invalid input |

The example targets sums obtainable from two `int` values. Any `long` target outside this range is unreachable, and the unsorted method returns no match before performing subtraction; if generalizing the code to other numeric types, revisit overflow and subtraction rules rather than simply changing the method signature.

## 6. Compare complexity and alternatives

| Approach | Input requirement | Time | Extra space | Original indexes |
| --- | --- | --- | --- | --- |
| Nested loops | Any array | O(n²) worst case | O(1) | Yes |
| Opposite-end pointers | Already sorted | O(n) | O(1) | Yes, in the sorted input |
| HashMap lookup | Any array | Expected O(n) | O(n) | Yes |
| Copy and sort, then pointers | Any array | O(n log n) | Depends on copy and sort | Only if original indexes are retained |

If you only need a boolean answer and your data are already sorted, two pointers are particularly attractive. If you must return indexes from an unsorted input, a map is usually simpler than sorting value/index pairs. If memory is severely constrained and input mutation is allowed, sorting and two pointers can be reasonable, but you must account for the sort's cost and any index-preservation requirements.

Sorting a cloned primitive `int[]` with `Arrays.sort` protects the caller's input but uses additional array storage. Sorting value/index objects can retain original positions, at a memory cost; avoid saying that this workflow is O(1) space. If the input is a stream of unknown length, storing earlier values may be necessary, and a truly constant-space solution may be impossible under the same constraints.

The pair-sum problem also differs from the classic sliding-window maximum-sum problem: pair members need not be adjacent. Before selecting a technique, identify whether the problem asks for **two arbitrary positions** or a **contiguous subarray**.

## 7. Troubleshoot common interview mistakes

**The pointer loop misses a pair.** Confirm that the input is sorted ascending, that the condition is `left < right`, and that a too-small sum moves only `left` while a too-large sum moves only `right`. Do not move both pointers unless you have already found a match and are deliberately enumerating additional answers.

**The algorithm pairs an element with itself.** Check the map for a complement *before* inserting the current value. In the sorted method, never run a comparison when `left == right`.

**Negative or large inputs produce surprising results.** Cast before addition: `(long) leftValue + rightValue`. Writing `(long) (leftValue + rightValue)` is too late because integer overflow can already have occurred. Keep complements and map keys wide as well.

**The returned positions do not match the original input.** You may have sorted a copy without preserving a mapping to original indexes. Use the unsorted map method or sort objects containing both original position and value.

**The map-based solution consumes too much memory.** It deliberately stores up to O(n) distinct values. If the input is already sorted, switch to two pointers. If sorting is allowed, compare the memory cost of a copied array or index-carrying representation before deciding.

**The compilation command fails.** The public class name must match `TwoPointerPairSum.java`, and your terminal must use the directory containing that file. Check the JDK rather than a JRE-only installation. Java records require Java 16 or newer; use Java 17+ as stated above.

**How do I roll back the experiment?** No persistent state is changed by this program. Delete the disposable `TwoPointerPairSum.java` and its compiled `.class` files, or revert your separate solution file in version control. No credentials, privileged commands, or production services are involved. Do not paste proprietary interview questions or private datasets into public issue trackers while debugging.

## 8. Explain the invariant to an interviewer

For the sorted algorithm, the invariant is: **if a valid pair has not been returned, any still-possible pair can be searched within the current inclusive interval `[left, right]`.** If the endpoint sum is smaller than the target, no pair using the current left endpoint can work with a remaining right endpoint, because every other candidate there is no larger. Removing that left endpoint therefore cannot discard a valid answer. The symmetric argument justifies removing the right endpoint when the sum is too large.

For the unsorted algorithm, the invariant is: **before processing index `i`, the map contains values observed at earlier indexes only**. A found complement must therefore refer to a distinct earlier position. If a valid pair exists, the later position in that pair eventually encounters its earlier complement.

A strong interview explanation states the precondition, the invariant, why every move preserves it, and the work bound. That is more persuasive than memorizing code. Next, practice adapting the same framework to finding a closest sum, counting *all* unique pairs, or handling three values. Those are separate tasks with different duplicate-handling rules; do not assume this implementation solves them unchanged.

### Official and educational references

- [Oracle Java 21 Map API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html) — lookup and insertion contracts used by the unsorted solution.
- [Oracle Java 21 HashMap API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html) — conditional expected constant-time operations and collection behavior.
- [USACO Guide: Two Pointers](https://usaco.guide/silver/two-pointers) — opposite-end scans on sorted arrays and pointer-movement reasoning.

The references describe API and algorithm properties. The executable checks above are separate local verification; they do not constitute a benchmark, production certification, or a guarantee about a particular interview platform.
