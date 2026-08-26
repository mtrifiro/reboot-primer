---
title: "Glossary: How Reboot Works"
created: 2026-08-25
kind: book-back-matter
status: draft
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
previous_section: "[[07 Chapter 7 - What the Framework Leaves to You|What the Framework Leaves to You]]"
next_section: "[[10 Appendix A - Runtime Contract]]"
source_folder: "[[_Sources]]"
audience: Developers, technical founders, and investors with basic backend familiarity
artifact: glossary
topic:
  - product-technical
  - correctness-runtime
  - terminology
canon: derived
maturity: draft
strategic: p1
reuse: high
---


## Atomicity

The property that a group of state changes succeeds or fails as one unit. A successful Reboot writer applies its changes to one state instance atomically. A transaction applies its included changes across several state instances atomically and rolls them back together when it fails. A workflow is asynchronous and can expose intermediate state, so the workflow as a whole is not atomic.

## Concurrency

The condition in which several operations make progress during overlapping periods. Concurrent operations can interact when they read or change the same state. Reboot uses state-instance boundaries and method kinds to determine which operations may overlap and which must take turns.

## Durability

The property that committed state survives beyond the process that changed it. A successful Reboot writer or transaction persists its state changes before the caller receives the result. Production durability also depends on the deployment: a self-hosted deployment relies on the persistent filesystem and recovery system supplied by its operator, while Reboot Cloud supplies its documented replication and failover behavior.

## Exactly-once execution

A strong claim that one logical operation takes effect once despite retries and interruption. The phrase requires a precise boundary: which operation, which effects, and which systems participate. Reboot's public documentation establishes scoped idempotency and memoization for specific calls and workflow operations. It does not establish universal exactly-once execution for arbitrary code or outside services.

## External side effect

A change made outside Reboot state, such as charging a card, sending an email, or updating another database. Reboot can control how its own task or workflow retries, but the outside system supplies the contract for repeated requests. Safe retries commonly require a stable idempotency key that the outside service honors.

## Framework

The complete Reboot programming system. The framework includes the state-type and method model, generated interfaces, development and operating tools, and the runtime. Reboot is the framework.

## Idempotency

The property that repeating one logical operation does not create an additional logical effect. Reboot supports idempotency keys and scoped idempotency within workflows. The scope matters: a completed call can be reused within its documented scope while another call, loop iteration, or outside system may follow a different rule.

## Method

An operation declared on a Reboot state type. Every method has a qualified kind that determines its context, call permissions, and execution contract. The main kinds are reader, writer, transaction, workflow, and, for AI Chat Apps, UI method.

## Reader

A method that receives a read-only snapshot of one state instance. Several readers may run concurrently on the same instance. A reader may call other readers and cannot call methods that mutate state.

## Request identity

The information that lets the runtime recognize repeated attempts at the same logical call. React-generated calls use idempotency keys by default. Manual clients and workflows must use the documented idempotency APIs and scopes when they need repeated attempts to reuse a recorded result.

## Runtime

The execution component inside the Reboot framework. It persists Reboot state and enforces the documented rules for method execution, concurrency, transactions, idempotency, tasks, and workflow replay. “Reboot” and “runtime” name different things: Reboot contains the runtime.

## Serialization

Running operations in a defined sequence so they do not change the same state simultaneously. Reboot serializes writers on each state instance. A writer on seat A-14 completes before another writer on A-14 begins, while a writer on another seat uses a different state instance.

## State

The durable data stored for one state instance. A method reads or changes this data through the context associated with its method kind. A successful mutation persists as part of the writer or transaction contract, so the application does not issue a separate save for the same Reboot state.

## State ID

The stable identifier for one state instance. Code uses the ID through a reference such as `Seat.ref("event-204:A-14")`. Every caller that means the same business object must use the same state ID.

## State instance

One durable occurrence of a state type, identified by a state ID. Seat A-14 and seat B-09 can be separate instances of the `Seat` state type. Writers execute serially per instance, which makes the instance boundary part of the application's concurrency design.

## State type

A declaration that joins one kind of durable data with the qualified methods allowed to act on it. A state type can have many state instances. Its boundary gives the application a unit of design and gives the runtime a unit for coordinating access.

## Task

Durable work scheduled for separate execution. A writer or transaction can schedule a task that is created only after the enclosing method succeeds. The task runs under its own method contract, and the caller that scheduled it cannot wait for its result.

## Transaction

A method that coordinates reads and changes across several Reboot state instances as a distributed ACID transaction. Its included changes commit or roll back together. The involved states cannot be mutated by other RPCs until the transaction completes. The public documentation does not state the commit protocol or full contention policy.

## UI method

A method used by a Reboot AI Chat App to declare the React component opened inside the chat. It has no backend servicer implementation. UI methods are specific to AI Chat Apps and are not required for every Reboot application.

## Workflow

An asynchronous method for work that spans several operations, waits, retries, or outside calls. A workflow does not hold a state-instance lock across the full process, and its intermediate state can be visible. Reboot retries a workflow from the beginning until it completes or declares an abort, reusing completed operations according to the documented idempotency and memoization scopes.

## Writer

A method that receives exclusive, atomic access to one state instance. Writers on that instance run serially. A writer may call readers and cannot call another writer. Its successful state changes persist before the caller receives the response.
