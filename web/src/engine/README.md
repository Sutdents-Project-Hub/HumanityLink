# Engine API

Import from `src/engine/index.ts`. Start with `startRun(world)`. The world contains an explicit UTC planning instant, needs and offers. Zod schemas validate worlds, plans, persisted runs and events. The engine is synchronous and deterministic for the same data, instants and time-zone database. The interface runs all planning in `worker.ts`, a request/response worker (see the Interface section of [docs/architecture.md](../../../docs/architecture.md)); the engine has no React or browser-storage dependency.

- `solveNeed(need, offers, at)` searches integer allocations by branch and bound. Initial planning and repair each visit at most 4,000 nodes per search. Repair starts with retained commitments. Among partial plans, the solver minimizes missing slot count, then missing explicitly requested slots, then missing units before risk, partner count, cost, days and locality. It can first preserve proposed assignments and then release them while keeping confirmed commitments. `solvePortfolio` reserves a shared pool, orders needs by urgency and wait, and attempts pairwise reallocations while preserving higher-priority completion. Hard deadlines exclude late offers. The independent `reviewPlan` and `reviewFairness` use raw assignments and supplies. Fairness can prove a direct transfer that closes a higher-priority need's last requested gap.
- Each `Plan` describes slots, assigned pieces, missing quantities, local class clocks, cost, elapsed planning days and structured risks. Each current risk has a `code`, `offerId` and English fallback `message`. Old runs may contain `legacy` risks with only a message. A plan with `searchExhausted: false` is the best allocation found within the node budget, and another allocation may have a better score. Feasibility review still applies. Hidden slots include their triggers and sources. Check `complete` before invitations. For board lanes use the latest event for each task ID.
- `issueInvitation(run, needId, partner, issued, expires, secret)` returns the updated run and a fragment for `/partner`. `readInvitation` exposes only that partner's assignments. `createReply` returns the partner's reply code. `applyReply` verifies the current assignments, time and signature. Passing a cryptographically random 32-byte hex secret is the coordinator's responsibility. Keep it outside the URL and exports.
- `reportPartner(run, needId, partner, action, at)` accepts `withdrawn`, `delivered` or `delivery-failed`. Replanning preserves confirmed and delivered commitments. Accepted sessions keep their scheduled time; a replacement that cannot arrive in time may leave the plan blocked. `addOffer` can reopen blocked work while preserving existing commitments.
- `readOffer(text)` returns editable English/Chinese form fields, with uncertainty represented by `null`. `confirmedOffer(form, details)` produces a validated offer. A coordinator can pass `details.site` from the selected need, an explicit list of destination country codes in `details.reach`, and `details.vetted: true` after vetting. Local matching uses country plus stable `siteId`. Old places lacking IDs on both sides still use normalized labels. `rankSignals(snapshot, indicator)` ranks country-level signals separately from fictional requests.

## A need in someone's own words

The flow is one sentence, a card to correct, then the puzzle. Everything here also runs without a server.

```ts
import { addNeed, calendarDay, confirmedNeed, hiddenGaps, needFormSchema, needItem, needQuestions, NeedFormError, readNeed, siteFacts } from '../engine'

// 1. Read. `today` is the writer's calendar date and anchors "in two weeks".
const today = calendarDay(run.world.at, Intl.DateTimeFormat().resolvedOptions().timeZone)
const reading = readNeed('We have 30 students in Kisumu, Kenya who want to learn coding, no computers', { today })
reading.form        // { country: 'KEN', city: 'Kisumu', people: 30, audience: null, items: [{ capability: 'laptop', quantity: null, … }, …], … }
reading.next        // the one question to ask first: { field: 'items', code: 'quantity', capability: 'laptop', text: { en, zh } }
reading.questions   // all open questions. Put each beside its field.

// 2. Edit. Run the questions again after every change, and enable the button when none is required.
const form = { ...reading.form, audience: 'children', by: '2027-02-28', hours: [13, 17], languages: ['sw'], items: [needItem('teaching', 30), needItem('laptop', 15)] }
const open = needQuestions(form, reading.issues, today).filter(question => question.required)
siteFacts('KEN')    // { zone, voltage, plugs, referenceCity, severalZones } to show on the card

// 3. Confirm and plan.
try {
  const need = confirmedNeed(form, run.world, { id: 'need-1' })
  const next = addNeed(run, need)      // existing plans stay exactly as they are
  hiddenGaps(next, 'need-1')           // hidden pieces with state 'filled', 'open' or 'avoided'
} catch (error) {
  if (error instanceof NeedFormError) error.questions   // same shape as above
}
```

- **Empty means unknown.** The reader fills a field only when the text states it once and clearly. `null` for power or internet means nobody said. It is planned as a gap and must be shown as unknown, never as "no". Questions about them have `required: false`.
- **Units are fixed** by the capability (`needUnits`). Build items with `needItem(capability, quantity)`. People can ask for the seven kinds in `askable`. Adapters, converters, interpreters, receivers and companions follow from the plan.
- **`issues`** say why a field is empty: `several`, `approximate`, `unclear`, `out-of-range`, `unsupported`. On the text itself, `offer` means the page for giving help fits better, and `personal` means a phone number or email address was found and nothing was read. Do not send such text to the server.
- **Site data comes from our country table**, never from the reader or a model. `supportedCountries()` lists the 23 choices in both languages. A known town, in any spelling, joins the site that already has offers. Any other town becomes a new site, where only offers that reach the country or work remotely qualify. When `severalZones` is true, tell the person that times use the reference city.
- **`addNeed`** plans from what current plans leave over, with the lowest urgency unless `confirmedNeed` is given `urgency` by a coordinator. To weigh needs against each other, use `startRun({ ...world, needs: [...world.needs, need] })`, which may change other plans.
- **`hiddenGaps`** also lists pieces the final plan dropped. If nobody can supply a connection, the solver leaves the remote class out, so `plan.slots` alone would not say why.
- The first `readNeed` call compiles its patterns and place names, about 0.4 s on the development Mac. Call it in the worker. Later calls take a few milliseconds.

`POST /api/read-need` with `{ text, consent: true, today }` returns `{ mode: 'model', model, reading }`, or `{ mode: 'rules', reason, reading }` when there is no key or the model fails. `reading` has the same shape as above. `GET /api/read-need` returns `{ model }`, which is `null` without a key. Ask for consent only when it is not null. Errors are `400`, `403`, `405`, `413` and `422 { error: 'personal-details', found }`. If the request itself fails, as on static hosting, call `readNeed` locally.

## Events

Events are append-only and ordered by `seq`. Planning emits `opened`, `candidates`, `planned`, `rejected`, `discovered`, `approved` and `blocked` when applicable. Follow-up adds `invited`, `accepted`, `declined`, `withdrawn`, `delivered`, `delivery-failed` and `replanned`. Render from the event `type`, `status` and `data`. Candidate events include `candidateCount`, planned events include `assignmentCount` and an optional `assignments` list of `{ slotId, offerId, quantity }` (so a rejected first plan can be shown), and blocked or replanned events include `missingCount`. Invitation, reply and delivery events identify `partner`. Findings have a `code`, optional `reason`, reference IDs and parameters for dependencies, quantities and fairness. Dependency findings include the required slot ID and its deadline under `params.requiredBy`. Blocked and replanned events list the actual missing slot IDs. Use the referenced offer, need or slot for localized plug, voltage, date, time and language details. `message` remains an English fallback. Feasibility rejections reflect actual checks. If the reviewed allocation still has gaps, the coordinator blocks with the best plan found and its search status.

For measured planning times and confidence intervals, see [the saved evaluation](../../bench/results/summary.json). The initial 18-need sample ran in under one second on the development Mac. Power, internet, language, companion coverage and transit are simulated commitments. This engine models availability dates and a shared remote hour. Facility load, per-person sessions and real-world fulfilment need additional evidence.
