---
title: "What the Framework Leaves to You"
aliases:
  - "08 Chapter 8 - What the Framework Leaves to You"
created: 2026-08-25
revised: 2026-08-26
revision_of: "[[Chapter 7 - What the Framework Leaves to You 2]]"
change_source: "[[Companion - Cart Model Chapter Changes]]"
technical_corrections:
  - H2
kind: book-chapter
status: draft
chapter: 7
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
build_findings: "[[Punch List - Ticketing App Build Findings]]"
implementation_source: https://github.com/mtrifiro/reboot-ticketing
previous_chapter: "[[06 Chapter 6 - Work Survives Interruption|Work Survives Interruption]]"
supersedes: "[[Chapter 7 - What the Framework Leaves to You 2]]"
source_folder: "[[_Sources]]"
primary_sources:
  - "[[001 - State Types - v7 1]]"
  - "[[001 - State Types and Methods - v5 1]]"
  - "[[🟢 How Reboot Works — A Primer (with images, rev 2) 1]]"
official_sources:
  - https://docs.reboot.dev/learn_more/define/overview/
  - https://docs.reboot.dev/learn_more/define/methods/
  - https://docs.reboot.dev/learn_more/side_effects/
  - https://docs.reboot.dev/deploy_on_your_own/
  - https://docs.reboot.dev/deploy_on_reboot_cloud/
  - https://docs.reboot.dev/deploy_operate/import_export/
audience: Developers, technical founders, and investors with basic backend familiarity
artifact: book-chapter
topic:
  - product-technical
  - correctness-runtime
  - architecture
  - production-readiness
canon: derived
maturity: draft
strategic: p1
reuse: high
next_section: "[[09 Glossary]]"
---
![[high-level-description-a-warm-minimal-is_OP-D2I9AUGec70ZAKGidCA_KpOzY2HoTySJf3x_J-TQsA_cover.jpg]]

Reboot takes responsibility for a defined set of execution properties. Its runtime persists state, serializes writers on each state instance, applies method-kind permissions, commits transactions, and replays workflow operations under explicit idempotency rules. The builder remains responsible for the business rules, state boundaries, external-service contracts, and deployment requirements that give those mechanisms their meaning.

That division is the point of the framework. The application contains less coordination code, and the decisions left in application design carry more consequence. Reboot can enforce one writer at a time on a seat. The framework cannot decide whether the product sells assigned seats, enforces an event-wide capacity, permits reservations, or refunds a buyer after a cancellation.

## Business rules still come from the product

The ticketing app depends on rules that users and operators expect it to preserve:

- One assigned seat has at most one holder or buyer.
- A hold lapses after the duration the product defines.
- Checkout converts only seats still held by that cart.
- An order records every seat included in the purchase.
- A general-admission event does not exceed its capacity.
- A refund requires the approval defined by the business.
- A payment-provider result appears correctly in the order status.

Reboot gives the implementation tools for enforcing those rules under concurrent and interrupted execution. A writer can guard each available-to-held-to-sold transition on one seat. Transactions can commit add-to-cart and checkout changes across the seat, cart, order, user, and event summary. A workflow can carry the refund through approval and an outside payment call.

The framework does not supply the conditions inside those methods. An agent can still implement the wrong refund threshold, accept an unauthorized buyer, or charge the wrong price. The runtime preserves the state change according to its contract; it cannot determine whether the product requested the correct change.

Business-logic review therefore remains necessary. Reboot changes the review surface by making mutation boundaries and execution kinds explicit. It does not remove the need to inspect what each method allows.

## State boundaries encode business promises

The builder decides what one state instance represents. That choice controls which facts a writer can read and change atomically and which calls share one serial stream.

The assigned-seat rule fits one `Seat` instance because the holder, buyer, and availability belong to that seat. One `Cart` instance per user owns the user's current items and the expiry work scheduled for them. An event-wide capacity belongs to shared state because every general-admission sale contributes to the same limit. An order may need its own instance because its lifecycle continues after the seat purchase and includes payment and refund status.

The runtime enforces the chosen boundaries. It does not infer a better boundary after the application begins to contend on one popular instance. A design that stores every seat, order, and refund on one `Event` instance can remain correct while unrelated operations wait behind the same writer.

The state ID is part of the decision. Declaring a `Seat` type does not create independent instances if every call uses the event ID. A reviewer must inspect the references and identify which business object each ID names.

Changing a boundary later can require a data migration and changes to every reference that uses the old IDs. The inexpensive point for challenging the design is while the state types and IDs still fit on one page.

## Method kinds must match the operation

Each method kind carries a promise that the implementation should need and no more.

A reader suits an operation that observes state; `Cart.contents` is one. A writer suits an atomic change to one instance; the seat's `hold`, `release_hold`, and `confirm_purchase` methods are writers. A transaction suits several Reboot state changes that must commit together; `Cart.add_seat`, `remove_seat`, and `checkout` are transactions. Writers and transactions perform Reboot state work only and schedule a workflow for every outside call. A workflow handles asynchronous work, visible intermediate progress, retries, waits, and calls that leave Reboot. A UI method declares a React interface for an AI Chat App.

Choosing a wider method kind by default can hide a design problem. A transaction that touches many popular instances introduces coordination among all of them. A workflow used for a change that should be atomic exposes intermediate state. A writer or transaction that calls an outside API violates the method contract. The atomic method records its Reboot state changes and schedules a workflow, which performs the outside call under an explicit replay rule.

The kind should follow the business guarantee. The implementation then receives the context and call permissions that match that guarantee.

Scheduled tasks create another boundary. `Cart.add_seat` schedules `expire_seat` for 120 seconds later, and the task exists only after the enclosing transaction succeeds. The scheduled work runs under its own method contract, so the atomic method can remain short while the longer process continues independently.

Scheduled work runs app-internally and does not carry the user's bearer token. A state type whose authorizer accepts only user identity can deny the workflow it scheduled on itself. The cart authorizer allows `state_id_is_user_id` or `is_app_internal`: `allow_if(any=[state_id_is_user_id, is_app_internal])`. The owner's browser can act on the cart because the cart state ID is the user's ID. The app's scheduled expiry workflow can act because it is internal. The authorization rule admits those two callers. `remove_seat` still checks the current cart item and holder before releasing anything.

## Outside services keep their own guarantees

An application leaves the framework when it charges a card, sends an email, updates an external database, or calls another company's API. Reboot can record its side of the operation and control how its workflow retries. The outside service decides how duplicate requests, lost responses, and partial execution behave on its side.

The builder must inspect that contract. An API with idempotency keys can treat repeated requests as one logical operation. An API without such support forces a choice between at-least-once and at-most-once behavior, with a different risk on each side.

Reboot's development effect validation helps reveal side effects that behave incorrectly when a method runs more than once. Production correctness still depends on the outside service honoring the key or retry rule the application relies on.

The framework boundary should appear in the design. A workflow that calls a payment provider needs state for the pending request, the chosen idempotency key, and the provider result. An operator should be able to distinguish a refund that has not started, a refund whose outside result is unknown, and a refund the provider confirmed.

## Deployment completes the state contract

Durable application state depends on the deployment model as well as the method semantics.

A self-hosted `rbt serve` deployment runs on one machine and stores state in RocksDB on a persistent filesystem supplied by the operator. The filesystem or storage service provides its replication and recovery properties. The current deployment guide compares replicated block storage with network filesystems and shows different failover times for each.

Reboot Cloud adds automatic partitioning across a cluster, horizontal scaling, regional replication, and high availability. Those properties belong to Reboot Cloud. They should not be generalized to every self-hosted Reboot application.

The public comparison gives approximate failover behavior and replication scope. It does not publish a complete acknowledged-write contract for node failure and network partition. A team placing money, healthcare, or settlement data behind the framework should ask about recovery-point objectives, recovery-time objectives, quorum behavior, and what happens to an acknowledged write during failover.

Backup behavior also needs a precise reading. Reboot's export includes state, tasks, and idempotency keys. The current export is not a consistent online snapshot while writers are active. An application that requires a consistent backup needs an operating procedure or a product capability that supplies one.

These questions do not weaken the documented method contracts. They define the storage and recovery system on which those contracts run in production.

## Review the ticketing app in layers

A practical review can follow the framework's declarations and boundaries instead of starting with every generated and handwritten line.

### 1. List the state types

Write down `Seat`, `Cart`, `Event`, `Order`, `User`, and the state type that owns refund approval. For each type, list the fields that represent a business promise. Missing state often reveals a process that exists only in control flow and cannot be inspected after interruption.

### 2. Trace the state IDs

Identify the business object behind every ID. Confirm that assigned seats receive separate IDs and that shared counters use an ID whose contention is intentional. Count the callers that can target each popular instance.

### 3. Trace collection reads and subscriptions

Name the business question behind each collection view and count the state instances needed to answer it. Reader hooks are push-based, and the framework permits one subscription per instance. The seat map should use one `Event.seat_map` reader and one subscription to the denormalized map instead of subscribing to every `Seat`. Reboot supplies the reactive reader; the builder chooses a reader boundary that matches the view.

### 4. Inspect every mutating method

List the writers and transactions. Check that a one-instance rule is enforced inside the writer that changes that instance. Trace the available-to-held-to-sold transitions and every guarded release. Check that changes which must commit together occur inside one transaction.

### 5. Follow the workflows

Mark each scheduled time, visible intermediate state, idempotency scope, `until` condition, and outside call. Confirm that a retry reuses completed logical operations and that the application has a plan for an outside result that remains unknown.

### 6. Check authorization and business logic

Verify who may call each method and whether the implementation applies the product's rules. For every actor with self-scheduled work, confirm that the authorizer admits `is_app_internal` as well as the intended user rule. For `Cart`, confirm that the state ID is the owner's user ID and that the authorizer uses `state_id_is_user_id`. Runtime atomicity cannot repair an incorrect authorization check or price calculation.

### 7. Match deployment to the promise

Record the chosen deployment, persistent storage, replication scope, backup process, and recovery targets. Ask the Reboot team for any guarantee the public documentation does not state.

This sequence moves from the compact API declaration into the few places where application judgment remains concentrated. Generated bindings and runtime mechanics stay inspectable, but the review begins with the decisions that define the product.

## The questions worth carrying forward

Reboot pushes correctness into the runtime for the properties the runtime controls. The framework gives agents and developers a narrower interface for persistent state, concurrent changes, multi-instance transactions, and retried workflows. The remaining work is smaller than building those mechanisms into every application, and it remains architectural work.

For each business rule, name the state instance that owns it, the method kind that enforces it, the authorized callers, every scheduled transition, every outside system the rule crosses, and the deployment guarantee the rule depends on. For a cart, record the hold duration, what users see after a lapse, and whether checkout extends holds while payment is in progress. For each collection view, name the reader that answers its business question and count the subscriptions it creates. Any rule or view that cannot be traced through those decisions still has an unstated dependency that the application must resolve before production.
