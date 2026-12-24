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
  src/ui/  src/i18n/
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

## Coordinator and Hermes

The in-app board uses the same states as the [Hermes Agent](https://github.com/NousResearch/hermes-agent) Kanban (MIT): ready, running, review, blocked, done. `pnpm hermes:sync <run.json>` copies a run onto a local Hermes installation through its command line. The app never claims to run Hermes in the browser.

## Reading offers in plain language

"We have 40 used laptops in Taipei, ready in two weeks" becomes a form the giver confirms. A rule-based reader covers English and Chinese and leaves a field empty when unsure. It never decides that someone is vetted. The coordinator ticks that box after a real check, and confirms the site and the countries served. Two optional upgrades: `paraphrase-multilingual-MiniLM-L12-v2` through Transformers.js on the device after the user chooses to download it, and `api/read-offer.ts`, off unless `LLM_API_KEY` is set on the server. Both return the same form and never decide a match.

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
