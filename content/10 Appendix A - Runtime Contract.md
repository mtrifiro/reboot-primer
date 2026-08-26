---
title: "One-Page Runtime Contract: How Reboot Works"
created: 2026-08-25
revised: 2026-08-25
revision_of: "[[One-Page Runtime Contract - How Reboot Works 1]]"
technical_corrections:
  - H2
kind: book-back-matter
status: draft
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
previous_section: "[[09 Glossary]]"
next_section: "[[Questions to Answer Before Production - How Reboot Works]]"
audience: Developers evaluating or reviewing a Reboot application
artifact: reference-table
topic:
  - product-technical
  - correctness-runtime
  - method-contracts
canon: derived
maturity: draft
strategic: p1
reuse: high
---

# Runtime contract

Reboot is a framework that contains a runtime. This reference lists the execution properties the runtime supplies and the decisions the application must supply.

## Method contracts

| Method kind | Runtime contract | Application responsibility |
| --- | --- | --- |
| **Reader** | Receives a read-only snapshot of one state instance. Multiple readers may run concurrently on the same instance. May call readers only. | Define the query and response. Avoid assuming a freshness or consistency property beyond the documented snapshot contract. |
| **Writer** | Receives exclusive, atomic access to one state instance. Writers on that instance run serially. May call readers and cannot call writers. Successful state changes persist before the caller receives the response; failed changes do not persist. The runtime may re-execute the body during retries or development effect validation. | Put the one-instance business rule inside the writer. Choose the correct state boundary and ID. Perform Reboot state work only, and schedule a workflow for every call that leaves Reboot. |
| **Transaction** | Coordinates reads and changes across several Reboot state instances as a distributed ACID transaction. Included changes commit or roll back together. Other RPCs cannot mutate the involved states until the transaction completes. May call readers, writers, and transactions. The runtime may retry the body internally. | Identify the changes that must commit together. Perform Reboot state work only, and schedule a workflow for every outside call. Keep the transaction bounded and test contention under expected load. |
| **Workflow** | Runs asynchronously without holding a state-instance lock across the full process. Retries from the beginning until completion or a declared abort. Reuses completed operations according to documented idempotency and memoization scopes. Intermediate state may be visible. | Model visible progress and terminal states. Set deliberate idempotency scopes. Define the retry contract for every outside call. Account for partial progress and unknown external results. |
| **UI method** | Declares the React component opened by a Reboot AI Chat App. Has no backend servicer implementation. | Build the component and connect it to the appropriate backend methods. Use this method kind only for an AI Chat App. |

## Supporting contracts

| Mechanism | Runtime contract | Application or operator responsibility |
| --- | --- | --- |
| **State instance** | Persists state under a stable state ID. Uses the instance as the unit on which writers execute serially. | Map IDs consistently to business objects. Choose boundaries that preserve the rule without creating unnecessary contention. |
| **Scheduled task** | A task scheduled by a writer or transaction is created only after the enclosing method succeeds. It runs separately, and the scheduling caller cannot wait for its result. | Choose the task's method contract. Make its outside effects safe under the documented retry behavior. Store any progress the product or operator must inspect. |
| **Workflow `until`** | Re-evaluates a condition reactively while it returns the literal `False`, then memoizes the first other result. Values such as `0.0` and `None` resolve the wait. | Return the literal `False` while waiting. Write a deterministic condition and plan for the current implementation, which does not suspend the waiting task. |
| **Request identity** | Reuses a recorded result when a repeated call carries an idempotency key within the supported scope. React-generated calls use idempotency keys by default. | Supply and preserve keys for manual retries and other clients. Define the logical operation each key represents. |
| **External side effect** | Can isolate the effect in a task and apply the selected at-least-once or at-most-once behavior. Development effect validation can reveal some unsafe repeated effects. | Use an external idempotency key when the provider supports one. Choose between duplicate risk and missed-effect uncertainty when it does not. Record pending, confirmed, and unknown outcomes in Reboot state. |
| **Deployment** | Runs according to the chosen deployment. `rbt serve` is a single-machine deployment. Reboot Cloud adds automatic partitioning, horizontal scaling, regional replication, and its documented failover behavior. | For self-hosting, supply persistent storage and its recovery properties. For either option, confirm the required RPO, RTO, acknowledged-write behavior, backup procedure, and network-partition contract. |

## Claim boundaries

The current contract supports these scoped statements:

- Writers are serial and atomic per state instance.
- Transactions provide distributed ACID behavior for their included Reboot state changes.
- Workflows retry and reuse completed operations within documented scopes.
- Reboot can persist its own record of an outside call; the outside service controls its own effect.

The contract does not establish universal exactly-once execution, a specific transaction commit protocol, global deadlock freedom, a complete transaction-contention policy, or a complete acknowledged-write contract during every infrastructure fault. Treat any of those properties as a production question until the Reboot team supplies a publishable guarantee.
