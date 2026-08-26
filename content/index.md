---
title: "Reboot Primer"
created: 2026-08-26
---

AI agents write working code quickly when the assignment is clear. They have a harder time with the decisions that sit outside the function in front of them: where durable state lives, how concurrent requests interact, which changes commit together, what happens after a crash, and how repeated calls are recognized. Those decisions are spread across application code, database configuration, retry libraries, queues, and deployment infrastructure. An agent can get every local part right while the assembled system mishandles an interaction among them. Reboot calls this **locally correct, globally wrong**.

Reboot is a framework for building distributed applications. Inside it, a runtime enforces persistence, concurrency control, transactions, retries, and workflow replay, so each application stops reimplementing those rules in every path that needs them. This primer explains how that works, and what it still leaves to you.

Written for developers, technical founders, and investors with basic backend familiarity.

## Contents

- [[00 Foreword - Agents Need a Target|Foreword: Agents Need a Target]]
- [[01 Chapter 1 - The Code Looked Right|Chapter 1: The Code Looked Right]]
- [[02 Chapter 2 - Building an App With an Agent|Chapter 2: Building an App With an Agent]]
- [[03 Chapter 3 - State Types Hold Data and Rules Together|Chapter 3: State Types Hold Data and Rules Together]]
- [[04 Chapter 4 - Boundaries Decide Who Waits|Chapter 4: Boundaries Decide Who Waits]]
- [[05 Chapter 5 - Method Kinds Carry the Contract|Chapter 5: Method Kinds Carry the Contract]]
- [[06 Chapter 6 - Races and Deadlocks|Chapter 6: Races and Deadlocks]]
- [[07 Chapter 7 - Work Survives Interruption|Chapter 7: Work Survives Interruption]]
- [[08 Chapter 8 - What the Framework Leaves to You|Chapter 8: What the Framework Leaves to You]]

## Reference

- [[09 Glossary|Glossary]]
- [[10 Appendix A - Runtime Contract|Appendix A: One-Page Runtime Contract]]

The Reboot documentation is at [docs.reboot.dev](https://docs.reboot.dev/).
