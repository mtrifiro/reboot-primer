# Reboot Primer

**Read it here: https://mtrifiro.github.io/reboot-primer/**

A short book on how the Reboot framework works, in eight chapters, for developers
who write backend code and for the agents writing it alongside them. It covers
durable state types, method kinds, boundaries, races and deadlocks, and what the
framework leaves to the builder.

## Contents

| | |
| --- | --- |
| Foreword | [Agents Need a Target](https://mtrifiro.github.io/reboot-primer/00-Foreword---Agents-Need-a-Target) |
| Chapter 1 | [The Code Looked Right](https://mtrifiro.github.io/reboot-primer/01-Chapter-1---The-Code-Looked-Right) |
| Chapter 2 | [Building an App With an Agent](https://mtrifiro.github.io/reboot-primer/02-Chapter-2---Building-an-App-With-an-Agent) |
| Chapter 3 | [State Types Hold Data and Rules Together](https://mtrifiro.github.io/reboot-primer/03-Chapter-3---State-Types-Hold-Data-and-Rules-Together) |
| Chapter 4 | [Boundaries Decide Who Waits](https://mtrifiro.github.io/reboot-primer/04-Chapter-4---Boundaries-Decide-Who-Waits) |
| Chapter 5 | [Method Kinds Carry the Contract](https://mtrifiro.github.io/reboot-primer/05-Chapter-5---Method-Kinds-Carry-the-Contract) |
| Chapter 6 | [Races and Deadlocks](https://mtrifiro.github.io/reboot-primer/06-Chapter-6---Races-and-Deadlocks) |
| Chapter 7 | [Work Survives Interruption](https://mtrifiro.github.io/reboot-primer/07-Chapter-7---Work-Survives-Interruption) |
| Chapter 8 | [What the Framework Leaves to You](https://mtrifiro.github.io/reboot-primer/08-Chapter-8---What-the-Framework-Leaves-to-You) |
| Reference | [Glossary](https://mtrifiro.github.io/reboot-primer/09-Glossary) and [Runtime Contract](https://mtrifiro.github.io/reboot-primer/10-Appendix-A---Runtime-Contract) |

Reboot's own documentation is at https://docs.reboot.dev/.

## How this repo works

The book is written in a private Obsidian vault, which is the source of truth and
is never pushed anywhere. `sync-vault.sh` mirrors one folder of that vault into
`content/`, and that copy is committed so the GitHub Actions runner, which cannot
reach the vault, can build the site.

```bash
git pull
./sync-vault.sh
git add -A && git commit -m "Update" && git push
```

Pushing to `main` triggers `.github/workflows/deploy.yml`, which builds with
Quartz and deploys to GitHub Pages. Nothing syncs on its own.

`content/index.md` is the one file the vault does not own. It lives here, and the
sync script protects it from deletion.

To preview locally:

```bash
npm ci
npx quartz build --serve   # http://localhost:8080
```

## Credits

The site generator is [Quartz](https://quartz.jzhao.xyz/) v4.5.2 by Jacky Zhao,
used under the MIT license in `LICENSE.txt`. The `v4` branch holds the unmodified
upstream baseline, so `git diff v4 main` shows every change made here.

The writing is not covered by that license.
