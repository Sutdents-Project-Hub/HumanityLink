# HumanityLink: Finds the Missing Pieces Before Help Fails

Donated laptops fail when the plug doesn't fit. HumanityLink helps nonprofit coordinators catch the gaps nobody asked about and joins several partners' offers into one plan that passes every check.

**GenHacks 2026** · Open

[Demo film · 2:24](genhacks/video/Demo.mp4) · [English captions](genhacks/video/Demo.srt) · [Narration](genhacks/video/Narration.m4a) · [Technical report](genhacks/Technical_Report.pdf)

## Inspiration

A school in Zimbabwe received at least 100 computers around 2014. In 2022 they were still unused. The school had no electricity ([Business Times](https://businesstimes.co.zw/mugabe-computers-lying-idle/)). In The Gambia, more than 20 donated oxygen concentrators had the wrong voltage and frequency. Within weeks none was in use ([Bulletin of the WHO](https://pmc.ncbi.nlm.nih.gov/articles/PMC2647344/)).

We started with a question a coordinator could ask before a shipment leaves. If everything on the list arrives, can the class actually begin?

## What it does

HumanityLink turns a need into a puzzle, finds the pieces nobody asked for, and joins offers from several partners into one checked plan. In the demo, a school near Mzuzu, Malawi, wants a computer class for 100 students.

1. **See how it gets solved.** The school asks for laptops, a teacher and a room. A planner fills all three and the plan looks done.
2. **Watch it get sent back.** A reviewer finds 8 problems: the plugs do not fit, the older chargers only take 100–120 V, the teacher and students share no language.
3. **See the gaps filled.** The planner adds 8 pieces nobody asked for, such as plug adapters, an interpreter and a vetted local adult. That makes 11 pieces from 8 partners.
4. **Ask the partners.** Each invitation opens a view of that partner's part.
5. **Press "Someone dropped out".** Remove the teacher in Boston. Toronto steps in, and nobody else changes.

You can also ask in your own words, and the page marks the words it used. It works in English and Traditional Chinese, on a phone, with no account.

The example uses fictional partners, offers and replies. Nobody is contacted. Plug types, voltages and country indicators come from real sources.

## How we built it

One static web app in React, TypeScript and Vite. No database, no accounts.

**Planning and review.** A Web Worker expands dependencies such as voltage compatibility and local receipt of shipments. A branch-and-bound solver picks partners under a fixed step limit. A separate reviewer checks the raw data and returns specific objections. The planner gets up to five tries.

**Reading a request.** The optional reader must quote the words behind each value. Rules check the same text and ask for clarification when interpretations differ. Only the planner selects partners.

## Challenges we ran into

- **A missing time check.** Requiring a usable class hour before the deadline reduced the number of needs we met from 396 to 387.
- **Reading without guessing.** "5 laptops, and another 3" could mean 5, 3 or 8. We ask the coordinator to resolve ambiguous counts before the planner uses them.
- **A model that invents.** A review showed that a made-up model answer could turn a number of people into a number of laptops. Now every quote is judged inside its full sentence.

## Accomplishments that we're proud of

A separate checker evaluated 568 needs across 200 generated test scenarios.

- For each requested item, the baseline picked the nearest offer covering it in full, or the nearest offer if none could. Of 486 apparently complete plans, only 151 worked. About **7 in 10 would have failed**.
- HumanityLink fully met **1.94 needs per world, against 0.76** for nearest match. No other method met more needs in any world.
- On 32 small worlds it completed as many needs as an exhaustive search.
- After a partner dropped out, it completed 85 of 253 affected plans again.

The checker uses our own rules, which favours a method that knows them.

## What we learned

A class needs an hour when the school is open, the teacher is free and the equipment is ready. Adding that check cost us nine successes. It also gave a coordinator a reason to trust a green check mark.

We kept the language model optional. On 28 new requests we wrote, the rules alone got 20 cards fully right. With the model available they got 21, with 23 model calls. A ten-year trial in 531 Peruvian schools also cautioned us against equating access to laptops with better grades. We measure whether a class can run.

## What's next

- **Deploy it.** The hosting config is not verified live.
- **Real partners need real checks.** We have not interviewed a coordinator yet. Real use needs identity checks and safeguarding by a local organization, and readers tested on messages we did not write.
- **Extend the checks** to frequency, customs, repairs and shipping time.

## Tools and sources

| Tool, model or source | What it was used for |
| --- | --- |
| Claude Code, OpenAI Codex | Development of most of the code, tests, interface and documentation |
| OpenAI Responses API, `gpt-6-luna` | Optional, in the product: reads one typed request or offer. Code checks it, a person confirms it. Without a key, built-in rules read instead |
| React, Vite, TypeScript, Zod, Tailwind CSS, Noble Hashes, d3-geo, topojson-client | App, validation, signed partner replies, globe |
| Vitest, Playwright, axe-core | Tests only |
| World Bank Open Data, Natural Earth, ITU Facts and Figures 2026 | Country data and shapes |
| Bricolage Grotesque, Instrument Sans, Lucide, country-flag-icons | Fonts, icons, flags |
| Templates, stock images | None. Illustrations are original SVG |

HumanityLink shares no code with CivicBridge, the team's earlier project.

**Team contributions.** Product design turned a school request into a checklist. Engineering linked the planner, independent reviewer and partner replies. Evaluation compared matching methods and tested how plans recovered when a partner withdrew.

## Demo video

**HumanityLink | What does a computer class really need?**

A school requests laptops, a teacher and a room. See how HumanityLink catches missing adapters and language support, then finds a replacement when a partner cancels.

https://github.com/Sutdents-Project-Hub/HumanityLink

## Gallery

| Image | Caption |
| --- | --- |
| [Cover](genhacks/Thumbnail.png) | HumanityLink: the laptops are ready, the plugs don't fit. We find the pieces nobody asked for. |
| [01 Problem](genhacks/gallery/01_Problem.png) | At least 100 donated computers sat unused for years at a Zimbabwe school with no electricity. |
| [02 Solution](genhacks/gallery/02_Solution.png) | Three things were asked for and each has a giver. HumanityLink finds eight more nobody asked for. |
| [03 Workflow](genhacks/gallery/03_Workflow.png) | Ask in one sentence, plan, review, fill the gaps, then each partner confirms by their own link. |
| [04 Feature A](genhacks/gallery/04_Feature_A.png) | The plan looks complete. A separate reviewer finds 8 problems, like a plug that won't fit. |
| [05 Feature B](genhacks/gallery/05_Feature_B.png) | Drop-out repair: Boston cancels, Toronto steps in, and no other partner has to change. |
| [06 Architecture](genhacks/gallery/06_Architecture.png) | Planning and checking are plain code in a Web Worker. A text reader handles requests and offers. |
| [07 Results](genhacks/gallery/07_Results.png) | 200 simulated worlds: 1.94 needs fully met per world, against 0.76 for nearest-offer matching. |
| [08 Impact](genhacks/gallery/08_Impact.png) | For local organizations, givers and coordinators. Next comes local partner verification. |
