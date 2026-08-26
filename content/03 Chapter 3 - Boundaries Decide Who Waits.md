---
title: "Boundaries Decide Who Waits"
aliases:
  - "04 Chapter 4 - Boundaries Decide Who Waits"
created: 2026-08-25
revised: 2026-08-26
revision_of: "[[Chapter 3 - Boundaries Decide Who Waits 2]]"
change_source: "[[Companion - Cart Model Chapter Changes]]"
technical_corrections:
  - H2
kind: book-chapter
status: draft
chapter: 3
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
previous_chapter: "[[02 Chapter 2 - State Types Hold Data and Rules|State Types Hold Data and Rules]]"
supersedes: "[[Chapter 3 - Boundaries Decide Who Waits 2]]"
next_chapter: "[[04 Chapter 4 - Method Kinds Carry the Contract|Method Kinds Carry the Contract]]"
source_folder: "[[_Sources]]"
primary_sources:
  - "[[001 - State Types - v7 1]]"
  - "[[001 - State Types and Methods - v5 1]]"
  - "[[001 - State type excerpt - two decisions 1]]"
official_sources:
  - https://docs.reboot.dev/learn_more/define/methods/
  - https://docs.reboot.dev/learn_more/implement/writers/
  - https://docs.reboot.dev/library_services/ordered_map/
audience: Developers, technical founders, and investors with basic backend familiarity
artifact: book-chapter
topic:
  - product-technical
  - correctness-runtime
  - concurrency
  - state-types
canon: derived
maturity: draft
strategic: p1
reuse: high
---
![[high-level-description-a-warm-minimal-is_NWm1MSRnUDG5cxm9LDUZJw_4FgCUHCiRC6LvdrSaAIntg.jpg]]

A state-instance boundary determines which writers take turns. Reboot's runtime executes writers serially on a given instance, so two calls that change the same instance cannot overlap. Calls that change separate instances give the runtime separate units to schedule. The state model therefore decides where contention can form before the application receives real traffic.

The ticketing app's state model makes the choice visible. One design stores every seat inside a single `Event` instance. Another gives each seat its own `Seat` instance. Both designs can represent the same venue and the same purchases. They produce different concurrency because they give the runtime different units of coordination.

## One event can become one queue

Start with an `Event` state type that contains a collection of every seat:

```python
class EventState(Model):
    name: str = Field(tag=1, default="")
    seats: dict[str, SeatRecord] = Field(tag=2, default_factory=dict)
```

The event has one instance for one performance. A `hold_seat` writer finds A-14 in the collection, checks its buyer and holder fields, and records the new holder. That method can enforce the available-to-held transition because the check and change happen inside one writer on one `Event` instance.

The same boundary also makes every seat hold for the event target the same instance. A buyer holding A-14 and another buyer holding B-09 both call writers on `Event.ref("event-204")`. The runtime executes those writers serially even though the purchases concern different seats.

The design is safe for the one-holder rule. It also creates a shared point of contention for the whole event. A hold on A-14 occupies the event's writer slot while B-09 waits. The runtime is enforcing the boundary it received.

This example shows how an application can be locally correct and globally wrong without corrupting data. Every hold method can preserve the rule for its seat. The full application can still slow down because unrelated work shares one state instance. Correctness at one boundary does not prove that the boundary supports the application's traffic.

The exact throughput depends on the deployment, the method body, and the work performed by the runtime. The public documentation does not provide a universal per-instance rate, so the design argument does not need one. Serial execution alone establishes the contention: one instance gives its writers one ordered stream.

## One seat per instance separates the work

The alternative design declares `Seat` as its own state type. Each seat receives a stable state ID that combines the event and seat number:

```python
a14 = Seat.ref("event-204:A-14")
b09 = Seat.ref("event-204:B-09")
```

A buyer of A-14 calls `hold` on the first reference. A buyer of B-09 calls the same method on the second. Each call follows the `Seat` declaration, but the calls reach different state instances. Contention on A-14 does not require the B-09 writer to join the same per-instance stream.

Two buyers competing for A-14 still reach one instance. Their calls take turns, which is what the hold rule requires. The first successful writer records its holder before the second writer runs. The second writer sees the stored result and receives `SeatUnavailable`. Contention over availability now happens when a buyer clicks the seat. Checkout later confirms seats already held by that cart, so it does not race another buyer for availability.

The state boundary now matches the scope of the rule. "A seat has at most one holder or buyer" concerns one seat. Giving that seat its own instance lets the runtime coordinate exactly the writers that could conflict over the rule.

The same pattern applies outside ticketing. A chat room can have its own instance, so posts to separate rooms do not share a writer stream. An account can have its own instance, so changes to one balance do not serialize every account in the system. The business object and the unit of coordination line up.

## A shared rule creates shared coordination

Separate seat instances do not remove every shared requirement. Suppose the event sells general-admission tickets with a capacity of five thousand. Any ticket can consume one place from the same event-wide limit. The capacity rule concerns the whole event rather than one assigned seat.

Storing `tickets_sold` on one `Event` instance gives the rule a clear owner. Every general-admission purchase reaches that instance, checks the capacity, and increments the count. The runtime serializes those writers because they could conflict over the same limit.

The shared coordination is doing necessary work. Splitting the counter into unrelated pieces would let purchases proceed independently, but the application would need another mechanism to prove that their combined total never exceeds capacity. A boundary chosen only for parallel execution can weaken the business rule it was supposed to protect.

Reboot's `OrderedMap` documentation contains a similar tradeoff. The collection can maintain a total size, but every insertion and removal must then write the root, which serializes those mutations. Turning off the total lets mutations to different parts of the tree proceed independently. The shared total has a concurrency cost because every mutation contributes to one fact.

The goal is therefore specific: shared coordination should follow a genuinely shared rule. The event-wide capacity counter deserves a common boundary. Purchases for distinct assigned seats do not need one.

## A boundary can also be too small

Dividing state into smaller instances increases the number of operations that can proceed independently. The division also determines which facts one writer can change atomically.

Consider a `Seat` instance that stores the current buyer while a separate `SeatPrice` instance stores the price charged for that seat. A purchase rule may require recording the buyer and the accepted price together. One writer cannot directly change both instances because a writer receives exclusive access to one state instance and cannot call another writer.

The application can coordinate the two changes with a transaction, covered in [[05 Chapter 5 - Races and Deadlocks|Races and Deadlocks]]. The transaction is a valid tool, but the state split has turned a rule about one sale into a multi-instance operation. If buyer and accepted price always change together and have the same lifetime, storing both on the sale or seat instance may give the rule a simpler owner.

The opposite case also occurs. Event metadata, assigned seats, orders, and refund approvals do not all need to live on one instance merely because they belong to one product. Combining them would make unrelated writers contend and would give one state type several different responsibilities.

A useful state boundary contains the facts that one business rule must read and change together. It excludes facts whose changes can proceed independently. The framework enforces the resulting boundary; the builder supplies the business judgment that defines it.

## Writers keep outside calls in workflows

Writers and transactions perform Reboot state work only. They schedule a workflow for every call that leaves Reboot, including an idempotent payment, email, filesystem, or model call.

The restriction protects atomicity and replay. A writer can run inside a transaction whose state later rolls back after the outside effect has occurred. Writer and transaction bodies may also run again during retries or development effect validation, which can repeat the outside effect.

In the working app, the `Cart.add_seat` transaction records the seat hold, updates the event's seat map, adds the cart item, and schedules the expiry workflow. Reboot creates the scheduled task only after the transaction commits.

The app currently stops before payment at checkout. A payment-enabled version would put the provider call in a workflow under `at_least_once`, `at_most_once`, or the durable Reboot `Agent`, based on the provider's contract. That workflow would need explicit business states for payment acceptance and payment failure.

## Review the IDs, not only the types

A list of state types shows the broad architecture. Concurrency depends on how the application assigns state IDs within those types.

Two implementations can both declare a `Seat` type and still coordinate work differently. One can use a distinct ID for every seat. Another can use the event ID for every call and store many logical seats in the state behind that one ID. The type name alone does not reveal the difference.

A reviewer should trace the references created by the application:

- Which business object does each state ID identify?
- How many users or background jobs can target the same ID at once?
- Which business rule requires those callers to coordinate?
- Which unrelated operations would wait behind the same writer?
- How much work does each writer perform before returning?

These questions turn "will it scale?" into an inspection of specific state instances and methods. The reviewer can point to the event-wide counter that every sale reaches, the individual seats that receive independent writers, and the scheduled expiry that belongs outside the add-to-cart transaction.

## Choose the owner of each rule

Reboot pushes correctness into the runtime after the application supplies a boundary. The runtime serializes writers on each instance and persists successful changes. The framework does not decide whether one instance should represent a seat, an event, or a whole venue.

For each rule the product promises, identify the smallest business object that owns every fact needed to enforce it. Give that object a stable state ID. Then count how many callers will target the same ID and inspect what its writers do while they hold exclusive access. That sequence exposes both sides of the boundary decision: the facts that must stay together and the work that can proceed independently.
