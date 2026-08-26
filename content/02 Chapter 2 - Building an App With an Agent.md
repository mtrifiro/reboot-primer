---
title: "Chapter 2: Building an App With an Agent"
created: 2026-08-26
kind: book-chapter
status: draft
chapter: 2
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
merged_from:
  - "[[Chapter 8 - Building With an Agent and the Skills 1]]"
  - "[[x Appendix - Reboot Skills 1]]"
supersedes:
  - "[[Chapter 8 - Building With an Agent and the Skills 1]]"
  - "[[x Appendix - Reboot Skills 1]]"
merge_note: Moves the practical agent-building workflow directly after the problem chapter and removes the duplicate skills appendix from the new chapter chain.
previous_chapter: "[[01 Chapter 1 - The Code Looked Right]]"
next_chapter: "[[03 Chapter 3 - State Types Hold Data and Rules Together]]"
source_app: https://github.com/mtrifiro/reboot-ticketing
source_folder: "[[_Reboot Skills]]"
primary_sources:
  - "[[_Sources/_Reboot Skills/app/SKILL]]"
  - "[[_Sources/_Reboot Skills/python/SKILL]]"
  - "[[_Sources/_Reboot Skills/chat-app/SKILL]]"
  - "[[_Sources/_Reboot Skills/web-app/SKILL]]"
  - "[[_Sources/_Reboot Skills/run/SKILL]]"
  - "[[_Sources/_Reboot Skills/inspect/SKILL]]"
  - "[[_Sources/_Reboot Skills/deploy/SKILL]]"
  - "[[_Sources/_Reboot Skills/upgrade/SKILL]]"
audience: Developers using coding agents to build and operate Reboot applications
artifact: book-chapter
register: explanatory
topic:
  - product-technical
  - agentic-engineering
  - skills
  - developer-workflow
canon: derived
maturity: draft
strategic: p1
reuse: high
---
![[high-level-description-a-warm-minimal-is_ci1CcqfbVq6a-uPQcCmnSg_rDVbgCSkQWWBT_NtqVo9FQ.jpg]]
# Chapter 2: Building an app with an agent

Building a Reboot application with a coding agent follows a defined procedure. You describe the product, review the proposed state model and rules, and let the agent handle the framework mechanics. Reboot Skills bring the framework contracts into the session when the agent needs them. The runtime enforces the execution rules declared in the application, while you decide what the application must do.

The ticketing application used throughout this book came from that procedure. Its `Seat`, `Cart`, `Event`, `Order`, and `User` state types record where the skills guided the agent and where the builder had to make a product decision.

## Skills bring the framework into the session

A coding agent cannot safely reconstruct Reboot's contracts from training data or generated files. A plausible implementation can use the wrong context type, put an outside call inside a transaction, or misunderstand which value keeps a workflow waiting. Each error can compile and pass an early test.

Reboot Skills package instructions with reference documents for the contracts the agent must follow. The instructions tell the agent which reference to read before it writes the code that depends on that contract. The skill suite has eight entry points:

| Skill | Responsibility |
| --- | --- |
| **`app`** | Routes a new application request to the chat-app path, the web-app path, or both. |
| **`python`** | Defines the backend model: APIs, state types, methods, Servicers, authorization, tests, and project lifecycle. |
| **`chat-app`** | Adds MCP tools, embedded React interfaces, OAuth identity, and example prompts for chat hosts. |
| **`web-app`** | Adds a React application with browser authentication, routes, and generated Reboot client hooks. |
| **`run`** | Starts an existing application locally with its dependencies, secrets, backend, and frontend. |
| **`inspect`** | Reads the state types, state IDs, and stored state of a running application. |
| **`deploy`** | Deploys the backend and publishes a standalone web frontend when the application has one. |
| **`upgrade`** | Applies release migrations and moves the application to the Reboot version shipped with the installed plugin. |

The agent loads the references as it works. Generated bindings and installed packages remain outputs or implementation details; they do not replace the documented interface, and the agent does not edit generated files by hand.

## Start with the product description

Invoke `reboot:app` with a plain-language description:

```text
reboot:app Build a web app where a team can assign and track support tickets.
```

The description must identify where people will use the application. "A tool I can use from Claude" selects a chat app. "A website where users sign up" selects a web app. A request can select both surfaces and share one backend between them.

"Build a ticketing app" leaves the front door open. The `app` skill stops and asks whether the application belongs in a chat host, a browser, or both. That answer determines scaffolding, authentication, and how users reach the interface. The skill asks before it creates files because changing the answer later can require a different frontend and identity flow.

A dual-surface application uses one set of state types and Servicers. The chat surface exposes MCP tools and embedded interfaces. The web surface exposes browser routes. Both reach the same durable state.

## Review the design before the agent writes code

The build skills require a design before implementation. The design names each state type, its fields and ID, the method kind used for every operation, the authorization rules, and the user-facing surface. A chat app also lists its MCP tools and embedded interfaces. A web app lists its routes and the backend methods each page calls.

For the ticketing application, the agent proposed five durable types: `Seat`, `Cart`, `Event`, `Order`, and `User`. It placed the available-to-held-to-sold rule on each seat. It used transactions for add-to-cart and checkout, a scheduled workflow for hold expiry, and a longer workflow for refund approval.

That proposal gave the builder concrete decisions to review. One seat per state instance allowed unrelated seats to accept writes independently. The cart owned the buyer's current selection. Checkout changed the cart, seats, event, and order together. A refund waited for a manager and used a stable idempotency key when it called the payment provider.

The later technical choices follow from the same design:

1. **Durable entities receive state types.** A person, document, task, or account that users create and find over time normally has its own state type and state ID.
2. **Each business rule has an owner.** The chosen state instance determines which calls receive serialized writer access.
3. **Each operation declares a method kind.** Readers observe one instance. Writers change one instance atomically. Transactions coordinate several instances. Workflows carry work through waits, retries, and outside calls.
4. **Authorization stays in the design.** OAuth identity and Servicer authorizers determine which callers can reach durable state.

The builder reviews the nouns and rules while the agent handles signatures, generated clients, and context types. A wrong business decision remains wrong when the framework enforces it perfectly, so the design has to state those decisions before they become persisted data.

## The agent builds in stages

Once the builder accepts the design, the agent defines the API under `api/`. A state type combines durable state with declared methods. Each method declaration fixes the context type its Servicer receives: a writer uses a `WriterContext`, a transaction uses a `TransactionContext`, and a workflow uses a `WorkflowContext`.

The agent runs `rbt generate` after changing the API and implements the generated Servicer base classes. It connects the selected frontend after the backend contract exists. A chat app exposes ordinary Reboot methods through `mcp=Tool()` and declares embedded React interfaces with `UI()`. A web app creates browser routes and calls the same backend through generated TypeScript hooks.

The references limit what the agent can safely improvise. The transaction reference keeps payment calls outside atomic state changes because a card processor cannot join the Reboot transaction. The scheduling reference establishes that an expiry task created inside a transaction persists only when that transaction commits. The workflow reference supplies the scopes used for retried Reboot calls and outside effects.

The framework still allows application-specific code. The agent writes the rule that rejects a hold on a sold seat, the duration of a cart hold, and the condition that approves a refund. The skill gives that code a declared execution contract.

## Tests attach the build to user stories

The skills require a backend test for each user-facing story before handoff. These tests run through the real runtime and RPC stack. The ticketing application tests that:

- A buyer can hold an available seat, and a second buyer cannot hold the same seat.
- Checkout converts the held seats into one order and empties the cart.
- Hold expiry frees the seat in both `Seat` and the event's seat map.
- Late expiry cannot release a seat that checkout already sold.
- A refund remains pending until a manager approves it, then calls the provider with a deterministic idempotency key.

The race test proves that exactly one buyer wins a contested seat. The late-expiry test proves that a scheduled task cannot claw back a completed purchase. These tests state the product rules in a form the agent and reviewer can check.

The agent also runs static checks such as `mypy` and builds the selected frontend. Those checks catch mismatched context types, wrong field names, and incorrect arguments. The user-story tests catch code that type-checks while producing the wrong state.

## Run the application and inspect its state

The `run` skill finds the project through `.rbtrc`, installs missing dependencies, collects required environment variables, and starts the backend and selected frontend. A chat app opens its connection setup. A web app supplies the local browser URL.

When behavior is wrong, `rbt inspect` shows the persisted state behind the screen:

```sh
rbt inspect type list --application-url=<url>
rbt inspect state list --type=<full.Type.Name> --application-url=<url>
rbt inspect state get --type=<full.Type.Name> --id=<state-id> \
  --application-url=<url>
```

The usual sequence lists registered types, lists the IDs for one type, and prints one state instance as JSON. The commands are read-only.

The ticketing build exposed an almost-right workflow this way. The refund workflow used an `until` block whose pending branch returned `0.0`. The reference described the block as waiting on a truthy result, so the implementation looked plausible. The installed runtime waited only when the block returned the literal value `False`. A refund advanced before approval and recorded a zero-dollar refund.

The order state showed `refunded` while its approval flag remained false. The agent checked the installed framework source, changed the sentinel to `False`, and strengthened the test. The revised test had to observe `refund_pending` with no provider call before approval. Inspection found the wrong contract, and the test keeps the same belief from returning.

## Deploy and upgrade through the same procedure

The `deploy` skill checks production identity, method authorization, required secrets, and frontend configuration before it publishes the application. It deploys the backend to Reboot Cloud. For a standalone web app, it also builds the frontend against the deployed backend, publishes it, and adds the browser origin to `Application(allowed_origins=[...])`.

The `upgrade` skill keeps the plugin, command-line tools, and application version in one contract. It reads each required migration before changing version pins, presents the plan for approval, applies code changes, regenerates bindings, and runs the tests. A version mismatch blocks the application rather than letting old generated code run against a different framework contract.

## The builder owns the product decisions

The agent owns the framework mechanics under the direction of the skills. The builder decides where the application lives, which facts must change together, how long a cart hold lasts, who may approve a refund, and what a user sees after a hold expires. Each decision becomes a field, boundary, guard, duration, authorization rule, or test.

For every user-facing rule, identify the state instance that owns it, the method kind that enforces it, the caller allowed to invoke it, and the test that proves the result. Then identify the stored state that `rbt inspect` would show if the implementation were wrong. Those answers give the agent a target the framework can enforce by construction.
