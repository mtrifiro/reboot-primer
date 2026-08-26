---
title: "Foreword: Agents Need a Target"
created: 2026-08-25
kind: book-foreword
status: draft
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
revised: 2026-08-26
revision_of: "[[_Archive/Book/00 Foreword - Agents Need a Target]]"
supersedes: "[[_Archive/Book/00 Foreword - Agents Need a Target]]"
source_folder: "[[_Sources]]"
primary_source: "[[25. ⭐️ The Agents Need a Target Angle 1]]"
next_section: "[[01 Chapter 1 - The Code Looked Right]]"
audience: Developers, technical founders, and investors with basic backend familiarity
artifact: foreword
topic:
  - product-technical
  - agentic-engineering
  - correctness-runtime
canon: derived
maturity: draft
strategic: p1
reuse: high
---
![[remove-settie_TWp7sJ-xUteteMlRwq64Zw_ndBZzZNUSXa1w7gXrf8U4Q_cover_4k.jpg]]
# Foreword: Agents need a target

AI agents are already useful programmers. Give an agent a clear interface, a defined input, and an expected result, and it can produce working code with remarkable speed. It can implement a function, follow an established pattern, connect an API, and fill in the ordinary business logic that makes an application useful.

The difficulty grows when the assignment includes decisions that reach beyond the code in front of it.

## The decisions that live outside the code 

A production backend must decide where durable state lives, how concurrent requests interact, which changes commit together, what happens after a crash, and how repeated calls are recognized. It must also coordinate with payment processors, email services, databases, and other systems whose guarantees differ from its own.

Those decisions rarely appear in one interface. They are distributed across application code, database configuration, transaction helpers, retry libraries, queues, and deployment infrastructure. An agent can generate each local part correctly while the combined system mishandles an interaction among them. Reboot calls this **locally correct, globally wrong**.

## The trust gap 

This problem creates a trust gap. The amount of code a team can produce increases. The amount of system-wide behavior a reviewer must understand increases with it. A function may compile, pass its tests, and behave correctly in ordinary use, then break when two requests overlap or a network response disappears. The code was almost right, which makes the defect hard to see before production.

The usual response is to improve the agent's instructions. Teams add architecture documents, longer prompts, concurrency checklists, testing requirements, and model-based review. These practices help, and they remain valuable. They also leave each application responsible for implementing the same coordination rules correctly in every relevant path.

## Durable state types and qualified methods 

Reboot takes a different approach: give the agent a smaller, stricter target.

That target consists of durable state types and qualified methods. A state type declares what the application keeps. A method declares what kind of operation it performs. Readers observe state. Writers change one state instance with exclusive, atomic access. Transactions coordinate changes across several instances. Workflows carry longer operations through retries and interruption. For AI Chat Apps, UI methods declare the React interface presented inside the conversation.

These declarations form the programming surface the agent writes against. They tell the framework enough about the operation for its runtime to enforce the corresponding execution rules. The agent implements the product behavior inside those boundaries instead of rebuilding persistence, concurrency control, transaction handling, and workflow replay around each feature.

Reboot is the framework. The runtime is the execution component inside the framework. The framework supplies the programming model and tools; the runtime persists state and carries out the documented guarantees. That distinction will matter throughout this book because the interface and its execution machinery perform different jobs.

## Code review starts with the state types 

The narrower target also changes code review. A reviewer can begin with the state types and method kinds, then ask a concrete set of questions. Which durable object owns this rule? Which methods may change it? Does one operation span several objects? Does a process expose intermediate progress? Where does the application cross into an outside system?

Those questions expose the architecture before the reviewer examines every implementation detail. The framework restricts certain unsafe call patterns by construction, so reviewers can focus more of their attention on the decisions that remain with the builder.

## What the builder still decides 

Important decisions do remain. Reboot cannot determine the correct refund policy, authorization rule, price, or state boundary. It cannot make an outside payment service honor an idempotency key that the service does not support. The builder still chooses the business behavior and the production requirements. The framework gives those choices an explicit place to live and supplies execution rules around them.

This is the central idea behind how Reboot works. Agent-written applications become easier to trust when the agent receives an interface designed for the work it performs well, while the runtime owns repeated system-wide coordination mechanisms. The application expresses what should happen. The framework defines how that expression is organized. The runtime controls how concurrent and interrupted execution proceeds within its contract.