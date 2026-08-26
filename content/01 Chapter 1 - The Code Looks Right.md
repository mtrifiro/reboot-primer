---
title: "The Code Looks Right"
aliases:
  - "01 Chapter 1 - The Code Looked Right"
created: 2026-08-26
kind: book-chapter
status: draft
chapter: 1
book: "[[Proposed Mini-Book Outline - How Reboot Works]]"
claim_ledger: "[[Technical Claim Ledger - How Reboot Works]]"
merged_from:
  - "[[-Introduction - The Code Looked Right]]"
  - "[[Chapter 1 - Agents Need a Target]]"
supersedes: "[[_Archive/01 Chapter 1 - The Code Looked Right]]"
merge_note: Folds the Introduction into Chapter 1 and removes the three-way overlap with the Foreword. Retitled to clear the title collision with the Foreword, which is unchanged.
revision_note: Present-tense pass over "[[01 Chapter 1 - The Code Looked Right]]". Content unchanged apart from tense and the sentence repairs the tense change required. Title moved to present tense with the prose; revert to "The Code Looked Right" if the book's title list should stay fixed.
prev_section: "[[00 Foreword - Agents Need a Target]]"
next_chapter: "[[02 Chapter 2 - State Types Hold Data and Rules|State Types Hold Data and Rules]]"
revised: 2026-08-26
revision_of: "[[_Archive/01 Chapter 1 - The Code Looked Right]]"
source_folder: "[[_Sources]]"
primary_sources:
  - "[[8. 🟢 The Locally Correct Globally Wrong Angle (Plain-Language Edition) 1]]"
  - "[[15. 🟢 Agents Need a Target 1]]"
  - "[[25. ⭐️ The Agents Need a Target Angle 1]]"
  - "[[🟢 The Fewer Questions Angle (Voice Pass) 1]]"
  - "[[19. 🟢  The Bottleneck 1]]"
official_sources:
  - https://docs.reboot.dev/learn_more/define/overview/
  - https://docs.reboot.dev/learn_more/define/methods/
  - https://docs.reboot.dev/learn_more/implement/writers/
audience: Developers, technical founders, and investors with basic backend familiarity
artifact: book-chapter
register: explanatory
topic:
  - product-technical
  - agentic-engineering
  - trust-gap
  - correctness-runtime
canon: derived
maturity: draft
strategic: p1
reuse: high
---

![[01-the-code-looked-right.jpg]]

The ticketing app has one seat left.

Two buyers open the event page, see the same available seat, and press **Buy** within the same moment. The backend receives two requests. Each request runs code like this:

```python
seat = load_seat("A-14")

if seat.buyer_id is not None:
    raise SeatAlreadySold()

charge_card(request.payment)
seat.buyer_id = request.buyer_id
save_seat(seat)

return PurchaseConfirmed()
```

Read in order, the code makes sense. It loads the seat, checks availability, charges the buyer, records the sale, and returns a confirmation. An agent can generate it from a short product requirement. A reviewer can approve every line. The problem appears when both requests run together.

Request A loads A-14 and sees an empty `buyer_id`. Before A saves its change, request B loads the same seat and sees the same empty field. Both requests pass the availability check. Both cards are charged. A records the first buyer. B then records the second buyer over the first. The database ends with a single owner, two people hold confirmations, and two cards carry a charge.

No line performs an invalid operation. The read returns the current value when it runs, the condition evaluates that value correctly, and each write stores the buyer it receives. The bug lives in the interval between the read and the write, where another request can change the same state.

**Locally correct, globally wrong** names this outcome: code that is correct when read alone, inside a running system that violates the business rule. The rule concerns several operations across time, so line-by-line correctness cannot preserve it.

## The hidden program

The visible function is only part of the ticket purchase. What it actually does depends on decisions made elsewhere:

- Whether concurrent requests can read the same version of the seat
- Whether the check and the update share one atomic boundary
- Whether a lost response causes the caller to repeat the charge
- Whether assigning the seat and creating the order commit together
- Whether completed work survives a process crash
- Whether the payment provider recognizes a repeated request

Those decisions live outside the function, and some of them are defaults nobody selects for this purchase rule. The function contains no account of them, yet they determine what it does in production.

Tests often preserve the same blind spot. A test creates an available seat, submits one purchase, and confirms that the seat now has a buyer. The test passes because it runs the sequence the code is written to handle. The broken sequence requires two requests to overlap at a particular point.

A better test can reproduce the race. A careful reviewer can request a transaction. A production incident can lead to a new retry guard. Each intervention repairs one path after someone identifies the missing system-wide condition.

The same questions return as the purchase grows. Creating an order alongside the seat assignment raises a transaction question. Charging a card raises a retry question and an external idempotency question. Sending a receipt raises a question about what survives a crash between the charge and the email. Waiting for refund approval raises a question about how a process resumes hours later.

Agent-written code widens this trust gap. Agents make it inexpensive to produce functions, endpoints, data models, and integrations. Understanding how all of them interact under concurrency and interruption still requires a model of the whole running system, and the amount of plausible code grows faster than confidence in the combined behavior.

An application in this condition is **almost right**: it compiles, it deploys, and its ordinary tests pass, and weeks later a timing condition missing from the prompt and the review produces an outcome the business cannot accept.

## Conventional backends leave the contract implicit

A conventional backend spreads its behavior across several layers. The route parses a request and a service function applies the business rule. An object-relational mapper generates the queries, and the database supplies isolation and persistence. A queue or workflow system handles background work, while client and server libraries contribute timeouts and retry policies.

The program's real contract is the combination of those layers, and much of it stays implicit in the code an agent sees.

A transaction block says that several database operations belong together. How it behaves still depends on the database's isolation level and on what the caller does when the transaction fails. A retry wrapper says that an operation may run again. Whether that is safe still depends on whether the operation, and every outside service it calls, can recognize a repeated request.

Defaults fill any gap, and they may be reasonable for ordinary use and wrong for this particular purchase rule. They also sit outside the function under review, which makes the dependency easy to miss.

So reading the purchase function closely does not settle the question it raises. The contract that decides whether two buyers can both hold A-14 is assembled from configuration the function never mentions.

## More context helps without changing ownership

More instruction improves the generated code without moving the responsibility. An architecture note, a longer prompt, a concurrency checklist, and a review pass by a second agent all help, and they remain useful with Reboot because an agent still needs business context to implement an application. They also leave the application responsible for coordinating every operation correctly. Each new endpoint introduces another place to choose a transaction boundary, a retry policy, a lock, and a recovery path, and the reviewer verifies those choices individually and then verifies how they interact.

Written guidance has a second limit. It can tell the agent what it should do while the programming interface still permits every unsafe alternative. A prompt can require that the seat check and the seat update be atomic. An ordinary data-access layer will still let the agent put the read outside the transaction. A checklist can require idempotency, and an HTTP client will still issue a repeated charge without a stable key.

A narrower target changes the set of programs the agent can express through the ordinary interface. A Reboot writer receives exclusive, atomic access to one state instance. A writer cannot call another writer. A transaction carries changes that span instances. A workflow carries work that spans time without holding a writer lock. Those restrictions belong to the programming model rather than to advice attached to it, which is what makes the unsafe version of the seat purchase hard to write **by construction**. Review still matters, and it begins from declared capabilities rather than from a reconstruction of the execution contract out of scattered code.

## Reboot makes the target explicit

The framework asks the builder to declare two things up front:

- **State types** describe the durable things the application keeps.
- **Qualified methods** describe the operations allowed to act on that state.

The qualification is part of the API rather than a comment on it. Applied to the ticketing app, each kind answers one of the questions the purchase function leaves open:

- A **reader** observes seat state without changing it.
- A **writer** changes one seat, with exclusive and atomic access to that instance. The availability check and the buyer assignment run inside one writer, so one request finishes its change before the next request reads the seat. The second buyer sees a sold seat and gets the correct error.
- A **transaction** coordinates changes across several instances, which is what assigning the seat and creating the order require.
- A **workflow** carries longer work through retries and interruption, which is what waiting for refund approval requires.
- For an AI Chat App, a **UI method** declares the React interface presented inside the conversation.

These declarations give the runtime what it needs to enforce call permissions and execution rules. They also give the agent a bounded implementation task. Implementing `Seat.buy`, the agent receives the state for one seat and the writer capabilities attached to that method. It does not choose a database isolation level or build a lock around the seat.

The target stays large enough to express the product. The method body decides whether the seat may be sold, which buyer ID to record, and which error to return. The state-type design decides whether one instance represents a seat, an event, or some other business object. Those decisions require application knowledge, and they stay visible for review.

Reboot is the framework: it supplies this programming model, the generated interfaces, and the operating tools. The runtime is the component inside the framework that executes the declared methods and enforces the guarantees attached to each kind. This book keeps the two terms separate because the framework defines the target while the runtime carries out part of its contract.

## The target reduces the review surface

A reviewer approaching the ticketing app can start with its declarations. `Seat` owns the availability rule, and its method list shows everything allowed to change it. Checkout spans `Seat` and `Order`, so it appears as a transaction rather than as two writes the reviewer has to correlate by hand. The refund path exposes intermediate progress, so it appears as a workflow. Which calls each context may make is fixed by the method kind.

None of that proves the business logic is correct. An agent can still use the wrong price, omit an authorization check, or model assigned seats with an unsuitable state boundary. What the declarations do is make the coordination model easy to inspect and narrow the choices available inside each method.

This changes where expert attention goes. Reviewers spend less time hunting for hand-built locking and retry code, and more on the decisions that belong to the product: the state boundaries, the method kind chosen for each rule, the authorization conditions, and the contracts with outside systems.

The chapters ahead take those declarations in order: the state types the app keeps, the boundaries that determine which operations wait, the method kinds that carry execution contracts, the rules for changes that span several instances, and the records that let long work resume after an interruption.

For the ticketing app, the work starts by describing the product to an agent and reviewing the state model it proposes. Appendix B follows that build through implementation, tests, and inspection. The next section examines the state types behind the design.
