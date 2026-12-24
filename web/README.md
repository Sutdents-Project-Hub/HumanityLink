# HumanityLink web

The formal interface for HumanityLink: a static Vite, React 19 and strict TypeScript app with hand-written CSS on Tailwind 4's base layer. Planning runs in a Web Worker (`src/engine/worker.ts`) so the page never blocks. The demo needs no server, account or API key. It covers 18 simulated needs and 90 offers from 39 fictional organizations across 23 countries.

## Screens

| Address | What it is |
| --- | --- |
| `/` | World: a draggable d3-geo globe (with an equivalent list), three stories |
| `/needs` | All needs, each a puzzle picture |
| `/need/:id` | One need: build the team, watch the agents, piece list, drop-out |
| `/need/:id/plan` | Partners, timeline, two clocks, ask the partners, reply inbox |
| `/partner#invite=…` | What a partner sees: one piece, one tap to reply |
| `/give` | Offer help in a sentence, confirm the form, tick "vetted" |
| `/results?q=…` | The saved experiment, one question at a time |

Every screen has its own address; reload and back work. Progress lives in this browser's local storage (`humanitylink.state.v2`, language in `humanitylink.lang`). Switching language never resets it.

## How the UI is built

- `src/app/`: router, worker client, store (`useSyncExternalStore`), `view.ts` (what a plan means for the picture), `director.ts` (turns engine events into replay frames; every line comes from event `type`, `data` and finding `code`, never from free text).
- `src/ui/`: components, the existing illustrations in `ui/art/` (reused; states, flags and motion were added, shapes were not changed), the globe, charts.
- `src/i18n/`: typed dictionaries (`en.ts` is the source, `zh.ts` loads on demand), `format.ts` for numbers, dates, times and place names.
- Pieces: empty, hidden (yellow), proposed, filled, lost, unneeded, unseen, returning, dropping. A replacement takes the cell of a retired piece of the same kind, so a drop-out changes one piece.

## Run locally

Use Node.js 22.18 or later and pnpm 10.34.9.

```sh
cd web
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:5183.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

`pnpm need:check` scores the reader for needs in plain language. `pnpm model:check` does the same with the real model and needs `OPENAI_API_KEY` in the environment or `.env.local`. It costs money, uses five fixed sentences by default and all of them with `--all`. Without a key it sends nothing and exits with code 2.

`pnpm test:e2e` starts its own dev server on port 5183 (stop any other server on that port first). It runs the five-step path by mouse, by keyboard only and on a 390 px phone, a partner replying from a separate browser context, language switching, and an axe sweep of every screen in English and Chinese at 390, 768 and 1440 px (zero violations, no horizontal scroll, no console errors). The full sweep takes a few minutes.

First-load JavaScript is about 113 KB gzipped (target 200 KB). The Results page, the Chinese dictionary and every other page load on demand; the planner is a separate worker file.

## Deploying

`vercel.json` holds single-page rewrites and security headers. The Content-Security-Policy allows only same-origin scripts, `blob:` workers, inline styles (the art uses style attributes), and same-origin `/data/*.json`. The social image `public/og.png` uses a relative URL; set an absolute `og:image` once the host is known. No deployment has been made.

## Data and evidence

- `pnpm data:build` uses curl and network access to refresh the boundary and indicator snapshots under `public/data/`. The local demo uses saved files. Missing World Bank observations have null value and year. Supply standards reflect selected sites, especially where several voltages are used within one country. Brazil lists plug types N and C, because type C plugs also fit type N sockets ([World Standards](https://www.worldstandards.eu/electricity/plug-voltage-by-country/brazil), [Museum of Plugs and Sockets](https://www.plugsocketmuseum.nl/Brazil1.html)).
- `pnpm experiment --record-parameters` writes the fixed protocol first. `pnpm experiment` runs the seeded worlds in four parallel shards and writes the per-world scores, paired bootstrap summaries, losses and exhaustive ceiling to [bench/results](bench/results). Repeated runs reproduce outcomes and intervals besides wall-clock measurements. The independent checker has its own feasibility logic. The small-world ceiling optimizes feasible need count, then urgent needs and people served.
- `pnpm offer:check` scores the offer reader and writes [offer-reading.json](bench/results/offer-reading.json) with every miss. See [Evaluation](../docs/evaluation.md#reading-offers).
- All needs, offers and organizations are fictional. Each of the 39 organizations works in one city, and its name gives the city and what it does. One exact-name web search for each name on December 24, 2026 found no organization using it. Names that came close to a real one were dropped. A search cannot prove that a name is unused, so search again before showing the names more widely.
- 17 of the 18 needs start with a complete plan. The study group in Bogotá starts without its twelve laptops, so a visitor can close a real gap. Review the [engine API](src/engine/README.md) when building the formal interface.

## Optional integrations

- `pnpm hermes:sync <run.json> --board <slug>` imports an exported simulation into a local Hermes Kanban board. It creates unassigned cards keyed to the saved event history and moves them to the latest status through the CLI. The automated test uses a fake Hermes executable. A real installation has not been tested. [Official Hermes Kanban guide](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/kanban.md)
- `api/read-offer.ts` is a server function that reads an offer sentence with an OpenAI model (default `gpt-6-luna`). It is on only when `OPENAI_API_KEY` is set on the server; see `.env.example` and [docs/deployment.md](../docs/deployment.md). The Give page then names the model and says the text goes to OpenAI. Without a key, or when the model fails, the built-in rules read the text and the card says so. Model output is checked three times (function schema, engine schema, a person). The model never sets "vetted". `pnpm dev` and `pnpm preview` serve `/api/*` locally and read `web/.env.local`. `pnpm model:check` tests the real service once a key exists; it has not been run. Node 22.18 or later is needed because the function is loaded as TypeScript directly.
- `api/read-need.ts` reads a need the same way and stays on the rules until `OPENAI_API_KEY` is set. See [the engine API](src/engine/README.md#a-need-in-someones-own-words). Tests use a fake server. The real model has not been tried.
- Reply codes are signed by the simulation coordinator. Invite URLs carry only one organization's assignments, plus scoped decision signatures, in the fragment. The coordinator secret stays in its browser's storage. Anyone who receives the link can respond as that simulated partner, so handle the link as a bearer capability. Links do not establish identity, contact anyone or prove delivery.

## Credits

World Bank Open Data (CC BY 4.0 with additional terms); Natural Earth 4.1.0 (2018, public domain) via world-atlas 2.0.2 (ISC); IEC World Plugs; IANA Time Zone Database (public domain time-zone data). [World Bank terms](https://datacatalog.worldbank.org/public-licenses#cc-by) · [World Atlas](https://github.com/topojson/world-atlas) · [IEC World Plugs](https://www.iec.ch/world-plugs) · [IANA time zones](https://www.iana.org/time-zones)

React, Vite, the Vite React plugin, Tailwind CSS, Zod, ESLint, typescript-eslint, globals, tsx and Vitest use MIT licenses. TypeScript and Playwright use Apache 2.0. Noble Hashes uses MIT. Node and React declaration packages use MIT. Hermes Agent uses MIT.
