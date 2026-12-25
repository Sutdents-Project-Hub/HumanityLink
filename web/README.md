# HumanityLink web

The formal interface for HumanityLink: a static Vite, React 19 and strict TypeScript app with hand-written CSS on Tailwind 4's base layer. Planning runs in a Web Worker (`src/engine/worker.ts`) so the page never blocks. The demo needs no server, account or API key. It covers 18 simulated needs and 113 offers from 39 fictional organizations across 23 countries. 23 of the offers are there for requests people type themselves; a test checks that they change no built-in plan.

## Screens

| Address | What it is |
| --- | --- |
| `/` | The claim, one plan coming together in four moments, a box to ask for help, three stories, and a draggable d3-geo globe with an equivalent list |
| `/ask` | A request in someone's own words: what was read, one question at a time, confirm |
| `/needs` | Requests written here, three stories, and the other needs behind one fold |
| `/need/:id` | One need: the puzzle, the replay, what each helper did, the pieces, drop-out, what would finish the plan, and changing a request of your own |
| `/need/:id/plan` | The picture so far, partners and their links, who left, timeline, two clocks, pasted replies |
| `/partner#invite=…` | What a partner sees: their own piece, one tap to reply. A link that has run out, was answered or belongs to an older plan says so |
| `/give` | Offer help in a sentence, look at the charger, choose where it can go, tick "vetted". A gap comes with a ready sentence for exactly that piece |
| `/results?q=…` | The saved experiment, one question at a time |

Every screen has its own address; reload and back work. Progress lives in this browser's local storage (`humanitylink.state.v3`, language in `humanitylink.lang`), and a request that is still being written lives in session storage until the tab closes. Switching language never resets either. Saved plans are checked again when the page opens. If they cannot be opened, or the saved format has changed, the demo starts over and a banner says so. **Start the demo over** is under the Simulated badge. Tabs of the same browser share one run: changes wait for each other, and every tab shows the latest one.

## How the UI is built

- `src/app/`: router, worker client, store (`useSyncExternalStore`), `ask.ts` (the request being written), `view.ts` (what a plan means for the picture), `director.ts` (turns engine events into replay frames) and `steps.ts` (the same events as a list with pictures). Every line comes from event `type`, `data` and finding `code`, never from free text.
- `src/ui/`: components, the illustrations in `ui/art/`, the globe, charts.
- No page, dictionary or browser test holds a count, date or percentage from a plan or an experiment. They are read from the run or from `bench/results`.
- `src/i18n/`: typed dictionaries (`en.ts` is the source, `zh.ts` loads on demand), `format.ts` for numbers, dates, times and place names.
- Pieces: empty, hidden (yellow), proposed, filled, lost, unneeded, unseen, returning, dropping. A replacement takes the cell of a retired piece of the same kind, so a drop-out changes one piece. Pieces nobody asked for keep their yellow ground after the replay, and every finished piece carries the name of the town it comes from. Flags appear only next to a country name.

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

`pnpm need:check` scores the reader for needs in plain language. `pnpm model:check` compares the real model with the rules, for offers and for needs, and needs `OPENAI_API_KEY` in the environment or `.env.local`. It costs money: about US$0.002 for the five fixed offers and five fixed needs, and about US$0.15 for every labelled sentence with `--all`. `--needs` or `--offers` runs one part, `--set="new 2"` one set of sentences, `--repeat=5` reads the fixed sentences five times, and `--all --save` writes `bench/results/model-reading.json`. Saving moves the last run of an older version to `earlier` and never replaces a `firstRun` or `replayed`. It exits with code 1 when the model path is worse than the rules alone or a call got no answer, and with code 2, sending nothing, when there is no key.

`pnpm test:e2e` starts its own dev server on port 5183. `E2E_PORT` moves it and `E2E_WORKERS` sets how many browsers run at once, so several checkouts can test side by side. Stop `pnpm dev` in the same checkout first, because Vite allows one dev server per project. The tests cover the demo and a request of your own by mouse and by keyboard only, the demo on a 390 px phone, a request that the visitor has to finish with their own help (desktop and phone, both languages), replies from a separate browser (changed, used twice, declined, failed delivery), links that no longer count, two tabs, a return days later, the Give page, both readers against a fake model, and an axe sweep of every screen in English and Chinese at 390, 768 and 1440 px (zero violations, no horizontal scroll, no console errors). A test run sets an empty `OPENAI_API_KEY`, so it never reaches the paid service.

`pnpm pictures [url]` takes the screenshots in `docs/images` and the social image again from an app that is already running (`http://localhost:5183` by default). Run it after a change to the screens, the story or the saved experiment.

First-load JavaScript is about 136 KB gzipped (target 200 KB). The Chinese dictionary and every page except the first load on demand; the planner is a separate worker file. The build writes `third-party-licenses.txt` with the full licence text of every package, font and icon it ships, and the footer links to it.

## Deploying

`vercel.json` holds single-page rewrites, function settings and security headers. The Content-Security-Policy allows only same-origin scripts, `blob:` workers, inline styles (the art uses style attributes), and same-origin `/data/*.json`. The social image `public/og.png` uses a relative URL; set an absolute `og:image` once the host is known. No deployment has been made.

## Data and evidence

- `pnpm data:build` uses curl and network access to refresh the boundary and indicator snapshots under `public/data/`. The local demo uses saved files. Missing World Bank observations have null value and year. Supply standards reflect selected sites, especially where several voltages are used within one country. Brazil lists plug types N and C, because type C plugs also fit type N sockets ([World Standards](https://www.worldstandards.eu/electricity/plug-voltage-by-country/brazil), [Museum of Plugs and Sockets](https://www.plugsocketmuseum.nl/Brazil1.html)).
- `pnpm experiment --record-parameters` writes the fixed protocol first. `pnpm experiment` runs the seeded worlds in four parallel shards and writes the per-world scores, paired bootstrap summaries, losses and exhaustive ceiling to [bench/results](bench/results). Repeated runs reproduce outcomes and intervals besides wall-clock measurements. The independent checker has its own feasibility logic. The small-world ceiling optimizes feasible need count, then urgent needs and people served.
- `pnpm recovery:check` repeats the drop-outs of the saved experiment with an exhaustive search and writes [recovery.json](bench/results/recovery.json): how many plans the swarm restored, how many could be restored alone, and how many at the same time. It stops if the saved experiment gives other totals. See [Restored plans](../docs/evaluation.md#restored-plans).
- `pnpm offer:check` scores the offer reader and writes [offer-reading.json](bench/results/offer-reading.json) with every miss. See [Evaluation](../docs/evaluation.md#reading-offers).
- All needs, offers and organizations are fictional. Each of the 39 organizations works in one city, and its name gives the city and what it does. One exact-name web search for each name on December 24, 2026 found no organization using it. Names that came close to a real one were dropped. A search cannot prove that a name is unused, so search again before showing the names more widely.
- 17 of the 18 needs start with a complete plan. The study group in Bogotá starts without its twelve laptops, so a visitor can close a real gap. The [engine API](src/engine/README.md) describes every function.

## Optional integrations

- `pnpm hermes:sync <run.json> --board <slug>` imports an exported simulation into a local Hermes Kanban board. It creates unassigned cards keyed to the saved event history and moves them to the latest status through the CLI. The automated test uses a fake Hermes executable. A real installation has not been tested. [Official Hermes Kanban guide](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/kanban.md)
- `api/read-offer.ts` is a server function that reads an offer sentence with an OpenAI model (default `gpt-6-luna`). It is on only when `OPENAI_API_KEY` is set on the server; see `.env.example` and [docs/deployment.md](../docs/deployment.md). The Give page then names the model and says the text goes to OpenAI. A box the model leaves empty keeps the rules' value, a box on which they differ is asked, a thing the rules have no word for is suggested as a question, and the card says when both had a part. Without a key, or when the model fails, the rules read alone and the card says so. Model output is checked four times (function schema, the words each value is quoted from, engine schema, a person). Text with a phone number, an email address or a name on a messaging service is refused before any call, and nothing is sent unless the notice was on the page when the button was pressed. The model never sets "vetted". `pnpm dev` and `pnpm preview` serve `/api/*` locally and read `web/.env.local`. `pnpm model:check` tests the real service, last on 2026-12-25 ([results](../docs/evaluation.md#reading-with-the-real-model)). Node 22.18 or later is needed because the function is loaded as TypeScript directly.
- `api/read-need.ts` reads a need the same way and stays on the rules until `OPENAI_API_KEY` is set. See [the engine API](src/engine/README.md#a-need-in-someones-own-words). Tests use a fake server and never call the paid service.
- Reply codes are signed by the simulation coordinator. Invite URLs carry only one organization's assignments, plus scoped decision signatures, in the fragment. The coordinator secret stays in its browser's storage. Anyone who receives the link can respond as that simulated partner, so handle the link as a bearer capability. Links do not establish identity, contact anyone or prove delivery.

## Credits

World Bank Open Data (CC BY 4.0 with additional terms); Natural Earth 4.1.0 (2018, public domain) via world-atlas 2.0.2 (ISC); IEC World Plugs; IANA Time Zone Database (public domain time-zone data). [World Bank terms](https://datacatalog.worldbank.org/public-licenses#cc-by) · [World Atlas](https://github.com/topojson/world-atlas) · [IEC World Plugs](https://www.iec.ch/world-plugs) · [IANA time zones](https://www.iana.org/time-zones)

React, Vite, the Vite React plugin, Tailwind CSS, Zod, ESLint, typescript-eslint, globals, tsx and Vitest use MIT licenses. TypeScript and Playwright use Apache 2.0. Noble Hashes uses MIT. Node and React declaration packages use MIT. Hermes Agent uses MIT.
