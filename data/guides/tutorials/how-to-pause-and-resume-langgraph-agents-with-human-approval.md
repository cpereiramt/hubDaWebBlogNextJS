---
title: 'How to Pause and Resume LangGraph Agents with Human Approval'
date: '2026-12-06'
lang: 'en'
category: 'tutorials'
tags: ['python', 'langgraph', 'ai-agents', 'human-in-the-loop', 'workflow']
summary: 'Build a LangGraph approval checkpoint that pauses before a sensitive action, resumes on the same thread, handles rejection, and prevents accidental duplicate execution.'
draft: false
---

An AI agent can draft an email, propose a database change, or prepare a payment request much faster than a person can review it. That speed creates a problem when the next step has consequences outside the agent: **how do you stop at the decision boundary, let someone approve or reject the proposed action, and resume the same workflow without starting over?**

LangGraph provides dynamic interrupts for exactly this control flow. A node calls `interrupt()`, LangGraph checkpoints the graph state, and the caller receives an approval request. Later, the caller invokes the graph with `Command(resume=...)` and the **same thread ID**. The interrupted node restarts and receives the human decision as the return value of `interrupt()`.

This tutorial builds a small, deterministic Python workflow with no LLM API key and no external side effects. The agent prepares a fictional outgoing notification, waits for a reviewer, and records whether that notification would be released. The example intentionally does **not** send a real message: you can check the decision logic before connecting a delivery service.

## Prerequisites and scope

You need Python and `pip` (or `uv`), a terminal, and an isolated virtual environment. This walkthrough targets the current **LangGraph Python Graph API** documented for the 1.x line. It does not rely on newer optional typed interrupt response schemas, which have their own minimum-version requirement. Because package releases change, check the version you actually install rather than assuming that a particular patch release is current.

Create an empty directory and install LangGraph:

```bash
python -m venv .venv
# macOS/Linux:
source .venv/bin/activate
python -m pip install -U langgraph
python -m pip show langgraph
```

In Windows PowerShell, activate the environment with `.\.venv\Scripts\Activate.ps1` if your execution policy permits it, or run `.\.venv\Scripts\python.exe` directly for installation and script execution. The code below uses only standard-library modules and LangGraph. It does not require LangChain, a model provider, LangSmith tracing, a database, or paid services.

For this first exercise, an in-memory checkpointer makes the flow easy to inspect. **Do not treat it as durable storage**: a process restart destroys in-memory checkpoints. Production guidance comes later.

## 1. Put preparation, approval, and execution in separate nodes

An unsafe design lets an agent both decide *what* to do and immediately do it. Instead, separate the workflow into three responsibilities:

1. `prepare` constructs a proposed notification from trusted application input.
2. `review` interrupts execution, exposes a minimal approval payload, and validates the returned decision.
3. `release` records the authorized outcome only after approval; rejection ends without entering this node.

The separation is important for retries. When LangGraph resumes an interrupted node, **it starts that node again from the beginning**. If you had sent the email, charged a card, or written a database record before `interrupt()`, that side effect could run twice. Keep irreversible operations in a downstream node and make those operations idempotent too.

Create a file named `approval_demo.py` with the following complete example:

```python
from typing import Literal, TypedDict
from uuid import uuid4

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt


class ApprovalState(TypedDict, total=False):
    recipient: str
    message: str
    proposed_action: dict
    approved: bool
    decision_note: str
    release_status: str


def prepare(state: ApprovalState) -> dict:
    # This node performs no external action.
    return {
        "proposed_action": {
            "kind": "send_notification",
            "recipient": state["recipient"],
            "message": state["message"],
        }
    }


def review(state: ApprovalState) -> dict:
    # Do not write to external systems before this interrupt.
    decision = interrupt({
        "question": "Approve this outgoing notification?",
        "proposed_action": state["proposed_action"],
        "allowed_decisions": ["approve", "reject"],
    })

    if not isinstance(decision, dict):
        raise ValueError("Resume input must be a decision object")
    choice = decision.get("decision")
    if choice not in ("approve", "reject"):
        raise ValueError("Decision must be 'approve' or 'reject'")

    return {
        "approved": choice == "approve",
        "decision_note": str(decision.get("note", "")),
    }


def route_after_review(state: ApprovalState) -> Literal["release", "__end__"]:
    return "release" if state["approved"] else END


def release(state: ApprovalState) -> dict:
    # Demonstration only. No message is actually sent.
    return {"release_status": "approved_for_delivery"}


builder = StateGraph(ApprovalState)
builder.add_node("prepare", prepare)
builder.add_node("review", review)
builder.add_node("release", release)
builder.add_edge(START, "prepare")
builder.add_edge("prepare", "review")
builder.add_conditional_edges("review", route_after_review)
builder.add_edge("release", END)

# Local demonstration: state exists only while this Python process lives.
graph = builder.compile(checkpointer=InMemorySaver())


def run_example(decision: str) -> None:
    config = {"configurable": {"thread_id": str(uuid4())}}
    initial = graph.invoke(
        {"recipient": "reviewer@example.com", "message": "Deployment completed."},
        config=config,
    )
    assert "__interrupt__" in initial, "Expected a human approval interrupt"
    print("PAUSED:", initial["__interrupt__"][0].value)

    snapshot = graph.get_state(config)
    print("NEXT:", snapshot.next)

    finished = graph.invoke(
        Command(resume={"decision": decision, "note": "Reviewed in demo"}),
        config=config,
    )
    print("DECISION:", finished["approved"])
    print("RELEASE STATUS:", finished.get("release_status", "not released"))


if __name__ == "__main__":
    run_example("approve")
    run_example("reject")
```

The example deliberately uses `TypedDict` for graph state and ordinary dictionaries as node updates. The `route_after_review` function returns the name of the next node for approval and `END` for rejection. Nothing requires the reviewer to be present in the same terminal in a real application; the two invocations are adjacent here only to demonstrate the round trip.

The `str(uuid4())` value is a convenient **demo thread identifier**, not an authorization credential. In an application, persist the thread ID alongside your approval request and associate it with the authenticated owner and reviewer permissions.

## 2. Run the pause and inspect the pending request

With the virtual environment active, execute:

```bash
python approval_demo.py
```

The first invocation should stop at `review` and expose an entry under `__interrupt__`. That entry contains a structured payload similar to the following; formatting and metadata may vary by installed LangGraph version:

```text
PAUSED: {'question': 'Approve this outgoing notification?',
         'proposed_action': {'kind': 'send_notification', ...},
         'allowed_decisions': ['approve', 'reject']}
NEXT: ('review',)
```

For the approved case, `release_status` should become `approved_for_delivery`; for the rejected case, the script should report `not released`. These are **expected outputs derived from the code**, not transcripts from a claimed local test. The demo prints both outcomes using two distinct thread IDs.

The checkpointer records the pending graph execution. `graph.get_state(config)` is a useful diagnostic method: its `next` field shows where execution is waiting. Here, it should include `review` while the interrupt remains unresolved. Inspecting the checkpoint is safer than assuming that a network timeout means the workflow did not advance.

An interrupt is not a Python prompt that blocks a worker thread until a user types a response. The `invoke()` call **returns control to the application**, which can render an approval form or store a pending-review item. The application can later make a second call with `Command(resume=...)`.

## 3. Resume the correct thread with the human decision

The critical line is:

```python
finished = graph.invoke(
    Command(resume={"decision": "approve", "note": "Verified by operator"}),
    config=config,
)
```

You must reuse the same `config` containing the original `thread_id`. A different ID points to a different thread and does not resume the pending checkpoint. Keep the original graph/checkpointer available; the in-memory saver in this example cannot rehydrate an interrupted workflow after the process exits.

Inside `review`, the resume dictionary becomes the return value of `interrupt()`. The function then checks that it is a dictionary and that its `decision` is one of the two recognized strings. This prevents a misspelled or unexpected decision from being treated as approval. A production API should also validate payload shape, size, reviewer identity, review status, and authorization **before** passing the value to LangGraph.

Rejection is a normal completion path, not an exception. The state records `approved=False`, the routing function returns `END`, and `release` does not run. You can extend that path to notify the requesting user or capture a rejection reason in your own application, but those notifications should be designed as separate, authorized side effects.

For an edit-and-approve use case, let the reviewer propose a replacement message. Validate the edit at the application boundary; then return it from the review node as a state update before routing to the delivery node. Do not blindly accept a modified recipient, amount, or destination just because the resume payload contains one.

## 4. Verify the pause boundary, rejection, and restart behavior

Use this short checklist while adapting the example:

- **Before approval:** `graph.get_state(config).next` includes `review`, and the state has no `release_status`.
- **After approval:** the graph reaches `END`, `approved` is true, and the mock release status exists.
- **After rejection:** the graph reaches `END`, `approved` is false, and the mock release status is absent.
- **Different thread:** a fresh thread ID does not authorize or resume the original pending work.
- **Process restart:** the in-memory example loses checkpoints. This is expected, not a durability guarantee.

For an additional assertion-driven check, adapt the demonstration into a test that inspects the state before and after approval:

```python
config = {"configurable": {"thread_id": str(uuid4())}}
paused = graph.invoke({"recipient": "a@example.com", "message": "Hi"}, config)
assert "__interrupt__" in paused
assert "release_status" not in graph.get_state(config).values
finished = graph.invoke(Command(resume={"decision": "reject"}), config)
assert finished["approved"] is False
assert "release_status" not in finished
assert not graph.get_state(config).next
```

This is an optional snippet to run in a Python session **after** importing or executing the definitions from `approval_demo.py`. It is not a report of tests performed by the author. If you move the code into pytest, import `graph` from the module and ensure that each test uses a unique thread ID.

## 5. Move from an in-memory demo to a durable approval service

A real reviewer may approve several hours later, perhaps after an application deployment or worker restart. To support that, select a **durable checkpointer**, such as a database-backed saver. LangGraph's [persistence documentation](https://docs.langchain.com/oss/python/langgraph/persistence) distinguishes checkpointing of a thread from a store for cross-thread application data. For production, consult the [checkpointer documentation](https://docs.langchain.com/oss/python/langgraph/persistence) and the dedicated saver package documentation before selecting a backend.

A production design needs two records with different purposes:

1. A LangGraph checkpoint identified by the thread ID, preserving workflow state and pending interrupts.
2. An application-level approval record containing the request ID, tenant, permitted reviewers, proposed action digest, state (`pending`, `approved`, `rejected`, or `expired`), timestamps, and an audit trail.

The second record supports access control and concurrency. The checkpoint alone is **not** proof that a given user was authorized to approve the action. The service that receives an approval must authenticate the reviewer, verify the request's tenant and permission scope, and atomically claim a still-pending decision before resuming the graph. Do not rely solely on hiding the thread ID.

Use a unique, stable action ID (often the approval request ID) as the idempotency key for an external operation. If the release node calls a delivery API and the worker crashes after that API accepts the request but before the checkpoint is committed, a retry may call the external API again. Where supported, supply the key to the downstream service. Otherwise use an outbox and a delivery worker that deduplicates by action ID. Human approval controls authorization; **it does not provide exactly-once external delivery**.

For sensitive actions, show the reviewer the exact action to be performed, not only a natural-language summary. Store the immutable proposed parameters or their cryptographic digest, and reject approvals for requests that changed after presentation. Apply expiration or cancellation in the application layer; a paused LangGraph thread does not automatically enforce your organization's approval deadline.

## Troubleshooting common interrupt mistakes

| Symptom | Likely cause and corrective action |
| --- | --- |
| No approval payload is returned | Confirm `review` is on the active path, the graph was compiled with a checkpointer, and the node actually calls `interrupt()`. For the default `invoke()` output, inspect `__interrupt__`. |
| Resume does not continue the pending work | Check that you passed `Command(resume=...)` and the **same** `thread_id`; verify that the saved checkpoint still exists. |
| A pre-approval operation runs twice | The interrupted node restarts from the top on resume. Move side effects after the interrupt or into downstream nodes and enforce idempotency. |
| Invalid approval input crashes the node | Validate at the API boundary and inside the node. Do not convert arbitrary truthy values into `approved=True`. |
| Approval works locally but fails after restart | `InMemorySaver` keeps state only in RAM. Replace it with a persistent saver, complete its setup/migrations, and verify restore behavior. |
| Two reviewers submit decisions simultaneously | Add an atomic compare-and-set transition on your approval record and reject any second decision; serialize or coordinate resumes for a thread. |
| The reviewer is shown stale details | Bind the approval request to an immutable action version or digest and require a new approval if proposed parameters change. |

One further trap: **do not catch the internal interrupt as an ordinary application error**. LangGraph uses special control flow to suspend execution. Broad `try/except` blocks around `interrupt()` can interfere with this behavior; follow the official interrupt rules for the version in use. Likewise, do not change the number or order of interrupt calls within a node for an already-paused workflow without planning a migration of its checkpoints.

## Alternatives, cancellation, and rollback

For one-off user confirmation with no need to resume a complex graph, a normal application workflow may be simpler: persist an approval request, then dispatch a job after approval. Use LangGraph interrupts when the paused decision is part of a larger graph whose state and routing you want to preserve.

LangGraph also offers static breakpoints for debugging and graph execution control, but a dynamic `interrupt()` is the appropriate mechanism when a specific node needs structured human input. A review-and-edit flow may require two decisions or a loop; start with a single review node until the data model and authorization rules are clear.

To roll back **this local demo**, stop the Python process, deactivate the virtual environment, and remove the demo directory if it contains no data you need. No external notification was sent. For a production rollout, first stop new submissions, preserve pending checkpoint and audit data, and disable or drain delivery workers using your normal release procedure. Never delete a durable checkpoint solely because a browser closed or an approval request timed out. Explicitly mark the request cancelled and prevent the delivery node from acting on it before applying retention policies.

An approval issued *after* a real external action cannot undo that action automatically. Design compensating actions separately—for example, cancelling a queued message if still possible—and make clear to reviewers when an operation is irreversible.

## Security checklist before connecting a real tool

Treat an LLM-generated proposal as untrusted input. Restrict tool names and parameters to allowlisted operations, validate recipients and destinations, and require the correct role or second approver for high-impact actions. Keep API keys and session tokens out of interrupt payloads, logs, and rendered approval screens. Protect checkpoint storage and audit records by tenant; encrypt them and set retention according to your requirements.

Most importantly, re-check authorization at execution time, not just when creating the request. A reviewer may lose access or a proposed action may become invalid while the thread is paused. Your downstream node should verify that the final authorization record still matches the exact action being executed.

For related infrastructure hygiene, see our [Spring Boot configuration validation tutorial](/en/tutorials/validate-configuration-properties-spring-boot/) and [Spring Boot Kubernetes health probes guide](/en/tutorials/configure-spring-boot-liveness-readiness-probes-kubernetes/). They cover different parts of safe deployment; neither replaces approval authorization or durable workflow checkpoints.

## Official references

- [LangGraph interrupts: pause, resume, response payloads and restart rules](https://docs.langchain.com/oss/python/langgraph/interrupts)
- [LangGraph persistence: checkpoints, thread IDs and durable alternatives](https://docs.langchain.com/oss/python/langgraph/persistence)
- [LangGraph quickstart: Python installation and the Graph API](https://docs.langchain.com/oss/python/langgraph/quickstart)

The API behavior and examples above were reviewed against these official pages on December 6, 2026. They have **not** been executed in a local Python/LangGraph environment as part of this editorial review. Test the pinned dependency versions and persistence backend in your own CI before using this pattern with real external actions.
