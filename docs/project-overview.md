# Project overview

**HumanityLink assembles help from several organizations into one complete plan when no single partner can meet a need alone.**

## Problem

A rural school wants to teach computing to 100 students. A company in Taipei has used laptops. Students in Boston can teach online. A local group has a classroom. Each offer is useless alone, and nobody's job is to join them. Donation sites match one giver with one receiver. [market.md](market.md) has the numbers and sources.

## People

| Who | What they need |
| --- | --- |
| Local organization with a need | A complete plan, not a list of offers |
| Company, group or person with something to give | See exactly which piece they fill, and answer in one tap |
| Program coordinator | Know what is missing, what could fail and who else could step in |

## What the product does

1. **See the need.** Open one, or write your own in a sentence and confirm what was read. It is a puzzle with empty pieces.
2. **Assemble.** The swarm fills pieces with offers from different countries, and finds **hidden pieces** nobody asked for: plug adapters for donated laptops, an interpreter for a remote teacher, a class time that is daytime in both places.
3. **Review.** Another agent rejects plans that look complete but would fail, or that take help from a more urgent need.
4. **Confirm.** Each partner opens a link, sees only their piece and accepts or declines.
5. **Follow through.** If a partner drops out, their pieces are replanned and confirmed partners stay.

Three featured stories: a school without computers, a low-income family that needs a computer and training, an older person who needs help at home. The first is international. The other two are local and show that nearby help is preferred when it fits. One more need, a study group in Bogotá, starts with its laptops missing on purpose, so a visitor can finish a plan by offering them.

## The idea that sets it apart

**Matching finds a partner. HumanityLink builds a team.** It works out what else has to be true for the help to work, then finds that too.

It differs from CivicBridge, the team's WAICY project, which matches one volunteer with one activity. No code is shared.

## Scope

| Must work for the submission | Only if time remains | Out of scope |
| --- | --- | --- |
| Globe, three stories and 18 needs, 113 offers, multi-partner solver, hidden pieces, fairness review, partner links, drop-out replanning, asking for and offering help in free text, experiment, English and Traditional Chinese | Language model reading of needs and offers, on-device multilingual matching, Hermes board sync | Real organizations, payments, contacting anyone, accounts, medical advice, personal data |

## Acceptance

- A first-time visitor opens a need, sees the puzzle complete with partners from several countries, removes one and watches it repair itself, all within 90 seconds and without reading a paragraph.
- Adding or removing an offer changes plans by calculation. No scripted results.
- No plan shown as complete breaks a hard limit: quantity, date, place, language, power and connection. Property tests check this. An offer is never promised twice.
- The app passes axe with no violations at 390, 768 and 1440 px, in both languages, and works by keyboard. The globe has a list equivalent.
- `lint`, `typecheck`, `test` and `build` pass. Playwright covers the main flow, including a partner reply in a separate browser context.
