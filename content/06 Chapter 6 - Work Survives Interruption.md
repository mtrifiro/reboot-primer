---
title: "Work Survives Interruption"
aliases:
  - "07 Chapter 7 - Work Survives Interruption"
created: 2026-08-25
revised: 2026-08-26
revision_of: "[[Chapter 6 - Work Survives Interruption 2]]"
change_source: "[[Companion - Cart Model Chapter Changes]]"
technical_corrections:
  - H1
  - H4
kind: book-chapter
status: draft
chapter: 6
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
build_findings: "[[Punch List - Ticketing App Build Findings]]"
implementation_source: https://github.com/mtrifiro/reboot-ticketing
previous_chapter: "[[05 Chapter 5 - Races and Deadlocks|Races and Deadlocks]]"
supersedes: "[[Chapter 6 - Work Survives Interruption 2]]"
next_chapter: "[[07 Chapter 7 - What the Framework Leaves to You|What the Framework Leaves to You]]"
source_folder: "[[_Sources]]"
primary_sources:
  - "[[007 - Workflows 1]]"
  - "[[52. 🟢 The Resumability Angle 1]]"
  - "[[🟢 How Reboot Works — A Primer (with images, rev 2) 1]]"
official_sources:
  - https://docs.reboot.dev/learn_more/implement/workflows/
  - https://docs.reboot.dev/learn_more/tasks/
  - https://docs.reboot.dev/learn_more/idempotency/
  - https://docs.reboot.dev/learn_more/side_effects/
  - https://docs.reboot.dev/learn_more/agents/
audience: Developers, technical founders, and investors with basic backend familiarity
artifact: book-chapter
topic:
  - product-technical
  - correctness-runtime
  - workflows
  - idempotency
canon: derived
maturity: draft
strategic: p1
reuse: high
---
![[high-level-description-a-warm-minimal-is_624IRaG3WyCjQd-mvzFNtw_1_IiMYOQTpag50nooC3Sgg.jpg]]

A Reboot workflow is an asynchronous method that the framework retries until it completes or aborts with a declared error. The workflow can call readers, writers, transactions, and other workflows without holding one state-instance lock for the full operation. Reboot's runtime records completed calls within defined idempotency and memoization scopes, so a retry can reuse their results instead of treating every completed call as new work.

The contract suits work at two levels in the ticketing app. A cart expiry is one scheduled, guarded call. A refund is a longer process that waits for a manager and calls a payment provider. Both must remain correct when a task starts late or runs again.

## The smallest durable workflow

Adding a seat to a cart creates a hold that lasts two minutes. The `Cart.add_seat` transaction changes the seat, event summary, and cart, then schedules `Cart.expire_seat` with `when=timedelta(seconds=120)`. Reboot creates that task only if the transaction commits.

The workflow has one operation:

```python
class CartServicer(Cart.Servicer):
    @classmethod
    async def expire_seat(
        cls,
        context: WorkflowContext,
        request: Cart.ExpireSeatRequest,
    ) -> None:
        await Cart.ref(context.state_id).per_workflow(
            "Release expired hold",
        ).remove_seat(context, seat_id=request.seat_id)
```

`remove_seat` is a transaction. It checks whether the cart still contains the item, asks `Seat.release_hold` to clear only the same holder's unsold seat, updates the event summary under the same holder guard, and removes the item from the cart. The workflow call is idempotent per workflow, and the state guards also make a retry harmless after the transition has already happened.

Scheduling supplies durable timing rather than exact timing. The task becomes runnable after the requested delay and starts when resources are available. Correctness cannot depend on the task firing at an exact instant, so the transaction decides what remains legal when it runs. Checkout may already have confirmed the sale and cleared the cart; in that case expiry returns without changing anything.

This workflow contains no external side effect and no reactive wait. It is the smallest useful example of work surviving interruption: persist the task with the hold, run one guarded transaction later, and accept that later may mean after another valid transition.

## A workflow preserves partial progress

A transaction gives several state changes one atomic outcome. Every included change commits or the transaction rolls them back. That contract is useful when the changes are bounded and belong together.

A refund can remain open while a manager decides whether to approve it. Holding a transaction open during that wait would keep involved state unavailable for conflicting mutations and would try to extend one atomic operation across a human decision and an outside payment provider. The job needs another execution model.

A workflow makes its state changes through explicit writers and transactions. Those changes can become visible before the workflow finishes. If the workflow records `refund_pending` and then waits for approval, readers may observe the pending status. A later rejection or payment error does not automatically roll back that earlier state change.

The visible intermediate state is part of the design. The application can show that a refund is awaiting approval, approved, sent to the provider, or completed. Each status tells the next workflow run and the user what has already happened.

The workflow is therefore a sequence of durable operations rather than one all-or-nothing change. The framework reruns the method body after an unexpected error. Its idempotency rules determine which completed operations a retry reuses and which operations execute again.

## Re-execution is the recovery model

Consider a refund workflow in simplified form:

```python
from reboot.aio.contexts import WorkflowContext
from reboot.aio.workflows import until


class OrderServicer(Order.Servicer):
    @classmethod
    async def refund(
        cls,
        context: WorkflowContext,
    ) -> None:
        order_id = context.state_id

        await Order.ref(order_id).mark_refund_pending(context)

        async def approved_amount() -> bool | float:
            details = await Order.ref(order_id).details(context)
            if not details.refund_approved:
                return False
            return details.refund_amount

        amount = await until(
            "Refund approved",
            context,
            approved_amount,
        )

        await send_refund_to_provider(
            context,
            order_id=order_id,
            amount=amount,
        )

        await Order.ref(order_id).mark_refunded(context)
```

If execution stops after `mark_refund_pending`, the framework runs the workflow method again. The call to the writer is idempotent once per workflow by default. A completed call is recognized within that scope, so the retry does not create a second pending transition as a new operation.

The workflow runs on the `Order` actor, so `context.state_id` supplies the order ID. The workflow declaration can use `request=None`; callers do not need to pass the actor's identity back to it in a request.

The method body can run several times. The scoped calls inside it carry the replay behavior. That distinction is important because arbitrary Python or TypeScript statements do not gain a physical run-once guarantee merely because they appear in a workflow.

Re-execution also means code must remain deterministic around memoized results. A workflow cannot rely on a fresh random value or current timestamp appearing identically after every restart unless it records that value through the workflow APIs. The runtime can replay what it has stored; it cannot make an unrecorded outside observation repeat itself.

## Calls have explicit idempotency scopes

Calls from a workflow to Reboot writers, transactions, and workflows use implicit idempotency. By default, they behave as `per_workflow`, which gives one logical call for that workflow. Reader calls use implicit memoization, so a retry receives the recorded reader result associated with the same scope.

The default is useful for straight-line workflow code. The refund should mark one order pending once and record it refunded once, even if an unexpected error causes the method body to restart.

Other structures need other scopes:

- A call inside a control loop defaults to once per loop iteration.
- An `until` block re-evaluates its condition while it returns the literal `False`, then memoizes the first other result.
- `.always()` requests a call on every execution, including retries.
- An explicit idempotency alias distinguishes separate logical calls that would otherwise look the same.

These rules define what "already completed" means. A call completed in iteration four should remain completed when iteration four retries, while iteration five may need its own call. A notification intentionally sent on every attempt should use a different rule from a state transition that belongs once to the whole workflow.

The source code alone does not supply the scope. The workflow context, the surrounding control structure, and any explicit modifier determine it.

## Waiting with `until`

The refund cannot proceed until a manager approves it. An `until` block expresses that condition. Reboot re-evaluates the block reactively as relevant state changes. The callable has the form `Callable[[], Awaitable[bool | T]]`, and only a literal `False` tells the workflow to keep waiting. Every other result resolves the block, including `True`, `0.0`, and `None`. The runtime then memoizes the result so later workflow retries reuse the same approval.

The condition should read durable state. A manager approval can live on the order or on a separate approval instance. The workflow's `until` block returns `False` while approval is absent and returns the approved amount after the decision appears.

> [!warning]
> Never use a zero of the value type as the not-yet sentinel. Return the literal `False` while the workflow should wait.

The ticketing app initially returned `0.0` while approval was absent. The code looked correct under a broader reading of "successful value," but `until` treated `0.0` as the completed result. Every refund bypassed manager approval and sent a refund for $0.00. The implementation was almost right, and the difference between `False` and `0.0` was the whole bug.

The current documentation includes an operational caveat: Reboot does not yet suspend a task while it waits inside `until`. The framework can represent the wait and react to state changes, but the book should not describe the task as consuming no resources while parked for days or weeks. Teams with long waits should ask how the current implementation behaves at their expected volume.

The memoized result still has an important role. Once the approval succeeds, a retry does not reinterpret a later state change as a new decision for the same workflow. The stored result gives the continuing job a stable input.

## The framework boundary changes the guarantee

Reboot controls calls to its own state and methods. A payment provider, email service, or shipping API has its own execution and storage rules. The runtime cannot atomically commit Reboot state and an arbitrary outside service as one transaction.

Suppose the refund request reaches the payment provider, the provider returns success, and the network connection drops before the workflow receives the response. The workflow knows that the call did not finish locally. It does not know whether the provider moved the money.

Retrying without cooperation can issue a second refund. Refusing to retry can leave a successful refund unrecorded or a failed refund unfinished. A generic promise of exactly-once execution would hide the uncertainty at the point where the application most needs to address it.

Reboot provides helpers for choosing the retry behavior of outside work:

- `at_least_once` allows the block to run again after an incomplete attempt. It works best when the external service accepts an idempotency key or otherwise makes retries safe.
- `at_most_once` prevents the block from executing again after an exception. That choice can leave the outside result unknown or partially applied.

Neither helper makes an uncooperative external system transactional. The choice states which risk the application accepts when communication stops between request and response.

## Prefer an external idempotency key

A payment provider that accepts an idempotency key gives repeated requests one logical identity. The workflow can generate a deterministic key, send it with every refund attempt, and let the provider return the result of the original operation when the same key arrives again.

The refund helper can use that contract:

```python
from reboot.aio.contexts import WorkflowContext
from reboot.aio.workflows import at_least_once


async def send_refund_to_provider(
    context: WorkflowContext,
    order_id: str,
    amount_cents: int,
) -> ProviderRefund:
    key = context.make_idempotency_key(
        alias=f"Refund order {order_id}",
    )

    return await at_least_once(
        "Send refund to payment provider",
        context,
        lambda: provider.refund(
            order_id=order_id,
            amount_cents=amount_cents,
            idempotency_key=str(key),
        ),
    )
```

If the first response disappears, the workflow retries with the same key. The provider can recognize the request and return the recorded refund rather than issuing another one. Reboot records the completed block result for later workflow replays.

The guarantee now depends on both systems. Reboot supplies deterministic workflow identity and recorded progress. The provider must honor the idempotency key for the operation. The application must reuse the key and keep the amount and order identity consistent across attempts.

Development effect validation helps expose outside calls that lack this property. Reboot executes methods again in development to reveal side effects that behave incorrectly when repeated. Passing that check raises confidence in the chosen retry contract, but the external provider's documented behavior remains part of the production guarantee.

## Agent runs are workflow work

An agent can take several model and tool steps before it completes a task. A process restart should not force a completed model call to run again or repeat a tool effect that already finished.

Reboot's agent integration runs inside workflows and memoizes model and tool calls. On replay, a completed model call returns its stored response, and a completed tool call reuses its stored result. Configuration changes are reported because a stored response may no longer match the agent's current model, prompt, or tools.

Tool bodies still need the same external-side-effect discipline as any other workflow code. Reboot can memoize the tool's returned value after completion. If execution stops while an unprotected external write is in progress, the tool may run again. The external operation needs an idempotency key or another explicit at-least-once or at-most-once choice.

The framework makes agent execution replay-aware. It does not turn every tool provider into part of Reboot's runtime.

## Design the recovery path with the happy path

A durable workflow needs explicit answers for each operation it performs, including scheduled work that contains only Reboot state changes:

- Which Reboot state changes should occur once per workflow or once per loop iteration?
- Which reader results should remain stable on replay, and which conditions need fresh evaluation?
- Which outside calls accept an idempotency key?
- What should happen when an outside result remains unknown?
- Which intermediate states should users and operators be able to observe?

The expiry workflow can release a lapsed hold through one guarded transaction. The refund workflow can express its progress in durable state, wait for approval through `until`, call the payment provider under a documented retry contract, and record the result. When execution restarts, the runtime replays completed scoped operations and continues attempting unfinished work according to those rules.

The workflow survives interruption because recovery is part of the method's execution contract. The builder still defines the states, scopes, and outside guarantees that make recovery correct for the business process. The current app stops before payment at checkout; a payment-enabled version would also need to decide when to charge under `at_least_once` and whether cart holds extend while payment remains in progress.
