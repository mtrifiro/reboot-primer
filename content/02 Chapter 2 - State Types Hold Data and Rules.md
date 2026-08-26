---
title: "State Types Hold Data and Rules"
aliases:
  - "03 Chapter 3 - State Types Hold Data and Rules"
created: 2026-08-25
revised: 2026-08-26
revision_of: "[[Chapter 2 - State Types Hold Data and Rules Together 2]]"
change_source: "[[Companion - Cart Model Chapter Changes]]"
technical_corrections:
  - H3
  - H4
kind: book-chapter
status: draft
chapter: 2
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
build_findings: "[[Punch List - Ticketing App Build Findings]]"
implementation_source: https://github.com/mtrifiro/reboot-ticketing
supersedes: "[[Chapter 2 - State Types Hold Data and Rules Together 2]]"
previous_chapter: "[[01 Chapter 1 - The Code Looked Right|The Code Looked Right]]"
next_chapter: "[[03 Chapter 3 - Boundaries Decide Who Waits|Boundaries Decide Who Waits]]"
source_folder: "[[_Sources]]"
primary_sources:
  - "[[001 - State Types - v7 1]]"
  - "[[001 - State Types and Methods - v5 1]]"
official_sources:
  - https://docs.reboot.dev/learn_more/define/overview/
  - https://docs.reboot.dev/learn_more/define/methods/
  - https://docs.reboot.dev/learn_more/implement/readers/
  - https://docs.reboot.dev/learn_more/implement/writers/
audience: Developers, technical founders, and investors with basic backend familiarity
artifact: book-chapter
topic:
  - product-technical
  - correctness-runtime
  - state-types
canon: derived
maturity: draft
strategic: p1
reuse: high
---

![[high-level-description-a-warm-minimal-is_QwW_VWL-Uxq_8QeASgYyNw_nt3taJWsQAyJRK3F37ctmQ.jpg]]

State types are the main unit of design in Reboot. They define the durable entities in your app, the data stored for those things, and the methods allowed to act on them. The same boundaries also gives the framework's runtime a unit for coordinating concurrent changes. One declaration tells you what the app remembers and where the runtime will make writers take turns.

That combination matters because most backends express those decisions in separate places. A database schema defines the stored data. Request handlers define the operations. Locks, transaction settings, and retry code govern what happens when requests overlap. The business rule survives only while those pieces continue to agree.

Reboot brings the durable data and its methods into one framework abstraction. The framework contains the runtime that persists state and enforces each method kind's execution rules.

## Start with the things the app must remember

Consider the event-ticketing app that runs through this book. The app needs to keep track of seats, carts, orders, and events. Those nouns suggest an initial set of state types:

- `Seat` records the event, seat number, price, current holder, and current buyer.
- `Cart` records the seats one user has reserved before checkout. Its state ID is that user's ID.
- `Order` records the buyer and the seats included in a purchase.
- `Event` records information shared by the whole event, such as its name and start time.

Each state type has **state**, which is the data the framework persists, and **methods**, which are the operations that code can call. A simplified Python API declaration for `Seat` looks like this:

```python
from reboot.api import API, Field, Methods, Model, Reader, Type, Writer


class SeatState(Model):
    event_id: str = Field(tag=1, default="")
    number: str = Field(tag=2, default="")
    price_cents: int = Field(tag=3, default=0)
    buyer_id: str | None = Field(tag=4, default=None)
    held_by: str | None = Field(tag=5, default=None)


class SeatDetails(Model):
    number: str = Field(tag=1, default="")
    price_cents: int = Field(tag=2, default=0)
    available: bool = Field(tag=3, default=False)
    held_by: str | None = Field(tag=4, default=None)


class HoldSeatRequest(Model):
    holder_id: str = Field(tag=1, default="")


class SeatUnavailable(Model):
    pass


api = API(
    Seat=Type(
        state=SeatState,
        methods=Methods(
            details=Reader(request=None, response=SeatDetails, mcp=None),
            hold=Writer(
                request=HoldSeatRequest,
                response=None,
                errors=[SeatUnavailable],
                mcp=None,
            ),
            release_hold=Writer(request=HoldSeatRequest, response=None, mcp=None),
            confirm_purchase=Writer(
                request=HoldSeatRequest,
                response=None,
                errors=[SeatUnavailable],
                mcp=None,
            ),
        ),
    ),
)
```

The code is a trimmed example rather than a complete application. It shows the part a reviewer needs first: the state and the methods associated with it. `details` reads the seat. `hold`, `release_hold`, and `confirm_purchase` change it through guarded transitions. The qualified method declarations also tell the runtime which execution rules apply before anyone writes the implementation.

The method bodies live in a servicer. The API declaration and the servicer have different jobs. The declaration says what state exists and what kind of access each method receives. The servicer says what the method does with that access. Reboot generates typed server, client, and React bindings from the API, so the same declaration governs calls across the application.

## A type can have many durable instances

`Seat` describes one kind of thing. A **state instance** is one occurrence of that type, such as seat A-14 for one event. Each instance has a **state ID**, an ordinary identifier that code uses to obtain a reference:

```python
seat = Seat.ref("event-204:A-14")
```

The state ID distinguishes A-14 from every other `Seat` instance. Calls made through that reference reach the state associated with that ID. If the application restarts, the same reference identifies the same durable instance because the framework persisted its state.

An event with five hundred seats therefore has five hundred `Seat` instances. Every instance follows the same declaration, and each stores its own holder, buyer, number, and price. The type gives those instances a shared contract. The state ID gives each instance its identity.

The distinction between type and instance also explains where concurrency rules apply. The runtime serializes writers on a given state instance. Two calls that try to hold A-14 contend on A-14. A hold on B-09 uses another instance, so the writer rule for A-14 does not require B-09 to wait behind it.

The state ID can carry an identifier the application already understands. A chat app might use `room:general`; an account system might use `account:88231`. The [working ticketing app](https://github.com/mtrifiro/reboot-ticketing) combines the event and seat number, constructs IDs such as `event-204:A-1`, and uses the same ID in its API references and tests. The important property is stability: every part of the application must use the same ID when it means the same state instance.

## Changing state also persists it

An ordinary object in Python or TypeScript lives in process memory. Keeping its contents after the process exits usually requires another stored representation in a database. Application code reads a row into memory, changes the object, and writes the new value back. The in-memory object and the database row can disagree when code omits or mishandles the final write.

A Reboot state instance is durable state. A successful writer changes that state, and the runtime persists the modifications before the caller receives the response. If the writer fails, its modifications do not persist. Application code does not need a separate save operation for the same Reboot state.

The `hold` implementation can therefore focus on the next legal transition for one seat:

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
        if self.state.buyer_id is not None or self.state.held_by is not None:
            raise Seat.HoldAborted(SeatUnavailable())

        self.state.held_by = request.holder_id
```

The seat now has three business states: available, held, and sold. `hold` moves an available seat to held and refuses another holder. `confirm_purchase` moves a seat to sold only when the caller matches `held_by`. `release_hold` clears the hold only when the same holder still owns it and the seat remains unsold. A retry or late expiry therefore becomes a no-op after checkout instead of releasing a sold seat.

When a guarded writer completes successfully, its state change is durable before the caller hears back. The implementation contains the transition rule and the state change. The runtime supplies exclusive, atomic access to that `Seat` instance and persists the result.

This division removes a class of application plumbing. The agent writing `hold` cannot forget to flush an ORM object or issue a second database update for `held_by`, since the Reboot state is already the persisted representation. The method can still contain a business-logic bug. It might accept the wrong holder or apply the wrong eligibility rule. The framework's persistence contract addresses how the state change commits; it does not decide what the business should allow.

## The boundary also sets the unit of waiting

State-type design affects more than storage. The instance boundary determines which changes the runtime coordinates as one serial stream of writers.

The ticketing app could put every seat inside one `Event` instance. An add-to-cart call would then update a seat within that event's large state object. The design would keep the event's data together, and every seat hold for the event would use the same instance. Since writers execute serially on an instance, buyers holding unrelated seats would take turns behind the same `Event` writer.

Giving each seat its own instance changes the unit of coordination. Two buyers competing to hold A-14 still reach the same instance, so their writers take turns. Buyers choosing A-14 and B-09 reach separate instances, which gives the runtime separate units to schedule. The next section examines how these boundaries affect contention and throughput. The important fact here is that concurrency follows the instance boundary already present in the data model.

The smallest possible instance does not automatically produce the best design. A business rule may need several fields to stay true together. Keeping those fields on one instance lets one writer check and change them atomically. Splitting them across instances can turn a simple method into a transaction involving several states. The builder chooses which facts belong together because that choice comes from the promises the product makes.

The cart makes that choice concrete. The working app gives each user one `Cart` instance, identified by the user's ID. Cart items, cart methods, authorization, and scheduled expiry work belong together. Storing those fields on `User` would mix a short-lived reservation process with account data and would give cart traffic the same writer boundary as unrelated user changes.

For a seat, the available-to-held-to-sold rule belongs to one seat instance. For an event-wide capacity limit, the rule may need shared state that every sale reaches. The first rule creates independent units. The second introduces a common point of coordination. Reboot enforces the boundary you declare; the framework cannot infer the right business boundary from a screen design or a prompt.

## The boundary also sets the cost of a read

State boundaries decide how much work one business question requires. The seat map asks an event-wide question: which seats are available right now? If availability lives only on separate `Seat` instances, answering that question requires a reader call to every seat. A reactive browser that subscribes to each seat also opens one subscription per instance. The working ticketing app became visibly slow under that design.

The app keeps the transition rule on each `Seat` and stores a denormalized list of `SeatSummary` values on `Event`. Each summary can report available, held, or sold through `available`, `held_by`, and `buyer_id`. The `Event.seat_map` reader returns the whole map from one state instance, and the browser holds one subscription for the map.

Four paths update the summary beside the source seat: adding a hold, releasing or expiring a hold, confirming a sale, and releasing a sold seat after a refund. Each path uses a transaction so the `Seat` and `Event` summary commit together or roll back together.

The denormalized list changes the write trade-off. Holds and purchases of different seats still use separate `Seat` writers, but every status change for the event briefly passes through the same `Event` writer to update the summary. That shared writer introduces contention at the recording step. In exchange, the collection view needs one read and one subscription instead of a fan-out over every seat.

Instance-boundary review therefore has a read side. For each important screen or API response, count the instances it must read and the reactive subscriptions it creates. Then decide whether a transactional denormalized copy is worth the additional shared writer.

## The declarations become a review surface

An agent-built backend can contain thousands of implementation lines. A summary written after generation is easier to read, but the summary has no enforced relationship to the running program. Later code changes can make it inaccurate.

State-type declarations have a direct relationship to execution. The framework uses them to generate bindings and to assign runtime rules to methods. A reviewer can read the declarations and answer concrete questions:

- Which durable things does the app keep?
- Which fields belong to each state type?
- Which methods can mutate each type?
- Which methods receive read-only access?
- What instance ID identifies the business object being changed?

Those answers expose the application's mutation boundaries before the reviewer reads every method body. In the ticketing app, the declaration makes it plain that `hold`, `release_hold`, and `confirm_purchase` write a `Seat`, while `details` only reads it. The `Cart` declaration shows that `add_seat` and `checkout` are transactions, `contents` is a reader, and `expire_seat` is a workflow. The declaration also shows whether an event-wide count lives on `Event`, on each `Seat`, or in another state type.

The declarations do not replace implementation review. A writer can implement the wrong price calculation, authorize the wrong user, or store the wrong buyer ID. The compact review surface tells you where state lives and which methods may change it. You can then spend detailed review time on the business logic inside those methods rather than reconstructing the storage and concurrency model from unrelated files.

## The first design question

State types push a set of repeated coordination decisions into the framework while preserving the decisions that belong to the product. The framework persists each instance. Its runtime serializes writers on that instance and applies the contract declared by the method kind. The builder decides what each instance represents and which business facts must remain true together.

For every rule the ticketing app depends on, ask which state instance owns the facts that rule governs and whether the method enforcing the rule runs against that same instance. For every timed rule, also name the state transition that makes a late scheduled call harmless.
