# HumanityLink

**Help that is nearby is not always help that works.** The laptops are ready, but the plugs do not fit, nobody is there to receive them, and the teacher is asleep when the class starts. HumanityLink finds those hidden gaps, then puts several incomplete offers together into one plan that can really happen.

A GenHacks 2026 project in the Open track. Everything in the public demo is **simulated**: the organizations, offers, replies and deliveries are invented, and nobody is contacted. Country shapes, plug types, voltages and indicators are real data.

[Watch the demo · 2:24](docs/genhacks/video/Demo.mp4) · [Read the story](docs/devpost.md) · [Technical report](docs/genhacks/Technical_Report.pdf) · [English captions](docs/genhacks/video/Demo.srt)

![The first screen: the claim, a puzzle of a computer class with pieces from several countries, and a box to ask for help](docs/images/world.png)

## Problem

Around 2014 a school in Zimbabwe was handed at least 100 computers. In 2022 they were still unused, because the school had no electricity. In The Gambia, more than 20 donated oxygen concentrators arrived with the wrong voltage and frequency, and within weeks none was in use.

The big things were ready. The small things failed. Donation sites match one giver with one receiver, each offer is useless alone, and joining them is nobody's job. Sources, numbers and their limits are in [Why this matters](docs/market.md).

## Solution

**Matching finds a partner. HumanityLink builds a team.** A need becomes a puzzle with one empty piece for each thing asked for. The app works out what else has to be true for the help to work, finds that too, and checks the whole plan before anyone is asked.

## What you can do

A school near Mzuzu, Malawi has no computers. In this story, no partner has all of it: laptops, plug adapters, power, a teacher and a safe adult. It takes about a minute:

1. **Press "See how it gets solved".** The need is a picture with empty puzzle pieces, and it starts to fill.
2. **Watch the plan being sent back.** The first plan looks complete and fails. The laptops from Taipei are an older model: their plugs do not fit, and their chargers only take 100–120 V. A picture shows why. Then the pieces nobody asked for appear in yellow.
3. **Ask the partners.** Every partner gets their own link, which shows only their part. Open one and answer as them. Their piece turns solid in the plan.
4. **Press "Someone dropped out".** Only that partner's piece falls out and is replaced. If nobody can fill it, the page says what would finish the plan and which pieces wait for it. A partner who left can be asked again.

![A plan being sent back because a plug does not fit the socket](docs/images/team.png)

Then try your own:

- **Ask for help in one sentence.** The page shows what it read, marks the words it used, and asks one short question for each thing that is still open. After you confirm, your need becomes a puzzle too. If the invented partners cannot fill it all, the page lists what would finish it: bring that piece yourself, ask for less, or name a later day. It stays in your browser until you delete it.
- **Give something.** One study group starts without its laptops. Describe what you have, look at the charger, and the page tells you when you were the missing piece. If your help would not fill the gap, it says why before anything is added.

| Plan | Partner link (phone) | Results |
| --- | --- | --- |
| ![The plan: the picture so far, and who has said yes](docs/images/plan.png) | ![A partner page on a phone, with one puzzle piece](docs/images/partner-phone.png) | ![One question from the saved experiment, drawn as ten small puzzles](docs/images/results.png) |

## Key features

| Feature | What it does |
| --- | --- |
| Hidden pieces | Rules open the pieces nobody asked for: plug adapters, a voltage converter, an interpreter, a parcel receiver, a vetted local adult |
| A reviewer that says no | Separate code recalculates every plan from the raw data and sends it back with reasons, for up to five tries |
| A link for each partner | Each partner sees only their own piece and answers in one tap. The link works without a server |
| Drop-out repair | When a partner leaves, only their pieces are planned again. Confirmed partners stay |
| Your own words | Ask or give in a sentence. The page marks the words it used, asks about the rest, and a person confirms the card |
| Built for everyone | English and Traditional Chinese, phone to desktop, keyboard only, no account and no API key |

## System architecture

One static Vite, React and TypeScript app under `web/`. There is no database and no account.

```mermaid
flowchart LR
  UI["Interface<br/>React pages"] <--> ENGINE["Engine in a Web Worker<br/>Need finder, Resource finder,<br/>Planner, Reviewer, Follow-up"]
  ENGINE --- STORE[("Local storage<br/>in this browser")]
  UI -->|"own link, no server"| PARTNER["A partner's browser"]
  UI -.->|"optional, with a server key"| API["Server function<br/>/api/read-need, /api/read-offer"]
  API -.-> MODEL["OpenAI Responses API<br/>gpt-6-luna"]
```

**Where the AI is.** Planning and checking are ordinary code: the same input always gives the same plan, and every rule can be read. The five helpers on screen are the steps of that program, not five chatbots. A language model has one job, reading what people write, and it is optional. Its answer is checked, shown to the person and never decides a match. The page always says who read the words.

More in [Architecture](docs/architecture.md) and [the engine API](web/src/engine/README.md).

## Tech stack

| Part | Tools |
| --- | --- |
| App | TypeScript, React 19, Vite, hand-written CSS on the Tailwind CSS base layer |
| Engine | Plain TypeScript in a Web Worker, Zod schemas, Noble Hashes for signed replies |
| Pictures | SVG illustrations, d3-geo and topojson-client for the globe, Lucide icons |
| Optional reading | OpenAI Responses API (`gpt-6-luna` by default) behind two server functions |
| Tests | Vitest, Playwright, axe-core |
| Data | World Bank Open Data, Natural Earth through world-atlas |

## Installation and how to run

Needs Node.js 22.18 or later and pnpm 10.34.9.

```sh
cd web
pnpm install --frozen-lockfile
pnpm dev          # http://localhost:5183
```

## Environment variables

None are needed. The whole demo runs without a key, and the pages then say that built-in rules did the reading.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | No | Turns on model reading of requests and offers. Server only. Never prefix it with `VITE_` |
| `OPENAI_MODEL` | No | Overrides the default `gpt-6-luna` |

For local use, copy `web/.env.example` to `web/.env.local` and add the key. Set a hard spending limit in the OpenAI project first. Details are in [Deployment](docs/deployment.md).

## Testing and results

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:e2e` (Playwright: the demo and a request of your own, by mouse, by keyboard and on a phone, plus an accessibility sweep of every screen in both languages at 390, 768 and 1440 pixels). See [web/README.md](web/README.md).

The saved experiment compares four ways to match help in 200 simulated worlds with 568 needs. A separate checker decides whether a plan would work.

| Per world | One giver | Best match per piece | One giver, checked | HumanityLink |
| --- | ---: | ---: | ---: | ---: |
| Needs that look complete | 1.460 | 2.430 | 1.445 | 2.450 |
| Needs fully met | 0.435 | 0.755 | 0.680 | 1.935 |
| People served | 6.6 | 11.0 | 10.2 | 29.5 |

- With the best match per piece, 486 plans look complete and 151 work. About 7 in 10 would have failed.
- HumanityLink has 490 that look complete and 387 that work, and it marks the other 103 as blocked.
- On 32 small worlds it completed as many needs as an exhaustive search.

These worlds are invented and the checker uses our own rules. Method, intervals, reading scores and what the numbers cannot show are in [Evaluation](docs/evaluation.md).

## AI and third-party tools

- **Development.** Most of the code, tests, interface and documentation were written with AI coding assistants (Claude Code and OpenAI Codex), under the team's direction and review.
- **In the product.** An OpenAI model can read one typed request or offer when a server key is set. Code checks its answer and a person confirms it. Without a key the built-in rules read instead.
- **Libraries, data and fonts.** Listed with their licences in [Credits](docs/integrations.md). The illustrations are original work for this project. No templates or stock images are used.

## Limits

- Simulated data and recorded runs are labelled where they appear. A complete plan means every piece passed the checks. It does not mean real partners exist, are vetted or will deliver.
- The Results page reads saved experiment files from `web/bench/results`. They come from invented worlds and a checker that shares our dependency rules. They show the value of combining and checking, not real aid outcomes. The page lists every world where another method met more needs (none in the current run) and every world where another method reached more people (four).
- Sentences can be read by an OpenAI model when a server key is set. Without one the built-in rules read them. With one, the model can fill a gap or raise a question, and never replaces what the rules read. It helps little so far: on 2026-12-25 `gpt-6-luna` read 28 newly written requests, and 21 cards were fully correct against 20 with the rules alone. On 16 new offers it changed nothing. It can also ask what a thing is that the rules have no word for, such as a mifi. We wrote those sentences ourselves, so real messages will be harder. See [the evaluation](docs/evaluation.md#reading-with-the-real-model).
- The "vetted" box on the Give page is ticked by a person after a real check. Text never decides it.
- Requests written in the demo stay in your browser. The form has no field for names, phone numbers or addresses, and text with a phone number or an email address is refused.
- Delivery times are simulated too. In the demo a parcel needs a few days to cross a border. A real sea container to Mzuzu takes six to eight weeks (see [Why this matters](docs/market.md)).
- Deployment platform is not confirmed. `web/vercel.json` is written but not verified on a live host.

## Future development

- Deploy the demo and verify it on a live host.
- Read messages that we did not write ourselves, and measure the readers on them.
- Model what is skipped today: frequency, customs, surge protection, repairs and real shipping times.
- Real use needs identity checks, safeguarding, customs advice and local consent from a local organization. This prototype does not provide them.
- Planned and not built: a multilingual sentence model that runs on the device.

## Team

HumanityLink team — GenHacks 2026

## References

- [Business Times, 2022](https://businesstimes.co.zw/mugabe-computers-lying-idle/): unused school computers in Zimbabwe
- [Bulletin of the WHO, 2008](https://pmc.ncbi.nlm.nih.gov/articles/PMC2647344/): donated oxygen concentrators in The Gambia
- All other sources, with what each one can and cannot show: [Why this matters](docs/market.md)

[Project overview](docs/project-overview.md) · [Architecture](docs/architecture.md) · [Design](docs/design.md) · [Evaluation](docs/evaluation.md) · [Why this matters](docs/market.md) · [Competition notes](docs/competition.md) · [Deployment](docs/deployment.md) · [Credits](docs/integrations.md)

## License

[MIT](LICENSE). Data, fonts and packages keep their own licenses, listed in [credits](docs/integrations.md).
