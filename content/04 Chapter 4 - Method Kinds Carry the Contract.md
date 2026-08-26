---
title: "Method Kinds Carry the Contract"
aliases:
  - "05 Chapter 5 - Method Kinds Carry the Contract"
created: 2026-08-25
revised: 2026-08-26
revision_of: "[[Chapter 4 - Method Kinds Carry the Contract 2]]"
change_source: "[[Companion - Cart Model Chapter Changes]]"
technical_corrections:
  - H4
kind: book-chapter
status: draft
chapter: 4
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
build_findings: "[[Punch List - Ticketing App Build Findings]]"
implementation_source: https://github.com/mtrifiro/reboot-ticketing
previous_chapter: "[[03 Chapter 3 - Boundaries Decide Who Waits|Boundaries Decide Who Waits]]"
supersedes: "[[Chapter 4 - Method Kinds Carry the Contract 2]]"
next_chapter: "[[05 Chapter 5 - Races and Deadlocks|Races and Deadlocks]]"
source_folder: "[[_Sources]]"
primary_sources:
  - "[[001 - State Types and Methods - v5 1]]"
  - "[[001 - State Types - v7 1]]"
official_sources:
  - https://docs.reboot.dev/learn_more/define/methods/
  - https://docs.reboot.dev/learn_more/implement/readers/
  - https://docs.reboot.dev/learn_more/implement/writers/
  - https://docs.reboot.dev/learn_more/implement/transactions/
  - https://docs.reboot.dev/learn_more/implement/workflows/
  - https://docs.reboot.dev/learn_more/tasks/
audience: Developers, technical founders, and investors with basic backend familiarity
artifact: book-chapter
topic:
  - product-technical
  - correctness-runtime
  - method-kinds
canon: derived
maturity: draft
strategic: p1
reuse: high
---
![[high-level-description-a-warm-minimal-is_8UOgoKiDUPiggBIl_r77mg_41dY4cJ9Sy-bur_X4QAE0Q.jpg]]

Every Reboot method declares a kind. The kind tells the framework whether the method may change state, whether it receives exclusive access, whether several state instances may change together, and whether the work may continue asynchronously. Reboot passes a context specific to that kind, so the method's permissions are part of the interface the implementation receives.

The framework defines five kinds: `reader`, `writer`, `transaction`, `workflow`, and `ui`. The first four describe backend execution. A `ui` method declares a React component for an AI Chat App and has no backend servicer implementation. Each kind answers a different question about what the method is allowed to do.

## Readers observe state

A `reader` receives a read-only snapshot of one state instance. Multiple readers may run concurrently on the same instance because they do not mutate it. A reader may call other readers and cannot call methods that write state.

The ticketing app can declare a reader that returns the current details for one seat:

```python
details=Reader(
    request=None,
    response=SeatDetails,
    mcp=None,
)
```

Its implementation receives a `ReaderContext`:

```python
from reboot.aio.contexts import ReaderContext


async def details(
    self,
    context: ReaderContext,
) -> Seat.DetailsResponse:
    return Seat.DetailsResponse(
        number=self.state.number,
        price_cents=self.state.price_cents,
        available=(
            self.state.buyer_id is None and self.state.held_by is None
        ),
    )
```

The context can be used to call another reader. It cannot be used to call `hold`, since `hold` is a writer. The method declaration and context keep a read-only operation from gaining a transitive write through another method.

The documentation calls the reader's state a snapshot. The public contract does not define the snapshot's freshness or a consistency level for a reader that overlaps a writer, so the book should not add one. The useful guarantee here is direct: the method cannot mutate state, and several readers can observe the same instance concurrently.

## Writers change one state instance

A `writer` receives exclusive, atomic access to one state instance. Writers on that instance execute serially. A successful writer's state modifications persist before the caller receives the response; a failed writer's modifications do not persist.

The `Seat.hold` method is a writer because it checks and changes one seat:

```python
hold=Writer(
    request=HoldSeatRequest,
    response=None,
    errors=[SeatUnavailableError],
    mcp=None,
)
```

The implementation receives a `WriterContext`. That context may call readers and cannot call another writer. The method can inspect other state through reader calls, but it cannot extend its exclusive update across a second state instance.

This restriction gives the word `writer` a precise scope. The method may change the state instance on which it is running. If `hold` runs on `Seat.ref("event-204:A-14")`, its atomic boundary covers that seat. The method kind does not make every operation called from `hold` part of the same update because `WriterContext` never supplies the ability to call another writer.

The seat also declares `release_hold` and `confirm_purchase` as writers. Each method guards one transition on the same instance: release only the named holder's unsold seat, and confirm only a seat still held by the buyer. While one of those writers runs, another writer cannot change A-14. [[05 Chapter 5 - Races and Deadlocks|Races and Deadlocks]] applies that contract to buyer races and expiry racing checkout.

## Transactions change several instances together

A `transaction` combines reads and writes into one distributed ACID transaction. It may call readers, writers, and other transactions. State instances involved in the transaction cannot be mutated by other RPCs until the transaction completes. If the transaction fails, its included changes roll back.

The ticketing app uses transactions for both add-to-cart and checkout. `Cart.add_seat` changes a `Seat`, the cart's own items, and the denormalized seat map on `Event`. `Cart.checkout` confirms every held `Seat`, creates an `Order`, records the order on `User`, updates `Event`, and empties the cart. One writer cannot contain either multi-instance operation.

A transaction receives a `TransactionContext`, which carries the permission to call the writers on those instances:

```python
from reboot.aio.contexts import TransactionContext


async def add_seat(
    self,
    context: TransactionContext,
    request: Cart.AddSeatRequest,
) -> None:
    holder_id = self.ref().state_id
    await Seat.ref(request.seat_id).hold(
        context,
        holder_id=holder_id,
    )
    await Event.ref(request.event_id).record_hold(
        context,
        seat_id=request.seat_id,
        holder_id=holder_id,
    )
    self.state.items.append(CartItem(seat_id=request.seat_id))
```

The example shows the permission boundary rather than the full cart method. Calls made with the transaction context participate in the transaction, so the seat, cart, and event summary commit together or roll back together.

The `Event` summary is derived state built for an event-wide read. Its usefulness depends on staying consistent with the `Seat` that owns the transition rule. Add-to-cart calls `Seat.hold` and `Event.record_hold` in one transaction. Checkout calls `Seat.confirm_purchase`, records the order, calls `Event.record_sale`, and clears the cart in another. The source state and read model receive the same outcome.

The public documentation establishes distributed ACID behavior and rollback. It does not publish the commit protocol, lock acquisition order, or policy for overlapping transactions. The chapter can explain what the contract promises without inventing how the runtime implements it.

## Workflows coordinate long work

A `workflow` combines operations asynchronously without holding a state-instance lock for the full method. Workflows are tasks, which run independently of an ordinary request and response. If unexpected errors occur, the framework retries the workflow until it completes or aborts with a declared error.

The ticketing app can use a workflow for a refund that waits for approval, calls a payment provider, records the outcome, and sends a receipt. Earlier state changes may be visible before the workflow completes because the workflow is not one atomic transaction.

That execution model gives a workflow a different job from a transaction. The transaction protects a bounded set of state changes that must commit together. The workflow coordinates work that takes time, crosses the framework boundary, or makes partial progress that should survive a retry.

A `WorkflowContext` carries the workflow's idempotency and memoization scopes. Calls to Reboot writers, transactions, and workflows are idempotent within the documented scope by default, while reader calls are memoized. The exact scope can change inside a control loop or an `until` block, and code can explicitly request different behavior. [[06 Chapter 6 - Work Survives Interruption|Work Survives Interruption]] covers those rules beside the external side effects that make them necessary.

## UI methods declare chat interfaces

A `ui` method declares a React component that an AI Chat App can open inside a chat client. The component in `App.tsx` is the implementation, and the method has no backend servicer code.

The ticketing app might expose a seat picker as a UI method when it runs inside ChatGPT, Claude, VS Code, or another compatible host. The component calls readers and writers through generated client bindings, but the UI method itself does not receive backend state or a backend context.

This fifth kind sits outside the backend call hierarchy. A standalone web app still uses React and generated bindings, but it does not need a UI method merely to render a page. The distinction matters because `ui` describes how an AI Chat App opens an interface, while the other four kinds describe how backend work executes.

## Context types enforce the call hierarchy

The context object passed to each backend method makes the declared kind binding. The implementation receives only the call permissions that belong to that kind.

| Method kind | Direct state access | Calls it may make |
| --- | --- | --- |
| `reader` | Read-only snapshot of one instance | Readers |
| `writer` | Exclusive, atomic access to one instance | Readers |
| `transaction` | Exclusive, atomic access plus a distributed transaction | Readers, writers, and transactions |
| `workflow` | No state argument; it fetches snapshots and makes explicit calls | Readers, writers, transactions, and workflows under workflow execution rules |
| `ui` | No backend state or context | Uses generated client bindings from React |

The hierarchy protects transitive behavior. A reader that calls another reader still performs no state mutation. A writer that calls a reader keeps its atomic update limited to its own instance. A transaction receives the wider permission needed to coordinate several instances. A workflow receives the execution machinery for asynchronous, retried work.

Method kinds also make code review more concrete. A reviewer can inspect the API declaration before reading the implementation and identify every method that may mutate state. The context type inside the implementation confirms which calls that method can make. The declaration and generated interface stay connected as the code changes.

## Scheduling work after a commit

A cart hold must lapse even if the process that created it restarts. `Cart.add_seat` schedules the cart's expiry workflow from inside the transaction:

```python
from datetime import timedelta


await self.ref().schedule(
    when=timedelta(seconds=120),
).expire_seat(
    context,
    seat_id=request.seat_id,
)
```

Reboot creates the scheduled task only after `add_seat` completes successfully. If the transaction aborts, the seat hold, event summary, cart item, and scheduled expiry all disappear together. If it commits, the runtime persists the task and starts it after the requested delay when resources are available. The caller cannot wait for the task or use its result from inside the transaction.

The scheduled workflow later calls the guarded `Cart.remove_seat` transaction. That transaction releases the seat only if the cart still contains it and the same user still holds it. Checkout clears the cart in the transaction that confirms the sale, so an expiry that runs afterward finds nothing to remove.

The method kinds compose around the timed rule. `add_seat` is a transaction, `expire_seat` is a workflow, and `remove_seat` is another guarded transaction. The schedule joins task creation to the hold's commit without keeping the original transaction open for two minutes.

## Choose the promise before the implementation

The method name says what the application intends to do. The method kind says what execution guarantee the operation needs. Choosing the kind requires answering a small set of concrete questions:

- Does the method only observe one state instance?
- Does it atomically change one instance?
- Must several instances commit together?
- Will the work run asynchronously, wait, or cross the framework boundary?
- Does an AI Chat App need to open a React interface?

Those answers lead to a reader, writer, transaction, workflow, or UI method. The framework then supplies a context that matches the declared promise, and its runtime enforces the corresponding state and execution rules. The agent implementing the method writes inside that contract rather than reconstructing it from convention. For a timed transition, the review must cover both the method kind that schedules the work and the guard that makes a late task safe.
