---
title: 'Monotonic Stack in Java: Next Greater Element with Indices and Tests'
date: '2026-12-23'
lang: 'en'
category: 'tutorials'
tags: ['java', 'algorithms', 'monotonic-stack', 'arrays', 'coding-interviews']
summary: 'Solve next greater element in Java with a monotonic stack, handle strict comparisons and duplicates, prove O(n) time, and run differential tests.'
draft: false
---

An interview question asks: for every element in an array, find the **first strictly greater element to its right**. A naive solution scans later elements repeatedly. A *monotonic stack* remembers unresolved positions and answers them as soon as a larger value appears, reducing worst-case runtime from O(n squared) to O(n).

This original tutorial implements the pattern in Java 21, explains the invariant, walks through duplicates, and verifies the code against a brute-force reference. The language features also work on Java 8. No framework, account, dependency, or online judge is required.

We return **indices rather than values**. For input [2, 1, 2, 4, 3], the result is [3, 2, 3, -1, -1]. The first 2 (index 0) finds 4 at index 3. The 1 (index 1) finds 2 at index 2. The last two positions have no strictly greater element on the right. The sentinel -1 denotes a missing *index*, so negative array values remain valid.

## 1. Identify the pattern in an interview

Look for "next warmer day", "first greater number to the right", "next higher price", or "how many steps until a larger reading". These ask for the nearest future position satisfying a comparison, not the maximum value anywhere to the right.

Three details decide the contract. First, greater means strictly greater: equality does not qualify. Second, "to the right" excludes the current position and all previous ones. Third, the requested answer may be a value, index, or distance. Choosing indices internally preserves all three possibilities.

The original input need not be sorted. Only the stack of pending indices maintains an ordered relationship between their values. That makes this technique different from [binary search boundaries](/en/tutorials/binary-search-lower-upper-bound-java/) or [sliding windows](/en/tutorials/sliding-window-java-fixed-variable-coding-interviews/).

A monotonic stack also solves next smaller, previous greater, and greater-or-equal variants, but each changes the comparison or scan direction. State the requirement before adapting code.

## 2. Start with a quadratic reference solution

For each index, examine later positions in ascending order. Stop at the first strictly larger value. Initialize all answers to -1 so positions without a match remain unresolved.

~~~java
static int[] bruteForce(int[] values) {
    int[] answer = new int[values.length];
    Arrays.fill(answer, -1);
    for (int i = 0; i < values.length; i++) {
        for (int j = i + 1; j < values.length; j++) {
            if (values[j] > values[i]) {
                answer[i] = j;
                break;
            }
        }
    }
    return answer;
}
~~~

For a decreasing input, every outer iteration inspects almost all remaining positions. The number of comparisons approaches n times (n minus one) divided by two. This gives **O(n squared)** time in the worst case and O(n) space for the result array.

This simple method remains valuable after optimization: it is an independent test oracle. Randomized comparisons against a clear reference frequently reveal equality or off-by-one errors that a few example cases miss.

## 3. Derive the stack invariant

Process the input left to right. Maintain a stack of **indices whose next greater element has not been found**.

At each new index i, compare its value with the array value at the top pending index. While the new value is strictly greater, pop the top index and set its answer to i. After resolving all smaller pending values, push i.

The stack contains unresolved indices in processing order. Their associated values are **non-increasing from bottom to top**. Equal values remain pending, because they cannot resolve one another under a strict comparison. Every popped index already has the correct first-greater answer.

Why is each pop correct? The scan visits candidate positions in increasing order. If an earlier qualifying element had existed, the pending index would have been popped earlier. Thus the current position is the first qualifying index.

Why does an older, larger value stay underneath a newer, smaller value? A later value may exceed the newer candidate but remain too small for the older candidate. The stack retains that older unanswered question without rescanning the previous input.

This invariant is the heart of both the correctness proof and the complexity analysis. The stack is not simply a cache of recent values: it contains precisely the positions whose answers remain unknown.

## 4. Trace a duplicate-heavy input

Take [2, 1, 2, 4, 3]. The stack lists pending indices and associated values, from bottom to top.

| Index | Current value | Resolution | Pending stack |
| --- | --- | --- | --- |
| 0 | 2 | None | 0(2) |
| 1 | 1 | None | 0(2), 1(1) |
| 2 | 2 | Resolve index 1, retain equal index 0 | 0(2), 2(2) |
| 3 | 4 | Resolve indices 2 and 0 | 3(4) |
| 4 | 3 | None | 3(4), 4(3) |

The final answer is [3, 2, 3, -1, -1]. The crucial equality test occurs at index 2: the new 2 exceeds 1 but does not exceed the earlier 2. Using greater-or-equal would produce a wrong answer for index 0.

This mistake often survives simple examples without duplicates. Always include all-equal and duplicate-heavy cases when testing a strict comparison.

## 5. Complete runnable Java 21 implementation

Save the following self-contained class as NextGreater.java. It includes the optimized method, an independent brute-force implementation, fixed assertions, and deterministic randomized comparisons.

~~~java
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Deque;
import java.util.Random;

public class NextGreater {
    static int[] nextGreaterIndices(int[] values) {
        int[] answer = new int[values.length];
        Arrays.fill(answer, -1);
        Deque<Integer> pending = new ArrayDeque<>();
        for (int i = 0; i < values.length; i++) {
            while (!pending.isEmpty() && values[i] > values[pending.peek()]) {
                answer[pending.pop()] = i;
            }
            pending.push(i);
        }
        return answer;
    }

    static int[] bruteForce(int[] values) {
        int[] answer = new int[values.length];
        Arrays.fill(answer, -1);
        for (int i = 0; i < values.length; i++) {
            for (int j = i + 1; j < values.length; j++) {
                if (values[j] > values[i]) {
                    answer[i] = j;
                    break;
                }
            }
        }
        return answer;
    }

    static void check(int[] input, int[] expected) {
        if (!Arrays.equals(nextGreaterIndices(input), expected)) {
            throw new AssertionError("Unexpected result for " + Arrays.toString(input));
        }
    }

    public static void main(String[] args) {
        check(new int[]{2, 1, 2, 4, 3}, new int[]{3, 2, 3, -1, -1});
        check(new int[]{4, 4, 4}, new int[]{-1, -1, -1});
        check(new int[]{5, 4, 3}, new int[]{-1, -1, -1});
        check(new int[]{-3, -1, -2, 0}, new int[]{1, 3, 3, -1});
        check(new int[]{}, new int[]{});
        Random random = new Random(20261223L);
        for (int length = 0; length <= 30; length++) {
            for (int run = 0; run < 500; run++) {
                int[] input = new int[length];
                for (int i = 0; i < length; i++) input[i] = random.nextInt(15) - 7;
                if (!Arrays.equals(nextGreaterIndices(input), bruteForce(input))) {
                    throw new AssertionError("Differential test failed: " + Arrays.toString(input));
                }
            }
        }
        System.out.println("All fixed and 15500 differential cases passed.");
    }
}
~~~

Compile and run it with a JDK on your PATH:

~~~bash
javac NextGreater.java
java NextGreater
~~~

The expected successful output is:

~~~text
All fixed and 15500 differential cases passed.
~~~

**Actual verification:** This exact class was compiled and executed using OpenJDK 21.0.12.1 during article preparation. All five fixed assertions and 15,500 deterministic differential cases passed. These results are functional tests, not a performance benchmark, a production trial, or a claim of exhaustive input coverage.

The method requires a **non-null int array** and does not mutate its input. A null input causes NullPointerException; the public API contract should decide whether that is appropriate. Empty arrays return an empty answer. Negative values work because the algorithm compares values directly rather than subtracting integers, and -1 represents only the absence of an index.

## 6. Prove O(n) time despite nested loops

The while loop sits inside a for loop, but this does not imply quadratic runtime. Each input index enters the stack **once** and leaves at most once. Across the whole execution, there are at most n pushes and n pops, plus constant work around those operations.

Therefore the total runtime is **O(n)**. The output array is O(n), and the stack may hold all n indices on a decreasing input, so auxiliary stack memory is also **O(n)**. The improvement trades memory for avoiding repeated comparisons.

We use ArrayDeque through Deque. Oracle documents push, pop, and peek as stack operations and notes that most ArrayDeque operations run in amortized constant time. Oracle also recommends Deque implementations in preference to the legacy Stack class for LIFO operations.

The stack stores Integer indices and therefore boxes primitive values. For enormous performance-sensitive arrays, a primitive int array plus stack pointer can avoid boxing, but requires more manual bookkeeping. Prefer readable standard collections until measurements justify another implementation.

## 7. Adapt to related interview variants

**Return values:** After computing a valid next index, read its value from the original array. If input values can equal -1, do not conflate the value -1 with the missing-index sentinel.

**Return distances:** For a resolved index i, compute answer[i] minus i. For unresolved positions use the sentinel required by the problem, often zero or minus one.

**Include equality:** Replace the strict greater-than comparison with greater-than-or-equal. Equal values now resolve each other. Update the tests to reflect the changed requirement.

**Next smaller:** Reverse the comparison and maintain non-decreasing pending values. Recheck the proof and edge cases rather than changing only one character without thought.

**Nearest previous:** Scan from the other direction or adapt the stack to answer previous-neighbor questions. State explicitly which position is considered nearest.

**Circular arrays:** A second conceptual pass can resolve wraparound candidates. Do not overwrite already resolved indices. The present solution intentionally addresses non-circular input only.

These adjustments share a data structure but not necessarily the same invariant. Understanding the comparison and scan direction is more transferable than memorizing a snippet.

## 8. Diagnose common hidden-test failures

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Equal numbers count as greater | Wrong pop condition | Keep strict greater-than |
| Correct next value but wrong index | Stored values rather than indices | Push indices |
| Empty-stack exception | Peek or pop without a guard | Check isEmpty first |
| Finds largest but not nearest greater | Maximizes instead of finding first | Resolve at first qualifying encounter |
| Decreasing arrays return garbage | Incorrect unresolved sentinel | Initialize answers to -1 |
| Empty arrays fail | Assumed at least one item | Return an empty result |

Test all-equal, increasing, decreasing, alternating, empty, single-item, and negative-number inputs. Differential testing adds more coverage by comparing the optimized algorithm against an independently written simple reference.

For interviews, explain four things clearly: what each pending index means, why stack values are non-increasing, why equality matters, and why any index is popped at most once. That explanation proves correctness and complexity, instead of merely showcasing a memorized technique.

## 9. Official references and further practice

These official Java SE 21 references support the collection APIs used in the example:

- [Oracle ArrayDeque](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayDeque.html): resizable deque, stack operations, and amortized costs.
- [Oracle Deque](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Deque.html): push, pop, and peek as LIFO operations.
- [Oracle Stack](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Stack.html): recommends Deque implementations instead of the legacy Stack class.

For other interview patterns, study [Two Pointers for Pair Sum](/en/tutorials/two-pointers-pair-sum-java-coding-interviews/) and [Prefix Sums and Hash Maps](/en/tutorials/prefix-sum-hashmap-java-count-subarrays/). Each solves a different family of problems, and recognizing the right invariant matters more than memorizing the container.

**Takeaway:** A monotonic stack converts repeated rightward searches into one forward pass. Store unresolved indices, define comparison strictness precisely, and verify with an independent oracle.
