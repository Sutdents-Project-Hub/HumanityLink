# HumanityLink web

An offline-capable inspection page for the planning engine. It runs 18 simulated needs and 80 offers across 23 countries with Vite, React 19, strict TypeScript and Tailwind 4. The planner and independent feasibility reviewer run in a Web Worker for initial planning. The inspection page shows plans, review findings, invitations, partner replies, delivery reports and repairs.

## Run locally

Use Node.js 22.13 or later and pnpm 10.34.9. Use the current compatible TypeScript 6 release with TypeScript ESLint.

```sh
cd web
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:5183. Choose a need, build the shared plan and open **Planning events** to inspect the actual checks. Create an invitation, open it in a separate tab, and paste the reply code into the coordinator view. Accepted offers support simulated delivery reports. A withdrawal or failed delivery reopens the affected plan. Clear this site's storage to start a new simulation after accepting commitments.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

`pnpm need:check` scores the reader for needs in plain language. `pnpm model:check` does the same with the real model and needs `OPENAI_API_KEY` in the environment or `.env.local`. It costs money, uses five fixed sentences by default and all of them with `--all`. Without a key it sends nothing and exits with code 2.

Playwright uses Chromium. The model integration test uses a fake loopback HTTP server. The Hermes test uses an executable created in a temporary directory.

## Data and evidence

- `pnpm data:build` uses curl and network access to refresh the boundary and indicator snapshots under `public/data/`. The local demo uses saved files. Missing World Bank observations have null value and year. Supply standards reflect selected sites, especially where several voltages are used within one country.
- `pnpm experiment --record-parameters` writes the fixed protocol first. `pnpm experiment` runs the seeded worlds in four parallel shards and writes the per-world scores, paired bootstrap summaries, losses and exhaustive ceiling to [bench/results](bench/results). Repeated runs reproduce outcomes and intervals besides wall-clock measurements. The independent checker has its own feasibility logic. The small-world ceiling optimizes feasible need count, then urgent needs and people served.
- Realistic examples remain fictional, including all partner names. Exact-name web searches on December 24, 2026 found no matches for the eight names. Review the [engine API](src/engine/README.md) when building the formal interface.

## Optional integrations

- `pnpm hermes:sync <run.json> --board <slug>` imports an exported simulation into a local Hermes Kanban board. It creates unassigned cards keyed to the saved event history and moves them to the latest status through the CLI. The automated test uses a fake Hermes executable. A real installation has not been tested. [Official Hermes Kanban guide](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/kanban.md)
- `api/read-offer.ts` provides a server-side Fetch handler for optional model reading. The static demo uses rules. A host must wire the handler and set `ENABLE_OFFER_MODEL=true` and `LLM_API_KEY` to activate model calls. It requires explicit consent and validates output before presenting an editable form. The on-device language model is outside this phase.
- `api/read-need.ts` reads a need the same way and stays on the rules until `OPENAI_API_KEY` is set. See [the engine API](src/engine/README.md#a-need-in-someones-own-words). Tests use a fake server. The real model has not been tried.
- Reply codes are signed by the simulation coordinator. Invite URLs carry only one organization's assignments, plus scoped decision signatures, in the fragment. The coordinator secret stays in its browser's storage. Anyone who receives the link can respond as that simulated partner, so handle the link as a bearer capability. Links do not establish identity, contact anyone or prove delivery.

## Credits

World Bank Open Data (CC BY 4.0 with additional terms); Natural Earth 4.1.0 (2018, public domain) via world-atlas 2.0.2 (ISC); IEC World Plugs; IANA Time Zone Database (public domain time-zone data). [World Bank terms](https://datacatalog.worldbank.org/public-licenses#cc-by) · [World Atlas](https://github.com/topojson/world-atlas) · [IEC World Plugs](https://www.iec.ch/world-plugs) · [IANA time zones](https://www.iana.org/time-zones)

React, Vite, the Vite React plugin, Tailwind CSS, Zod, ESLint, typescript-eslint, globals, tsx and Vitest use MIT licenses. TypeScript and Playwright use Apache 2.0. Noble Hashes uses MIT. Node and React declaration packages use MIT. Hermes Agent uses MIT.
