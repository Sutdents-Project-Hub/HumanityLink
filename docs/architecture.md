# Architecture

One Vite, React and TypeScript app under `web/`. The public demo is static files. Planning runs in a Web Worker. There is no database and no account. State is kept in local storage, and partner links carry their own data after `#`, which browsers do not send to a server.

```
web/
  src/engine/      pure logic, seeded random numbers, no React
    model.ts       types and Zod schemas
    knowledge/     capabilities, dependency rules, plugs, time zones, languages
    discover/      need signals from country indicators
    search/        offer reading and candidate matching
    assemble/      multi-partner solver
    review/        feasibility and fairness, separate code
    follow/        confirmations, drop-outs, replanning
    swarm/         board, events, coordinator
  src/data/        fictional needs and offers, generated country data
  src/app/         router, worker client, store, replay director, view model
  src/ui/          components, illustrations (art/), globe, charts
  src/i18n/        typed English and Chinese dictionaries, number/date formats
  api/             optional model proxy
  scripts/         data build, experiment runner
  bench/results/   committed experiment output
```

## Data

- Country shapes: Natural Earth through `world-atlas` (public domain).
- Country indicators: World Bank Open Data (CC BY 4.0), such as internet use, electricity access and share of people over 65. Store the value, year and source. Missing stays missing.
- Plug types, voltages and time zones: a small table for the countries used, with sources. Time zones use the browser's IANA data.
- Organizations, needs and offers are **fictional** and labelled. Never name a real organization or suggest one has agreed to anything.
- Country indicators show where to look. They never prove that a particular school or person has a need.

## Core model

```ts
type Slot  = { id; capability; quantity; unit; required; by; place; languages?; origin: 'asked'|'hidden'; because?: string }
type Need  = { id; story; place; people; urgency; waitingDays; slots: Slot[] }
type Offer = { id; org; kind: 'company'|'ngo'|'group'|'person'; capability; quantity; from; remote; reach; readyInDays; languages; cost; hours?; reliability }
type Plan  = { needId; pieces: { slotId; offerId; quantity; arrives; status }[]; missing: Slot[]; schedule; cost; risks; complete; searchExhausted }
type Event = { seq; at; agent; type; taskId; status; message; data }   // append only, the UI renders from this
```

This is a summary. The Zod schemas in `web/src/engine/model.ts` are the exact definition, and [the engine README](../web/src/engine/README.md) describes each function. Two places count as the same site when country and `siteId` match, never because their display names look alike. Event `data` carries counts, partner names and finding codes, so both languages are written from data. `message` is an English fallback.

## Hidden pieces

Dependency rules look at the need, the place and the chosen offers, then open new slots. Each slot carries its reason. Rules are data, with a source or a stated assumption.

- Donated laptops need power that fits: plug type, voltage range, electricity access.
- A remote class needs a connection, a screen, and an hour that is daytime for both sides.
- A teacher and learners without a shared language need an interpreter or a bilingual helper.
- Goods that cross a border need a local receiver and extra days.
- Work with children or older people at home needs a vetted local partner present.

A new slot can trigger further rules. Stop when nothing changes, with a fixed limit.

## Solver

Late help is not allowed. Among what remains, minimize in this order: missing required slots, missing units, risk, partners, cost, days, help from outside the site. When two plans miss the same number of slots, keep what was asked for, so the gap shown is the one worth filling.

One need is solved by branch and bound. Several needs share one pool of offers, are planned by urgency and waiting time, then improved by pairwise swaps. Each search stops after a fixed 4,000 steps, counted in steps and never in seconds, so a run repeats exactly. A plan that hit the limit says so with `searchExhausted: false`.

When a partner drops out, accepted and delivered pieces stay fixed and only the rest is searched again.

## Agents

| Agent | Does | Never |
| --- | --- | --- |
| Need finder | Ranks signals and open needs, reads a request into a form, turns the confirmed form into slots | Presents an indicator as a person's need |
| Resource finder | Reads offers, finds candidates by capability, place, language and time | Contacts anyone |
| Planner | Assembles partners and opens hidden slots | Approves its own plan |
| Reviewer | Rechecks quantity, dates, power, language and hours from raw data, and whether a more urgent need loses out | Repairs the plan |
| Follow-up | Tracks replies and delivery, reopens only failed pieces | Marks something delivered without a reply |
| Coordinator | Moves cards, returns failed reviews with the reason, stops after three tries and asks a person | Invents results |

The first plan is built from what was asked. Reviewer's rejection, such as "Plugs do not fit in Malawi", is a real failed check that leads to a hidden slot.

## Interface

Screens, in `src/pages/`: World, Needs, Need, Plan, Partner, Give, Results. A small history router gives each its own address. Everything except World loads on demand.

- **Worker.** `src/engine/worker.ts` is a request/response worker: `start` (rebases the fictional world to the current minute, runs planning), `load`, `invite`, `readInvite`, `reply`, `apply`, `report`, `readOffer`, `addOffer`. The main thread imports only engine types, so Zod and the hashing library stay out of the first-load bundle.
- **State.** `app/store.ts` keeps the run, which needs were built, replay epochs, puzzle layout and issued invitations in local storage (`humanitylink.state.v2`). The coordinator secret has its own key. A partner page in the same browser hands its reply over through an inbox key and the `storage` event. From another browser the reply is a link or pasted text.
- **Replay director.** `app/director.ts` turns the finished event list into frames: one speaker, one sentence, one puzzle state. Text is built from event `type`, `data` and finding `code`; the engine `message` is only a fallback. The engine's `planned` event gained an optional `assignments` list so the first, rejected plan can be drawn. Chinese sentences are supplied by id from `src/i18n/zh.ts`.
- **Puzzle.** `app/view.ts` derives piece states from plans. A known piece keeps its cell. A new piece takes the cell of a retired piece of the same capability, so a replacement changes one piece. Retired pieces become "not needed".
- **Globe.** d3-geo orthographic SVG, imperative per-frame updates, `touch-action: pan-y` so a drag rotates without blocking page scroll, button controls, and a list view with the same actions. Pins are not focusable; the list is the accessible equivalent.
- **Results.** `app/results.ts` reads `bench/results/*.json` with `import.meta.glob`, checks their shape, and shows one question at a time: a chart first, then a data table. Losses are listed.
- **Accessibility.** One `<nav>` restyled as a bottom bar on phones and a top bar on desktop. Focus moves to the page heading after each route change. Explanations are collapsed `<details>`. Motion respects `prefers-reduced-motion`. Playback can be paused, sped up or skipped.

## Coordinator and Hermes

The in-app board uses the same states as the [Hermes Agent](https://github.com/NousResearch/hermes-agent) Kanban (MIT): ready, running, review, blocked, done. `pnpm hermes:sync <run.json>` copies a run onto a local Hermes installation through its command line. The app never claims to run Hermes in the browser.

## Reading offers in plain language

"We have 40 used laptops in Taipei, ready in two weeks" becomes a form the giver confirms. Two readers produce the same form:

- **Built-in rules** (`src/engine/search/read-offer.ts`) cover English and Chinese and leave a field empty when unsure. They run in the browser and are always available.
- **An OpenAI model** through `web/api/read-offer.ts`, only when the server has `OPENAI_API_KEY`. The default model is `gpt-6-luna` with `reasoning.effort: "low"`, a 12 second timeout, the Responses API, strict JSON Schema output and `store: false`. `GET /api/read-offer` tells the page whether a model is on, and only then does the page show the notice that the text goes to OpenAI and name the model. The function accepts same-origin requests only, caps the body at 8 KB and the text at 1,500 characters, and allows 20 calls a minute per instance.

The model's answer is untrusted data. The function checks it against the schema, the browser checks it again with the engine's own schema, and a person confirms the card. Fields the model could not read stay empty. If the model fails, times out, refuses or answers badly, the page falls back to the rules and says so. The card always states who read it ("Read by GPT-6 Luna" or "Read by built-in rules"). Neither reader decides that someone is vetted: the model has no such field, and the coordinator ticks that box after a real check. Neither reader decides a match.

Locally, `pnpm dev` and `vite preview` serve `/api/*` from the same file through a small Vite plugin that reads `web/.env.local`. A planned on-device sentence model (Transformers.js) is not built.

## Reading needs in plain language

"We have 30 students in rural Kenya who want to learn coding, no computers, slow internet, before March" becomes a form the person corrects and confirms. Only then does it turn into a `Need`.

- `search/read-need.ts` reads English and Chinese with rules. It fills a field only when the text states it once and clearly, and otherwise returns a question. Slow or unmentioned internet is unknown, not missing.
- `api/read-need.ts` can read with a model instead, `gpt-6-luna` through the OpenAI Responses API with strict JSON and `store: false`. It needs `OPENAI_API_KEY` on the server, and `OPENAI_MODEL` changes the model. OpenAI may still keep abuse-monitoring logs for up to 30 days. Every value must come with the words it was read from, and code drops it unless those words, and any number, are in the text. The model has no field for partners, feasibility or vetting. Without a key, or when it refuses, times out after 15 seconds, is rate limited or answers badly, the rules answer in the same shape. Real model quality is **not verified yet**. `pnpm model:check` measures it once a key exists.
- The time zone, voltage and plugs come from the country table. Other countries are refused with the supported list.
- The form has no name, phone or address field. Text with a phone number or email address is refused before any model call.
- `addNeed` plans the new need from what is left, so existing plans never change. A power, internet or screen piece that was asked for also serves the pieces that depend on it.

The per-minute limit counts calls in one running instance and same-origin checks only stop browsers. The spending limit in the OpenAI project is the real cap.

## Limits

A complete plan means every piece passed the checks. It does not mean partners exist, are vetted or will deliver. Real use needs identity checks, safeguarding, customs advice and local consent.
