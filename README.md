# HumanityLink

**HumanityLink assembles help from several organizations into one complete plan when no single partner can meet a need alone.**

A GenHacks 2026 project. Everything in the public demo is **simulated**: the organizations, offers, replies and deliveries are invented, and nobody is contacted. Country shapes and indicators are real data.

![The world: a turning globe, one heading and one button](docs/images/world.png)

## What you can do

A school near Mzuzu, Malawi has no computers. No single organization can supply laptops, plug adapters, power, a teacher and a safe adult at once. Try the five steps in about a minute:

1. **Open the school.** The need is a picture with empty puzzle pieces.
2. **Build the team.** Five small agents (need finder, resource finder, planner, reviewer, follow-up) say one short sentence each. Every sentence carries a number from the real computation.
3. **Watch the reviewer reject the plan.** The first plan fails on plugs, voltage and more, and its pieces walk back. The agents then find eight pieces nobody asked for. They are yellow.
4. **Ask the partners.** Open one partner link in another tab or browser and accept as that partner. The reply comes back to the planner.
5. **Press "Someone dropped out".** Only that partner's piece falls out and is replaced. If nobody can fill it, the screen says which piece is missing and leads to the Give page.

![The agents rejecting a plan and finding hidden pieces](docs/images/team.png)

The same screens work in **English** and **Traditional Chinese**, on a phone, a tablet and a desktop, with a keyboard, and without an account or an API key.

| Plan | Partner link (phone) | Results |
| --- | --- | --- |
| ![The plan with partners, a timeline and two clocks](docs/images/plan.png) | ![A partner page on a phone](docs/images/partner-phone.png) | ![One question from the saved experiment](docs/images/results.png) |

## Run it

Needs Node.js 22.18 or later and pnpm 10.34.9.

```sh
cd web
pnpm install --frozen-lockfile
pnpm dev          # http://localhost:5183
```

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:e2e` (Playwright: five-step path by mouse, by keyboard and on a phone, plus an accessibility sweep of every screen in both languages at 390, 768 and 1440 pixels). See [web/README.md](web/README.md).

## Limits

- Simulated data and recorded runs are labelled where they appear. A complete plan means every piece passed the checks. It does not mean real partners exist, are vetted or will deliver.
- The Results page reads saved experiment files from `web/bench/results`. They come from invented worlds and a checker that shares our dependency rules. They show the value of combining and checking, not real aid outcomes. The team loses in a few worlds, and the page lists them.
- The Give page can read a sentence with an OpenAI model when a server key is set. The public demo has none, so it uses built-in rules. The real model is untested: see [deployment](docs/deployment.md).
- The "vetted" box on the Give page is ticked by a coordinator after a real check. Text never decides it.
- Deployment platform is not confirmed. `web/vercel.json` is written but not verified on a live host.

[Project overview](docs/project-overview.md) · [Architecture](docs/architecture.md) · [Design](docs/design.md) · [Evaluation](docs/evaluation.md) · [Why this matters](docs/market.md) · [Competition notes](docs/competition.md) · [Credits](docs/integrations.md)

## License

[MIT](LICENSE). Data, fonts and packages keep their own licenses, listed in [credits](docs/integrations.md).
