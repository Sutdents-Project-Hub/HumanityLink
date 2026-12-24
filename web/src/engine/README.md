# Engine API

Import from `src/engine/index.ts`. Start with `startRun(world)`. The world contains an explicit UTC planning instant, needs and offers. Zod schemas validate worlds, plans, persisted runs and events. The engine is synchronous and deterministic for the same data, instants and time-zone database. The interface runs all planning in `worker.ts`, a request/response worker (see the Interface section of [docs/architecture.md](../../../docs/architecture.md)); the engine has no React or browser-storage dependency.

- `solveNeed(need, offers, at, options)` searches whole-number allocations by branch and bound, at most 4,000 nodes per search. `options` hold what is left in the pool, excluded offers, pieces that must stay, the instant to count dates from, and which kinds of hidden piece Planner may open. `solvePortfolio` shares one pool between needs, first by urgency and wait, then by the two sharing rules in [the architecture](../../../docs/architecture.md#solver). `reviewPlan` and `reviewFairness` recalculate quantities, dates, class hours, power and languages from raw assignments and supplies with their own code. They share the data model with the solver: slot names, reading asked power or internet as a slot, and what counts as the same site. The checker in `scripts/checker.ts` is a third version for the experiment.
- `Plan.score` has ten numbers, compared from left to right: asked pieces missing, their units, hidden pieces missing, their units, units from partners below reliability 85, distance, risk, partners, cost, days. Distance counts 0 per unit at the site, 1 in the same country and 2 from abroad. Plans saved earlier may have eight or nine numbers.
- Each `Plan` describes slots, assigned pieces, missing quantities, local class clocks, cost, days and structured risks. Every teaching piece has a `session`, the exact start of its one-hour class, whether the teacher is remote or there in person. `schedule` lists only the remote ones, with the clock on both sides. Use `offer.remote`, not `session`, to tell them apart. A slot can hold two pieces from one partner when a confirmed partner was asked for more, so identify a piece by `slotId`, `offerId` and `plannedAt`. Each current risk has a `code`, `offerId` and English fallback `message`. Old runs may contain `legacy` risks with only a message. A plan with `searchExhausted: false` is the best allocation found within the node budget, and another allocation may have a better score. Hidden slots include their triggers and sources. Check `complete` before invitations. For board lanes use the latest event for each task ID.
- Hidden slot IDs name the need and not the giver: `hidden:<capability>` for support the whole site shares, and `hidden:<capability>:<slot>:<kind>` for adapters (plug type), converters (input range) and interpreters (languages of the teacher). The same ID before and after a repair means the same piece.
- `dayNumber(start, at, zone)` gives the day of the plan for an instant: the difference between two calendar dates at the site. `plan.days` uses it from the planning instant of the world. Use it wherever a day number appears next to a date. The rules for dates and class hours are in [the architecture](../../../docs/architecture.md#dates-and-classes).
- `hiddenGaps(run, needId)` lists every hidden piece the last planning found. `waitingPieces(run, needId)` lists pieces that are in place and cannot be used yet, each with the missing pieces it waits for.
- `issueInvitation(run, needId, partner, issued, expires, secret)` returns the updated run and a fragment for `/partner`. It first brings the whole plan up to date with `refreshPlan` and has Reviewer check it. When the deadline is over, when the plan can no longer be finished or when it needs another team, it throws a sentence that says so, and the run stays as it was. Call `refreshPlan` then, show the new plan and ask again. Links last at most seven days. Each one has an `id`, which the `invited` event stores as `data.invitation`. `readInvitation` exposes only that partner's assignments, with a code in place of each internal slot ID. An assignment for an interpreter or a companion has `classes`, the start of every class they have to be there for. Links made before that field existed do not have it and still work. `createReply` returns the partner's reply code. `applyReply` verifies the signature, the time, that this run sent the invitation and nobody used it, and that the assignments are still the same. It refuses an acceptance for a date that has passed, or when something the help relies on is missing or can no longer come in time. A refused acceptance changes nothing. A later refusal, withdrawal or failed delivery from the partner closes the older links. Passing a cryptographically random 32-byte hex secret is the coordinator's responsibility. Keep it outside the URL and exports.
- `reportPartner(run, needId, partner, action, at)` accepts `withdrawn`, `delivered` or `delivery-failed`. A partner who withdraws, fails or declines keeps only what they already delivered and is not asked again for that need, not for a new offer under the same name either. `refusedPartners(run, needId)` lists them, and `readmitPartner(run, needId, partner, at)` allows one again when a person decides so. It adds a `readmitted` event and works an unfinished plan out again. Replanning preserves the commitments of every other partner. Accepted sessions keep their scheduled time, so a replacement that cannot arrive in time may leave the plan blocked. An open invitation keeps its date while the partner decides.
- `addOffer(run, offer, at)` works unfinished plans out again, urgent needs first. A plan the offer cannot help stays as it is and gets no event. `refreshPlan(run, needId, at)` works a plan out again when unanswered pieces have dates that no longer hold, and returns the same run when there are none. Getting ready starts when a partner is asked, so a date holds for the rest of the day it was worked out on, or while the partner has an open invitation. `repairPlan(run, needId, at)` always works the plan out again.
- `recheckRun(saved, at)` opens a saved run. It reads the schema, then has Reviewer check every plan against the world and the other plans. A plan that fails is blocked, with a `rejected` event that has the findings and a `blocked` event with what is missing. Confirmed pieces stay for a person to look at. Dates that have simply gone by are left to `refreshPlan`. It throws when the run cannot be read or a plan cannot be put right, and then the saved run should be dropped.
- `readOffer(text)` returns editable English/Chinese form fields and leaves a field `null` unless the text settles it. A place the help goes to never becomes the country, and teaching is counted in learner places, so an offer that only counts teachers or classes gets `learners-needed`. `readOfferDetails(text)` returns the same `form` plus `questions`, one per empty field with a `code` (`missing`, `learners-needed`, `several`, `approximate`, `unclear`, `out-of-range`, `destination`, `unsupported`, `not-an-offer`) and the words `found`, and `specifications`, the electrical data a person still has to enter. `confirmedOffer(form, details)` produces a validated offer. Laptops and screens need `plug`, `minVoltage` and `maxVoltage`, and it throws with the missing names otherwise. A coordinator can pass `details.site` from the selected need, an explicit list of destination country codes in `details.reach`, and `details.vetted: true` after vetting. Local matching uses country plus stable `siteId`. Old places lacking IDs on both sides still use normalized labels. `rankSignals(snapshot, indicator)` ranks country-level signals separately from fictional requests.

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
  const next = addNeed(run, need)      // complete plans stay exactly as they are
  hiddenGaps(next, 'need-1')           // hidden pieces with state 'filled', 'open' or 'avoided'
} catch (error) {
  if (error instanceof NeedFormError) error.questions   // same shape as above
}
```

- **Empty means unknown.** The reader fills a field only when the text states it once and clearly. `null` for power or internet means nobody said. It is planned as a gap and must be shown as unknown, never as "no". Questions about them have `required: false`.
- **Units are fixed** by the capability (`needUnits`). Build items with `needItem(capability, quantity)`. People can ask for the seven kinds in `askable`. Adapters, converters, interpreters, receivers and companions follow from the plan.
- **`issues`** say why a field is empty: `several`, `approximate`, `unclear`, `out-of-range`, `unsupported`, `origin` (the only place named is where help comes from). On `items`, `not-current` (refused, met, out of date or waiting for a decision), `not-own` (quoted or hearsay) and `not-real` (a drill, an example, a joke) mean the text is no live request, so nothing was read. The offer reader uses the same three codes on every field. On the text itself, `offer` means the page for giving help fits better, and `personal` means a phone number or email address was found and nothing was read. Do not send such text to the server.
- **Site data comes from our country table**, never from the reader or a model. `supportedCountries()` lists the 23 choices in both languages. A known town, in any spelling, joins the site that already has offers. Any other town becomes a new site, where only offers that reach the country or work remotely qualify. When `severalZones` is true, tell the person that times use the reference city.
- **`addNeed`** plans from what current plans leave over, with the lowest urgency unless `confirmedNeed` is given `urgency` by a coordinator. Complete plans never change. An unfinished plan gives up unconfirmed help only when that finishes the new need. Pass `weekends: true` to `confirmedNeed` when the people at the site say classes may fall on a weekend. To weigh needs against each other, use `startRun({ ...world, needs: [...world.needs, need] })`, which may change other plans.
- **`hiddenGaps`** also lists pieces the final plan dropped. If nobody can supply a connection, the solver leaves the remote class out, so `plan.slots` alone would not say why.
- The first `readNeed` call compiles its patterns and place names, about half a second on the development Mac. Call it in the worker. Later calls take a few milliseconds.

`POST /api/read-need` with `{ text, consent: true, today }` returns `{ mode: 'model', model, reading }`, or `{ mode: 'rules', reason, reading }` when there is no key, the model fails or the rules find no live request (`not-live`). `reading` has the same shape as above. `GET /api/read-need` returns `{ model }`, which is `null` without a key. Ask for consent only when it is not null. Errors are `400`, `403`, `405`, `413` and `422 { error: 'personal-details', found }`. If the request itself fails, as on static hosting, call `readNeed` locally.

## Events

Events are append-only and ordered by `seq`. Render from the event `type`, `status` and `data`. `message` is an English fallback.

| Stage | Types |
| --- | --- |
| Planning | `opened`, `candidates`, `discovered`, `planned`, `rejected`, `approved`, `blocked` |
| Sharing | `released`, `kept` |
| Follow-up | `invited`, `accepted`, `declined`, `withdrawn`, `delivered`, `delivery-failed`, `unneeded`, `replanned`, `readmitted` |

- `planned` carries `attempt`, `assignmentCount` and `assignments`. From the second try it also has `answers`, the finding codes Planner acted on, and `changes`, the assignments added and removed.
- `rejected` carries `findings`. Each has a `code`, an optional `reason`, reference IDs and parameters. Dependency findings include the hidden slot ID and its deadline under `params.requiredBy`. They are the reason for the next try.
- `approved` has `comparedPlans`, the number of other plans this one was checked against.
- `blocked` and `replanned` list the missing `slotIds`. `blocked` also has `waiting`, the pieces held back by each gap. `replanned` has `redatedCount` when unanswered pieces got new dates.
- `released` has `because`: `more-urgent` and `cannot-use-yet` name the need the help went to in `forNeedId`, and `no-longer-needed` means a hidden piece lost its reason. The partners involved had not confirmed.
- `unneeded` names a confirmed `partner` who now holds more than the plan needs, or a piece it does not need at all. It is sent once. `kept` names a confirmed `partner` whose help would finish a more urgent need, alone or together with other confirmed help. Then there is one event for each confirmed offer involved. Both are for a person to decide, and nothing changes until then.
- `candidates` counts offers that can fill a requested piece before their own requirements are checked.

For measured planning times and confidence intervals, see [the saved evaluation](../../bench/results/summary.json). The initial 18-need sample ran in under one second on the development Mac. Power, internet, language, companion coverage and transit are simulated commitments. This engine models availability dates and one hour for each class. Facility load, per-person sessions and real-world fulfilment need additional evidence.
