---
title: "Races and Deadlocks"
aliases:
  - "06 Chapter 6 - Races and Deadlocks"
created: 2026-08-25
revised: 2026-08-26
revision_of: "[[Chapter 5 - Races and Deadlocks 2]]"
change_source: "[[Companion - Cart Model Chapter Changes]]"
technical_corrections:
  - H3
  - H4
kind: book-chapter
status: draft
chapter: 5
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
build_findings: "[[Punch List - Ticketing App Build Findings]]"
implementation_source: https://github.com/mtrifiro/reboot-ticketing
previous_chapter: "[[04 Chapter 4 - Method Kinds Carry the Contract|Method Kinds Carry the Contract]]"
supersedes: "[[Chapter 5 - Races and Deadlocks 2]]"
next_chapter: "[[06 Chapter 6 - Work Survives Interruption|Work Survives Interruption]]"
source_folder: "[[_Sources]]"
primary_sources:
  - "[[003 - Deadlocks 1]]"
  - "[[001 - State Types - v7 1]]"
  - "[[🟢 How Reboot Works — A Primer (with images, rev 2) 1]]"
official_sources:
  - https://docs.reboot.dev/learn_more/define/methods/
  - https://docs.reboot.dev/learn_more/implement/writers/
  - https://docs.reboot.dev/learn_more/implement/transactions/
audience: Developers, technical founders, and investors with basic backend familiarity
artifact: book-chapter
topic:
  - product-technical
  - correctness-runtime
  - concurrency
  - transactions
canon: derived
maturity: draft
strategic: p1
reuse: high
---
![[high-level-description-a-warm-minimal-is_9yhkKT1xUiqVi8raRY9JWQ_bplcR3QeRTegCM6mZIqadg.jpg]]

Writers and transactions solve two different coordination problems. A writer gives one method exclusive, atomic access to one state instance, which closes the gap between checking that state and changing it. A transaction combines changes across several state instances and commits or rolls them back together. Reboot's method contexts keep application code inside those boundaries.

The last-seat hold shows why both tools exist. Reserving one seat concerns one `Seat` instance and belongs in a writer. Adding that hold to a cart and the event's seat map concerns several instances and belongs in a transaction. Checkout uses another transaction to convert the cart's held seats into an order.

## The gap between check and change

Seat A-14 begins with no holder or buyer. Two customers request it at nearly the same time. A conventional implementation can split the reservation into two calls:

```python
details = await seat.details(context)

if details.available:
    await seat.hold(context, holder_id=buyer_id)
```

The first call reads. The second call writes. Another request can run between them.

Suppose Alice and Ben both execute the code. Alice reads the seat and sees that it is available. Before Alice calls `hold`, Ben reads the same state and receives the same answer. Both requests have now passed the availability check.

Alice calls `hold` and records her ID. Ben then calls `hold` and records his. If `hold` performs only the assignment, Ben's write replaces Alice's. Each request followed its local instructions. The one-holder rule failed because the decision and the state change happened in separate methods with an interleaving point between them.

Engineers call this a time-of-check to time-of-use race. The result depends on what runs in the gap between the check and the use. Reading each function by itself does not expose the bug. The race appears only when two request timelines overlap.

The reader and writer both followed their contracts. The application placed the business rule across the wrong boundary.

## Put the decision inside the writer

The `hold` declaration lists `SeatUnavailableError` in its declared errors. Its writer can contain the availability check and the assignment:

```python
from reboot.aio.contexts import WriterContext


class SeatServicer(Seat.Servicer):
    async def hold(
        self,
        context: WriterContext,
        request: Seat.HoldRequest,
    ) -> None:
        if self.state.held_by == request.holder_id:
            return
        if self.state.buyer_id or self.state.held_by:
            raise Seat.HoldAborted(SeatUnavailableError())

        self.state.held_by = request.holder_id
```

The runtime gives this method exclusive, atomic access to the `Seat` instance. Writers on A-14 execute serially, so Alice and Ben cannot both run the method against the same starting state.

If Alice's writer runs first, it sees no holder or buyer and stores Alice's ID. The runtime persists that modification before the caller receives the response. Ben's writer runs afterward and sees Alice's hold, so it aborts with the declared `SeatUnavailableError` payload without changing the state. Reversing the order changes which buyer succeeds and preserves the one-holder rule. The losing buyer learns at cart time rather than at checkout.

The method still needs the check. Serialization does not infer the business rule or reject a second assignment by itself. The writer contract gives the implementation an uninterrupted view of one instance while it applies the rule. The builder supplies the condition that decides whether the change is valid.

This is safe by construction in a specific sense. Application code cannot cause two writers to overlap on the same state instance because the runtime serializes them. The framework does not make every possible implementation of `hold` correct. It creates the execution boundary within which a straightforward check and assignment remain correct under concurrent calls.

## One writer stops at one instance

A completed add-to-cart operation needs more than the seat's `held_by` field. The app also records the item on `Cart` and updates `Event.seat_map`. Checkout later changes the seat, order, user, event summary, and cart together.

A `Seat` writer cannot call the writers on those other instances. The first method receives a `WriterContext`, and that context can call readers only. It does not carry the permission needed to start a second writer.

The restriction preserves the meaning of the first writer's atomic boundary. `Seat.hold` owns exclusive access to one seat. Letting it acquire exclusive access to a cart would stretch the operation across two state instances and introduce a second lock into application code.

The restriction also blocks a classic deadlock cycle at the writer level. One writer cannot hold a seat while waiting to write a cart, and another writer cannot hold the cart while waiting to write the seat. Neither writer has the interface required to make the second call.

Work that changes one instance stays in a writer. Work that must change several instances together uses a transaction.

## Why two acquired locks can stop forever

Consider a framework that allowed writers to acquire other writers. Add-to-cart A begins by locking seat A-14, then tries to lock Alice's cart. At the same time, a cart-update request locks Alice's cart, then tries to lock seat A-14.

The seat operation waits for the cart. The cart update waits for the seat. Each operation holds the resource the other needs, and neither can finish and release its first lock. The system can remain in that state without a process crashing or a request throwing an error.

The cycle requires four conditions: each operation holds one resource, each requests another, neither releases what it holds while waiting, and the requested resources form a circle. Giving ordinary application methods the ability to acquire locks in any order makes the cycle possible.

Reboot removes that lock-acquisition pattern from `WriterContext`. A writer can read other state, but it cannot call another writer or open a transaction from inside the writer. The application-level cycle above cannot be expressed as two writers calling each other.

That statement has a deliberate boundary. The public documentation establishes the writer call restriction. It does not state that every transaction or every internal runtime operation is free of deadlock. The book should claim what the interface proves and leave the runtime's internal contention policy to its documented contract.

## Transactions coordinate several instances

A transaction receives a `TransactionContext`, which may call readers, writers, and transactions. The changes included in the transaction occur as one distributed ACID transaction. Other RPCs cannot mutate an involved state until the transaction completes, and a failure rolls the included changes back.

The ticketing app places checkout inside one transaction:

```python
from uuid import uuid4

from reboot.aio.contexts import TransactionContext


class CartServicer(Cart.Servicer):
    async def checkout(
        self,
        context: TransactionContext,
    ) -> Cart.CheckoutResponse:
        holder_id = self.ref().state_id
        order_id = str(uuid4())
        order, _ = await Order.create(
            context,
            order_id,
            buyer_id=holder_id,
            event_id=self.state.items[0].event_id,
        )

        for item in self.state.items:
            await Seat.ref(item.seat_id).confirm_purchase(
                context,
                holder_id=holder_id,
            )
            await order.record_seat(
                context,
                seat_id=item.seat_id,
                price=item.price,
            )
            await Event.ref(item.event_id).record_sale(
                context,
                seat_id=item.seat_id,
                buyer_id=holder_id,
            )

        await User.ref(holder_id).record_order(context, order_id=order_id)
        self.state.items.clear()
        return Cart.CheckoutResponse(order_id=order_id)
```

If `Seat.confirm_purchase` reports that a hold lapsed, the order, converted seats, event summaries, user order list, and cart mutation do not commit. The successful outcome records the sale everywhere and empties the cart in the same transaction.

The ticketing app's test suite exercises that rollback with a two-seat purchase. The first seat is available and the second is already sold, so the transaction fails on the second call to `Seat.buy`. The test confirms that the first `Seat` remains available, its entry in `Event.seat_map` also remains available, and the failed purchase leaves no order behind.

The transaction applies to Reboot state. The current app stops before payment at checkout. A payment-enabled checkout could not place the card charge inside the transaction as though the card processor shared its commit; it would need a workflow and an explicit external idempotency contract, covered in [[06 Chapter 6 - Work Survives Interruption|Work Survives Interruption]].

## Expiry can race checkout

The hold adds another caller to the same business rule: time. `add_seat` schedules `Cart.expire_seat` for two minutes later. The workflow calls the cart's `remove_seat` transaction, which releases the seat and updates the event summary only if the cart still contains that seat and the same user still holds it.

Checkout and expiry can become runnable together. If expiry commits first, it removes the cart item and releases the hold; checkout then sees an empty cart or a lapsed hold. If checkout commits first, it confirms the sale and clears the cart in the same transaction; expiry then finds no matching cart item and returns without changing the seat.

The guard is what makes a late task safe. A scheduled workflow can run after its original business purpose has disappeared, and the transaction checks current durable state before it mutates anything. The same rule protects explicit cart removal and refund release: each release names the holder or buyer whose state it is allowed to clear.

The working app tests the checkout-first ordering in `test_expiry_cannot_claw_back_a_checked_out_seat`. The test uses a two-second hold, checks out immediately, waits until after expiry should have fired, and confirms that the seat remains sold to the buyer. The adversary is time, and the invariant survives because the transition is guarded.

## Atomicity is the useful promise

The checkout transaction gives the application one property it can build on: other methods do not observe and mutate the involved states as though only part of the transaction had committed. The seats, order, user order list, cart, and event-summary changes succeed together or roll back together.

That promise lets the business rule span several state instances. An order cannot permanently list a seat whose purchase transaction rolled back. A seat cannot remain assigned by a transaction that failed to record the order, and the event-wide map cannot report a sale that the transaction removed.

Transactions still have a cost. The involved states cannot accept conflicting mutations while the transaction is in progress. A transaction that touches a popular event-wide counter can create contention around that counter. A transaction that performs unnecessary work holds its coordination boundary longer than the business rule requires.

The earlier state-boundary design therefore remains important. Transactions provide correct multi-instance coordination. They do not erase the waiting created by shared state or a wide transaction boundary.

## What the public contract leaves open

The official documentation describes transactions as distributed ACID operations with exclusive access to involved state and rollback on failure. It does not publish several operational details that matter under heavy contention:

- How the runtime acquires access to overlapping state instances
- Whether a conflicting transaction waits, retries, or times out
- How the runtime handles a deadlock if its internal protocol can create one
- Whether the contention policy provides fairness or prevents starvation
- Which commit protocol implements the distributed transaction

The book does not need those details to explain the programming model. It does need to preserve the distinction between the documented guarantee and the unpublished implementation. Claims about consistent lock ordering or two-phase commit would fill the gap with assumptions.

A team planning frequent transactions over popular state instances should ask Reboot how contention behaves for its workload and measure the result. The answer affects latency and capacity even when every transaction remains atomic.

## Place each rule on the right boundary

The coordination decision begins with the rule the app must preserve. A rule about one state instance belongs inside one writer. A rule that must change several Reboot state instances together belongs inside a transaction. Work that includes a payment provider, waits for a person, or continues through retries belongs to a longer process with a different contract.

For each cart and purchase rule, identify the state it reads and changes. Put the check beside the change when both concern one instance. Use a transaction when several instances must commit together. For every scheduled release, make the method verify the current holder or buyer before it mutates state. Then inspect which state instances many transactions will share and ask the operational questions the public contract does not yet answer.
