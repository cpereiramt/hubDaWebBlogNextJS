---
title: 'Binary Search in Java: Lower Bound, Upper Bound, and Duplicates'
date: '2026-12-19'
lang: 'en'
category: 'tutorials'
tags: ['java', 'algorithms', 'binary-search', 'arrays', 'coding-interviews']
summary: 'Implement binary search boundaries in Java, find first and last occurrences in sorted arrays, avoid off-by-one errors, and verify results with deterministic tests.'
draft: false
---

A coding interview asks where a value first appears in a sorted array. You write binary search, find the value, and return immediately. Your solution passes arrays with unique values but fails on `[1, 2, 2, 2, 5]`: the first `2` is at index `1`, yet an ordinary binary search may find any matching index. A related question asks where a new value should be inserted without disturbing sorted order. Both are **boundary-search** problems, not simply existence checks.

This tutorial builds two reusable Java methods: `lowerBound`, the first index whose value is **greater than or equal to** a target, and `upperBound`, the first index whose value is **strictly greater than** that target. Together they identify the range of duplicates, calculate occurrence counts, and express insertion points without extra scans. We will establish the loop invariant, compare a linear baseline, trace an example, discuss failure modes, and run a self-contained test program.

The code uses only Java standard-library features available since Java 8. **Java 21** is the recommended JDK for following the commands; no framework, account, network access, or additional dependencies are needed. The array must be sorted in **nondecreasing order**, including possible duplicates and negative integers. Neither boundary method sorts the array, and neither attempts to validate that precondition on every call: doing so would make each search linear.

## 1. Recognize when boundary binary search fits

Ordinary binary search answers *does this target exist?* or *where is one matching element?* Boundary search answers a stronger question: *at what index does a monotonic predicate first become true?* For a nondecreasing array `a`, the predicate `a[i] >= target` is false for an initial prefix and true thereafter. The predicate `a[i] > target` has the same shape but transitions later when duplicate target values appear.

Define the return values precisely:

- **Lower bound:** smallest index `i` with `a[i] >= target`, or `a.length` when none exists.
- **Upper bound:** smallest index `i` with `a[i] > target`, or `a.length` when none exists.
- **First occurrence:** lower bound if that index is inside the array and equals the target; otherwise `-1`.
- **Last occurrence:** upper bound minus one, but only if the target actually occurs; otherwise `-1`.
- **Count of occurrences:** `upperBound(a, target) - lowerBound(a, target)`.

This vocabulary is useful for insertion positions, sorted log timestamps, indexes, and interview questions phrased as *first position satisfying a condition*. Unlike a sliding-window technique, it does not maintain a contiguous segment while scanning from left to right. It discards approximately half of the remaining **index search space** on each iteration. If you need to choose a technique for a contiguous range with incremental state, see [Sliding Window in Java](/en/tutorials/sliding-window-java-fixed-variable-coding-interviews/). If you need a pair whose sum matches a target, compare [Two Pointers in Java](/en/tutorials/two-pointers-pair-sum-java-coding-interviews/).

### Prerequisites and setup

Check that the Java compiler and runtime are installed and refer to the JDK you intend to use:

```bash
java -version
javac -version
```

Save the complete source in section 5 as `BinarySearchBounds.java`. Run these commands from that directory:

```bash
javac BinarySearchBounds.java
java BinarySearchBounds
```

On Windows PowerShell, the same commands work when `java` and `javac` are on your `PATH`. The expected success message is printed only after every check in the program has passed; it is not a substitute for running the test on your machine.

## 2. Start with a linear baseline

A linear scan finds the first position at least as large as the target by checking indices in order:

```java
static int lowerBoundLinear(int[] a, int target) {
    for (int i = 0; i < a.length; i++) {
        if (a[i] >= target) return i;
    }
    return a.length;
}
```

That method is straightforward and remains valid for sorted arrays, but it inspects up to `n` values. Its time complexity is `O(n)` with `O(1)` auxiliary space. A corresponding upper-bound scan changes `>=` to `>`. An array with millions of entries can require many comparisons, even though ordering lets us rule out entire regions. The binary approach uses that ordering to find the transition in `O(log n)` comparisons while retaining `O(1)` extra space.

The distinction between equality and the transition matters. Consider `[1, 2, 2, 2, 5]` with target `2`. Finding `a[mid] == 2` is not sufficient to determine the first or last match. You must continue searching a half that may contain an earlier or later valid index.

## 3. Lower bound with a half-open interval

Use the search interval `[left, right)`: `left` is inclusive, `right` is exclusive. Initially it spans the whole array: `left = 0`, `right = a.length`. The boundary we want always lies in the **candidate interval** from `left` through `right`, inclusive as a possible insertion point; an index equal to `a.length` is a legitimate result even though it is not a valid array access.

```java
static int lowerBound(int[] a, int target) {
    if (a == null) throw new IllegalArgumentException("array must not be null");
    int left = 0;
    int right = a.length;
    while (left < right) {
        int mid = left + (right - left) / 2;
        if (a[mid] < target) {
            left = mid + 1;
        } else {
            right = mid;
        }
    }
    return left;
}
```

The invariant has two parts: all indices strictly before `left` contain values below the target, while all indices at or after `right` (that are within the array) contain values at least as large as the target. Initially both claims are vacuous. If `a[mid] < target`, every index at or before `mid` is too small because the array is sorted, so set `left = mid + 1`. Otherwise, `mid` might be the answer, and every later index cannot be an earlier answer, so set `right = mid`. Each step shrinks the interval without dropping the first qualifying position. When `left == right`, that index is the boundary.

The midpoint expression `left + (right - left) / 2` is safer than `(left + right) / 2`: the latter can overflow a signed Java `int` for sufficiently large positive indices. In this implementation `0 <= left <= right <= a.length`, so the difference is nonnegative and within the integer index range. Division rounds down, which ensures progress even when the candidate range has one element.

### Walk through duplicates

For `a = [1, 2, 2, 2, 5]` and `target = 2`:

| Iteration | `left` | `right` | `mid` | `a[mid]` | Update |
| --- | ---: | ---: | ---: | ---: | --- |
| 1 | 0 | 5 | 2 | 2 | `right = 2` |
| 2 | 0 | 2 | 1 | 2 | `right = 1` |
| 3 | 0 | 1 | 0 | 1 | `left = 1` |

The pointers meet at `1`. This is the first position where the value is at least `2`, even though the initial midpoint was another occurrence at index `2`. For target `4`, the lower bound is `4`, the position of `5`: the boundary is an **insertion position**, not necessarily a match. For target `8`, it is `5`, one past the final element.

## 4. Upper bound and the occurrence range

The upper-bound algorithm changes one comparison. We discard `mid` when its value is **less than or equal** to the target; we keep `mid` when it is greater:

```java
static int upperBound(int[] a, int target) {
    if (a == null) throw new IllegalArgumentException("array must not be null");
    int left = 0;
    int right = a.length;
    while (left < right) {
        int mid = left + (right - left) / 2;
        if (a[mid] <= target) {
            left = mid + 1;
        } else {
            right = mid;
        }
    }
    return left;
}
```

For `[1, 2, 2, 2, 5]` and `2`, the lower bound is `1` and upper bound is `4`. The matching indices are therefore `[1, 4)`, or `1`, `2`, and `3`. The count is `4 - 1 = 3`. If the target is absent, the two bounds are equal, so the count is zero. The half-open representation is especially convenient: there is no need for special-case arithmetic when the target appears at the last position or the array is empty.

To return a sentinel for a missing value, test that `lower < a.length && a[lower] == target` before accessing the array. Do **not** blindly index at `a[lower]`: lower bound can legally return `a.length`. To compute the last occurrence, first establish that the value exists and then subtract one from `upperBound`.

An insertion policy depends on which boundary you choose. Insert at `lowerBound` to place a new equal value **before** existing equals; insert at `upperBound` to place it **after** existing equals. Both preserve nondecreasing order. If you actually insert into a Java array, shifting elements still costs `O(n)` time; finding the position in logarithmic time does not make insertion logarithmic.

### Why not use `Arrays.binarySearch` directly?

Java already provides `Arrays.binarySearch(int[], int)`. According to the [official Java 21 Arrays API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html), the array must be sorted before using the method; if there are multiple matches, there is **no guarantee which matching index** it returns. If the key is missing, the return value is `-(insertionPoint) - 1`, where the insertion point is the first element greater than the key. That is useful for membership checks and insertion positions, but it is not a documented first-occurrence or last-occurrence API. The lower and upper methods above make duplicate handling explicit.

Likewise, `Collections.binarySearch` applies to lists rather than primitive arrays. Its documented sorted-input requirement and duplicate-index caveat are similar, but the list implementation and cost characteristics depend on the list type; refer to the [Java 21 Collections API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html) when switching containers.

## 5. Complete Java program with deterministic checks

The listing below includes production-style boundary methods, sentinel-based occurrence helpers, simple independent linear oracles, and exhaustive comparisons on small sorted arrays. It deliberately uses a manual `check` method because Java `assert` statements are disabled by default unless assertions are enabled at runtime. The tests cover empty arrays, negative values, duplicate runs, absent targets, and extreme `int` values.

```java
import java.util.Arrays;

public class BinarySearchBounds {
    static void requireArray(int[] a) {
        if (a == null) throw new IllegalArgumentException("array must not be null");
    }

    static int lowerBound(int[] a, int target) {
        requireArray(a);
        int left = 0, right = a.length;
        while (left < right) {
            int mid = left + (right - left) / 2;
            if (a[mid] < target) left = mid + 1;
            else right = mid;
        }
        return left;
    }

    static int upperBound(int[] a, int target) {
        requireArray(a);
        int left = 0, right = a.length;
        while (left < right) {
            int mid = left + (right - left) / 2;
            if (a[mid] <= target) left = mid + 1;
            else right = mid;
        }
        return left;
    }

    static int firstOccurrence(int[] a, int target) {
        int first = lowerBound(a, target);
        return first < a.length && a[first] == target ? first : -1;
    }

    static int lastOccurrence(int[] a, int target) {
        int first = lowerBound(a, target);
        if (first == a.length || a[first] != target) return -1;
        return upperBound(a, target) - 1;
    }

    static int countOccurrences(int[] a, int target) {
        return upperBound(a, target) - lowerBound(a, target);
    }

    static int linearLower(int[] a, int target) {
        for (int i = 0; i < a.length; i++) if (a[i] >= target) return i;
        return a.length;
    }

    static int linearUpper(int[] a, int target) {
        for (int i = 0; i < a.length; i++) if (a[i] > target) return i;
        return a.length;
    }

    static void check(boolean ok, String description) {
        if (!ok) throw new AssertionError(description);
    }

    static void test(int[] a, int target) {
        int lower = lowerBound(a, target);
        int upper = upperBound(a, target);
        check(lower == linearLower(a, target), "lower " + Arrays.toString(a) + "/" + target);
        check(upper == linearUpper(a, target), "upper " + Arrays.toString(a) + "/" + target);
        check(lower <= upper, "boundary order");
        check(countOccurrences(a, target) == upper - lower, "count");
        boolean present = lower < a.length && a[lower] == target;
        check(firstOccurrence(a, target) == (present ? lower : -1), "first");
        check(lastOccurrence(a, target) == (present ? upper - 1 : -1), "last");
    }

    public static void main(String[] args) {
        int[] example = {1, 2, 2, 2, 5};
        check(lowerBound(example, 2) == 1, "example lower");
        check(upperBound(example, 2) == 4, "example upper");
        check(firstOccurrence(example, 4) == -1, "missing");
        check(lastOccurrence(example, 2) == 3, "example last");
        test(new int[]{}, 0);
        test(new int[]{-5, -5, 0, 3}, -5);
        test(new int[]{Integer.MIN_VALUE, 0, Integer.MAX_VALUE}, Integer.MAX_VALUE);
        test(new int[]{Integer.MIN_VALUE, 0, Integer.MAX_VALUE}, Integer.MIN_VALUE);
        test(new int[]{2, 2, 2, 2}, 2);
        test(example, 8);

        // Exhaust all sorted arrays of length 0..7 with values from {-1, 0, 1}.
        // Enumerate nondecreasing arrays through recursive index choices.
        for (int n = 0; n <= 7; n++) {
            int[] a = new int[n];
            enumerate(a, 0, 0);
        }
        System.out.println("All binary-search boundary checks passed");
    }

    static void enumerate(int[] a, int index, int minimumChoice) {
        if (index == a.length) {
            for (int target = -2; target <= 2; target++) test(a, target);
            return;
        }
        for (int choice = minimumChoice; choice < 3; choice++) {
            a[index] = choice - 1;
            enumerate(a, index + 1, choice);
        }
    }
}
```

The full listing was compiled and executed locally with OpenJDK 21.0.12.1 during article preparation. The run completed with the following output; this verifies the included test cases, not arbitrary inputs or production performance:

```text
All binary-search boundary checks passed
```

The executed exhaustive routine enumerates **all nondecreasing arrays of lengths zero through seven over the three values `-1`, `0`, and `1`** and compares each optimized boundary with a separately implemented linear scan for targets `-2` through `2`. That is systematic verification within a finite domain, not a proof for every Java array size. If the result differs locally, inspect the Java compiler error or the first assertion message rather than assuming the expected line will be printed.

## 6. Complexity, correctness, and trade-offs

For an array of length `n`, each loop iteration approximately halves the remaining interval. Once the interval is empty the algorithm stops, yielding `O(log n)` time and `O(1)` auxiliary space for each bound. Checking for an occurrence after the lower bound is constant additional work; counting uses two bounds and remains `O(log n)`. The linear baseline uses `O(n)` time and no additional storage. Neither implementation creates a copy of the input.

Binary search is not inherently the best choice for every search. For an **unsorted** array, a linear scan finds the first occurrence by index without preprocessing, whereas boundary search has no valid monotonic predicate. Sorting a copy costs additional time and memory and destroys the relationship to original indices unless that mapping is retained. For a small array searched only once, linear scanning is often easier to reason about. The binary version earns its complexity advantage when data is already sorted or many queries share the same sorted data.

You can generalize boundary search to a monotonic Boolean condition over indices. But verify monotonicity before coding: if the predicate can transition from false to true and back again, discarding half the search space is not sound. A different family of problems, *binary search on the answer*, asks whether some candidate capacity, threshold, or time is feasible. Those problems still require a monotonic feasibility property, but evaluating the predicate may cost more than `O(1)`, so the overall runtime is `O(log R * costOfCheck)` across a candidate range of size `R`.

A subtle consideration is whether a data set is mutating while you search it. Concurrent modifications can invalidate sorted order or invalidate the relationship between comparisons. The methods shown assume an ordinary stable array for the duration of the call. For concurrent access, establish an appropriate snapshot or synchronization policy at the application layer; adding `volatile` to an array reference does not make its elements or ordering transactional.

## 7. Troubleshooting and interview pitfalls

| Symptom | Likely cause | Correction |
| --- | --- | --- |
| Returns a middle duplicate, not the first | Returns immediately on equality | Use `right = mid` when the lower-bound predicate succeeds. |
| Infinite loop with two remaining candidates | Interval does not shrink | Keep `[left, right)` and update `left = mid + 1` or `right = mid`. |
| `ArrayIndexOutOfBoundsException` on missing large target | Treats insertion position as an existing element | Check `lower < a.length` before indexing. |
| First/last match incorrect for repeated values | Uses the same comparison in both methods | Lower uses `<`; upper uses `<=` in the advance branch. |
| Nonsensical answer for apparently sorted input | Input is unsorted or ordered descending | Sort appropriately first or change the comparison and prove a new invariant. |
| Midpoint becomes negative on very large arrays | Uses `(left + right) / 2` | Use `left + (right - left) / 2`. |
| Wrong count for absent target | Assumes an insertion point implies a match | Use `upper - lower`, which is zero for absent targets. |

If an interview implementation fails, write down `left`, `right`, and `mid` for an empty array, a singleton, all-equal values, a missing target before the minimum, and a missing target after the maximum. Those examples typically expose wrong boundary semantics faster than randomly generated values. Preserve the simple linear methods as a debugging oracle for small tests; they are not a performance replacement for very large, sorted inputs.

If you integrated an incorrect boundary search into an application, **rollback** to its previous search implementation or temporarily use the linear oracle while you correct and test the invariant. Do not change the underlying array or sort it in place just to make a search appear to pass, especially when callers depend on current ordering or original indices. This example has no external state, credentials, or persistent resources to undo; remove the generated `BinarySearchBounds.class` file if you want to clean the working directory.

## 8. Interview explanation checklist

State that the input is sorted and that the output can be an insertion index equal to `n`. Specify which inequality defines the transition. Choose either inclusive or half-open boundaries and keep that convention consistent. Explain which half is eliminated on every iteration, including the equality case. Use an overflow-safe midpoint, prove that the interval strictly shrinks, and discuss why duplicate handling requires a boundary instead of an arbitrary match. Finally, test missing values and all-duplicate arrays, and report both time and space complexity.

For practice, extend the helper to return the half-open range of matches as an `int[]` containing lower and upper bounds, or write the descending-order analogue with explicitly reversed comparisons. Another exercise is to search a sorted array of objects using a comparator consistent with the sort ordering. The core idea stays the same: identify the first index for which a truly monotonic predicate becomes true.

## Official references

- [Oracle Java SE 21 `Arrays` API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html) — sorted-input preconditions, binary search return values, and duplicate-index behavior.
- [Oracle Java SE 21 `Collections` API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html) — sorted-list binary search and its documented constraints.
- [Java Language Specification SE 21, Integer Operations](https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.2.2) — fixed-width integer arithmetic and overflow semantics underlying midpoint selection.
