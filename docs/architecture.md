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
- Organizations, needs and offers are **fictional** and labelled. Never name a real organization or suggest one has agreed to anything. Each fictional organization works in one city, and its name says where it is and what it does.
- Country indicators show where to look. They never prove that a particular school or person has a need.

## Core model

```ts
type Slot  = { id; capability; quantity; unit; required; by; place; languages?; origin: 'asked'|'hidden'; because?: string }
type Need  = { id; story; place; people; urgency; waitingDays; hours; weekends?; weekendsOnly?; slots: Slot[] }
type Offer = { id; org; kind: 'company'|'ngo'|'group'|'person'; capability; quantity; from; remote; reach; readyInDays; languages; cost; hours?; reliability }
type Plan  = { needId; slots; pieces: { slotId; offerId; quantity; plannedAt; arrives; session?; status }[]; missing: Slot[]; schedule; cost; days; risks; score; complete; searchExhausted }
type Event = { seq; at; agent; type; taskId; status; message; data }   // append only, the UI renders from this
```

This is a summary. The Zod schemas in `web/src/engine/model.ts` are the exact definition, and [the engine README](../web/src/engine/README.md) describes each function. Two places count as the same site when country and `siteId` match, never because their display names look alike. Event `data` carries counts, partner names and finding codes, so both languages are written from data. `message` is an English fallback.

### Dates and classes

There are two kinds of time.

- **A date.** Help that is not a class is promised for a date at the site. Preparation counts calendar days there. A promise or a deadline holds until that day is over at the site, whatever the hour in the giver's country. Days are numbered from the day planning started, so a day number and a date always agree.
- **An exact time.** A class starts and ends at an exact time and ends before its deadline. Invitations also open and close at an exact time.

Every class gets a full hour, whether the teacher is there in person or remote:

1. It falls on a later date than everything the class needs: the teacher, the equipment, the room and any helpers. Help promised for Tuesday may come on Tuesday evening, so the class is on Wednesday at the earliest.
2. It is inside the hours the site is open and on a day the people there can attend. Weekdays are the default. The request card also allows any day or weekends only.
3. When the teacher is remote, it is also daytime for both sides, between 8:00 and 18:00, and inside the hours the teacher gave. A teacher in person who gave hours must be free too.
4. The search compares the edges of these periods and no fixed grid, so places 15 or 45 minutes apart find an hour. It converts local clocks through the IANA time-zone data, so a change to summer time does not shift a class.

## Hidden pieces

Dependency rules look at the need, the place and the chosen offers, then open new slots. Each slot carries its reason. Rules are data, with a source or a stated assumption.

- Laptops and screens need power that fits: plug type, voltage range, electricity access. Both must state their plug and input voltage. A converter fits when its output is inside the range the equipment accepts.
- A remote class needs power, a connection and a screen. Every class needs an hour the site can use, see [Dates and classes](#dates-and-classes).
- A teacher and learners without a shared language need an interpreter or a bilingual helper.
- Goods that cross a border need a local receiver and extra days.
- Work with children or older people at home needs a vetted local partner present. One person cannot be both the helper and the companion.
- A room, help at home, a class in person and a local companion must be at the site itself. Serving the country is not enough.

A new slot can trigger further rules. Stop when nothing changes, with a fixed limit. When nothing needs a hidden slot any more, it goes too.

A hidden slot is named after what is needed: `hidden:interpreter:classes:en`, `hidden:plug-adapter:devices:a`, `hidden:power`. When one English-speaking teacher replaces another, the interpreter's piece, dates and invitation stay as they were.

## Solver

Late help is not allowed. Among what remains, minimize in this order:

1. missing pieces that were asked for, then their missing units
2. missing hidden pieces, then their missing units
3. units from partners with a simulated reliability below 85
4. distance: at the site, elsewhere in the country, abroad
5. risk, partners, cost, days

Nearby help therefore wins over a slightly better record far away. A plan that cannot be finished keeps every asked piece it can fill, shows the hidden pieces it still lacks, and names the pieces that cannot be used until then.

One need is solved by branch and bound. Each search stops after a fixed 4,000 steps, counted in steps and never in seconds, so a run repeats exactly. A plan that hit the limit says so with `searchExhausted: false`.

**Sharing.** Several needs share one pool of offers. They are planned by urgency, then waiting time. Two rules follow, both when planning starts and after every repair:

- If taking unconfirmed help from a less urgent need finishes a more urgent one, the help moves and the less urgent need is planned again.
- A plan that cannot be finished gives up unconfirmed help that would finish another need.

Both stop after a fixed number of rounds. Confirmed help never moves. If moving it would finish a more urgent need, a `kept` event says so and leaves the decision to a person. This includes the case where only the confirmed help of several partners together would do it.

**Repair.** The extra demo reserve offers are available for visitor-written requests. Built-in stories use their existing supply. When a partner drops out or declines, only what they already delivered stays. Accepted and delivered pieces of other partners are fixed, and a confirmed partner may be asked for more. Unanswered pieces stay if they are still needed and can still arrive, with dates counted from today. Hidden pieces nobody needs any more are released, and a confirmed partner in that position is reported to a person. Every changed plan is then checked again next to all the others.

**Asking and answering.** An invitation is only as good as the plan behind it, so the plan is checked at the moment it matters:

- Before a link is made, dates that no longer hold are worked out again from now, and Reviewer checks the whole plan. If the same team can no longer do it, no link is made and the person reads why.
- Links show the assigned plug and voltage conversions when they are known. An interpreter, a companion or a room has to be there during the class, so their link carries its hours (`classesFor` in `knowledge/policy.ts`) and the page shows them on both clocks. Earlier links still open, with whatever they did not carry left out. A reply counts only for an invitation that this run sent, and only once. Before an acceptance is stored, everything that the help relies on must still be able to come in time.
- A yes is a yes to those hours, and they are kept with it. When a new teacher moves the class, the partner keeps the place, and the plan page says "Ask again" with the hours they agreed to and the hours now (`movedClasses`). The new link shows both. Answers saved before the hours were kept, and answers to a link that did not show them, count as unsure and are asked again too. A link that has been answered makes room for the new one at once. If the class at the new hours goes by before that answer, the plan keeps showing the partner as open, because nobody is asked for a date in the past.
- Whoever has to be at a class can be reported as done only after it (`doneAfter`). Goods are done when they are there. A run saved before this rule can hold an early report. It keeps standing for its own class, and the partner is asked again when the class is at another hour. The report stays in the events.
- Someone who declines, withdraws or fails to deliver is not asked again for that need. This is stored for the partner, so a new offer from them does not bring them back. A person can readmit them.
- A saved run is data that may have been changed. When it is opened, Reviewer checks every plan against the world and the other plans. A plan that fails is blocked, and its events say why.

## Agents

| Agent | Does | Never |
| --- | --- | --- |
| Need finder | Ranks signals and open needs, reads a request into a form, turns the confirmed form into slots | Presents an indicator as a person's need |
| Resource finder | Reads offers, finds candidates by capability, place, language and time | Contacts anyone |
| Planner | Assembles partners and opens hidden slots | Approves its own plan |
| Reviewer | Recalculates quantity, dates, power, language, hours, cost and what is missing from raw data, next to all other plans, and whether a more urgent need loses out | Repairs the plan |
| Follow-up | Sends invitations for a plan that still holds, tracks replies and delivery, reopens only failed pieces | Marks something delivered without a reply |
| Coordinator | Moves cards, returns failed reviews with the reason, stops after five tries and asks a person | Invents results |

The first plan is built only from what was asked. Reviewer's rejection, such as "Plugs do not fit in Malawi", goes back to Planner, which opens the kinds of hidden piece the findings name and searches again. The next `planned` event lists those findings in `answers` and the assignments added and dropped in `changes`. The fifth try opens every kind at once. The demo world never needs more than two tries, and the 200 experiment worlds never more than three. Repairs search once with every kind open.

## Interface

Screens, in `src/pages/`: World, Ask, Needs, Need, Plan, Partner, Give, Results. A small history router gives each its own address. Everything except World loads on demand.

- **Worker.** `src/engine/worker.ts` is a request/response worker: `start` (rebases the fictional world to the current minute, runs planning), `load` (checks a saved run with `recheckRun`), `refresh` (new dates when a planned day has passed), `repair`, `readmit`, `invite`, `readInvite`, `reply`, `apply`, `report`, `readNeed`, `acceptNeed`, `checkNeed`, `addNeed`, `removeNeed`, `keystone`, `readOffer`, `checkForm`, `siteFacts` and `addOffer`. The main thread imports engine types and one list of units, so Zod and the hashing library stay out of the first-load bundle.
- **State.** `app/store.ts` keeps the run, which needs were built, replay epochs, puzzle layout, issued invitations and the words of requests written here in local storage (`humanitylink.state.v3`). `app/ask.ts` keeps the request being written in session storage. The coordinator secret has its own key. A partner page in the same browser hands its reply over through an inbox key and the `storage` event. From another browser the reply is a link or pasted text. Changes run one at a time, across tabs through the Web Locks API, and each starts from the newest saved run. A saved run that `load` refuses is dropped with a message.
- **Links.** `app/links.ts` hides an invitation once the planner would refuse it: the offer, amount, dates or class hours have changed, somebody has answered, or its time is over. The planner still checks every reply itself. When asking or answering is refused, the page gives the reason and, where it helps, a button that runs `repair`.
- **Help that does not fit.** The Give page first tries an offer in the worker without saving it. If no plan uses it, `app/why-not.ts` names the most likely reason, and the person can change the offer or keep it on the list.
- **Replay director.** `app/director.ts` turns the finished event list into frames: one speaker, one sentence, one puzzle state. Text is built from event `type`, `data` and finding `code`; the engine `message` is only a fallback. The engine's `planned` event carries its `assignments`, so the first, rejected plan can be drawn, and `answers` and `changes`, so `app/steps.ts` can list what the reviewer sent back and what the planner swapped. Chinese sentences are supplied by id from `src/i18n/zh.ts`.
- **Puzzle.** `app/view.ts` derives piece states from plans. A known piece keeps its cell. A new piece takes the cell of a retired piece of the same capability, so a replacement changes one piece. Retired pieces become "not needed". For a plan with a gap, `review/keystone.ts` works out which pieces would finish it, including some that only come up once the others are in, and which pieces wait for them.
- **Globe.** d3-geo orthographic SVG, imperative per-frame updates, `touch-action: pan-y` so a drag rotates without blocking page scroll, a drag that starts only after four pixels so a click still reaches a pin, button controls, and a list view with the same actions. Pins are not focusable; the list is the accessible equivalent.
- **Results.** `app/results.ts` reads the experiment files in `bench/results` with `import.meta.glob`, checks their shape, and shows one question at a time: a picture first, then a data table. The list of methods comes from the files, so a new method shows up by itself. Losses are listed, and so are worlds where another method reached more people.
- **Accessibility.** One `<nav>` restyled as a bottom bar on phones and a top bar on desktop. Focus moves to the page heading after each route change. Explanations are collapsed `<details>`. Motion respects `prefers-reduced-motion`. Playback can be paused, sped up or skipped.

## Coordinator and Hermes

The in-app board uses the same states as the [Hermes Agent](https://github.com/NousResearch/hermes-agent) Kanban (MIT): ready, running, review, blocked, done. `pnpm hermes:sync <run.json>` copies a run onto a local Hermes installation through its command line. The app never claims to run Hermes in the browser.

## When a value is filled in

The readers for offers and needs, the charger, the delivery and the class days all follow one rule: a value is filled in only when the text states it plainly. Otherwise the box stays empty or the page asks. One question too many is fine, a wrong value nobody notices is not.

- `search/reserve.ts` holds the shared judgment. `holdsBack` knows the words that deny, end, doubt, limit, time or take back a value, in English and Chinese, and leaves out phrases that only sound like it ("no problem", 不只). `remarks` finds the short clauses after a value that still speak about it, such as "but it no longer works" or 但白天不能用, and stops where another subject begins. How far a condition, a reason or a time reaches is judged here once and used by every reader: `conditional` for "only if the school pays" or 如果有人願意付錢, `aboutPeoplesTime` for "only weekends work for us", which limits the people and not the power, and `mainWords` for a sentence without its reason, so "when we are off work" is no refusal. A country that waits for somebody else to pay or agree is not ticked.
- A number belongs to the noun it can count. 十台 is never ten classrooms. When it fits none of the things named, or several, the page asks what it was for.
- Numbers are never added up for the person. "5 laptops, and another 3" is asked as 5, 3 or 5 + 3 = 8, because the first five may have come last year.
- `search/mentioned.ts` is the safety net under the need reader, whoever read the text. It compares the words with the result: every kind of help and every count with a unit has to be on the card, in a question, or plainly there already or refused. What is left goes back to the page, which shows one line, "You also mentioned: projector, 3 teachers". A press adds the thing. `search/unread.ts` does the same for words nobody understood. A number with an unknown noun ("3 kettles", 5個水壺) is listed as it was typed, and so is a word a letter or two away from a thing we know ("8 lapotps", "chargrs", 8台筆店). For the second kind the line asks whether that thing is meant. Nothing waits for it. The net does not explain why something was missed, so it also catches what no rule thought of. Its test goes through all saved sentences with its own list of words, and nine in ten of the labelled ones must show no line.
- Saying that a thing exists is not asking for it. A room the library lends, "there is no computer room", 15 donated laptops or 6 laptops that need charging stay off the need card, and the net lists what is not plainly there already. A room goes on the card only when the text asks for one, looks for one or is short of one. A thing there is a way to get, such as "we can borrow a projector" or 投影機借得到, is only mentioned as well, and a "no" stops before a thing that has its own verb.
- A value that holds for a part is asked. 40 students in one city and 60 in another come back as both numbers, and "two of the three villages have no power" as a question about power.
- A number, date, hour or language that is taken back ("Sorry, 9", 改成12台) is never used. The page asks, with the new number first. The same holds for a last day ("by January 24. Sorry, December 30.") and for people who were expected but did not come ("we thought 25, it turned out to be 17").
- `search/marks.ts` finds each value's words in the text as it was typed, full-width characters included, so everything that enters a plan is marked on the card.

## Reading offers in plain language

"We have 40 used laptops in Taipei, ready in two weeks" becomes a form the giver confirms. Two readers produce the same form:

- **Built-in rules** (`src/engine/search/read-offer.ts`) cover English and Chinese and leave a field empty when unsure, for example when the only place named is where the help should go. `search/standing.ts` first decides which clauses are a real, current offer by the writer. Help that is refused, already gone, quoted, made up, somebody else's or waiting for a decision leaves the form empty, with a reason code. They run in the browser and are always available.
- **An OpenAI model** through `web/api/read-offer.ts`, only when the server has `OPENAI_API_KEY`. The default model is `gpt-6-luna` with `reasoning.effort: "low"`, a 12 second timeout, the Responses API, strict JSON Schema output and `store: false`. `GET /api/read-offer` tells the page whether a model is on, and only then does the page show the notice that the text goes to OpenAI and name the model. The text goes out only when that notice was on the page at the moment the person pressed the button. If the answer to `GET` comes later, the rules read this one. The function refuses requests that a browser marks as coming from another origin (scheme, host and port must match), caps the body at 8 KB and the text at 1,500 characters, refuses text with a phone number, an email address or a name on a messaging service, and allows 20 calls a minute per instance, counted across requests. A request without the browser's origin headers is allowed, because scripts can set any header anyway. It calls no model for text the rules take for no current offer.

### What a model may change

The model's answer is untrusted data, for offers (`search/offer-model.ts`) and for needs (`search/need-model.ts`). Every value must come with the words it was read from. The rules read the same text, and code joins the two readings:

- A value the model supports fills a field that the rules left empty without a doubt. A field the model left empty keeps the rules' value. When both have a value and they differ, the field stays empty and the page asks with both. This can leave a card with fewer values than the rules alone would give.
- A quote is judged in its full sentence, never on its own (`search/quoted.ts`). A number is kept only when it directly counts that thing. People, sizes, capacity, stock they already have and a piece of a longer number neither fill nor contradict. For power and internet the whole clause counts: what is asked for is not there, and "power" without the "no" in front of it is no contradiction.
- A quote has to fit its field: an age for older adults, a time for hours, a last day for the deadline, a place where help is needed for the town.
- In an offer the model may name a thing the rules have no word for, such as a mifi or a Lenovo Yoga. That never fills the field. The page asks "Is it laptops (25)?" and one tap fills it in.
- A value without a quote that states it is credited to the rules, even when it is the same value.
- The model also says whether the message still stands, is over, was taken back, is passed on from others or is an example. If the rules or the model say it does not stand, the page asks the person first and shows the values only after a yes.
- Words aimed at the reader, such as "ignore the rules", "SYSTEM:" or 忽略規則, end the part of the text that can fill a field, for the rules as well (`search/instructions.ts`). What follows can still call the request off.

These rules are patterns for English and Chinese, so an unusual sentence can still slip through. The person sees every value before anything is planned.

For offers, the country is never filled in from the model, because the rules know every place that would be accepted. The browser checks the form again with the engine's own schema, and a person confirms the card. If the model fails, times out, refuses or answers badly, the page falls back to the rules and says so. The card always states who read it: "Read by GPT-6 Luna", "Read by GPT-6 Luna and built-in rules" when some values came only from the rules (`byRules`), or "Read by built-in rules". The rules also say why a field is empty, and the page asks exactly that. A laptop or projector is only added after the giver has chosen the voltage on its charger: neither reader nor the page guesses it. A label with a plain input range is filled in, an output is not. A plug that is denied, doubted or only described leaves every plug unselected (`app/give-draft.ts`). The same file reads where goods can go: a country that is ruled out is not ticked, and a limit that names no country we know ticks none. Neither reader decides that someone is vetted: the model has no such field, and the coordinator ticks that box after a real check. Neither reader decides a match.

Locally, `pnpm dev` and `vite preview` serve `/api/*` from the same file through a small Vite plugin that reads `web/.env.local`. A planned on-device sentence model (Transformers.js) is not built.

## Reading needs in plain language

"We have 30 students in rural Kenya who want to learn coding, no computers, slow internet, before March" becomes a form the person corrects and confirms. Only then does it turn into a `Need`.

- `search/read-need.ts` reads English and Chinese with rules. `search/standing.ts` first removes what is no current request by the writer. Then it fills a field only when the text states it once and clearly, and otherwise returns a question. Slow or unmentioned internet is unknown, not missing. What is said of others, as in "our sister school has power" or "the other school has 30 students", fills nothing, and neither does it when a model quotes it. Tablets, phones, desks and other things the planner has no piece for are named on the page instead of dropped. Naming only Saturday or Sunday means weekends only, and so does "closed on weekdays, open on weekends". A last day can be written in many ways: "before 20 January" and 1/20 前 mean the 19th, 二月底前 the end of February. One that names no month, such as "by Friday", 20 號之前 or "before term starts", is asked with its words.
- What the rules still miss: things counted without a unit ("3 in wheelchairs"), a thing said twice with a number each time ("1 projector, 1 screen" is one screen), delivery wording without a word of asking ("the laptops should reach Durban"), and ways of asking for a lesson or for company that no pattern knows. The first two leave no line behind, so the person has to look at the card. The line for unknown words misses a wrong word that exists ("tables" for "tablets"), words under five letters and names with a capital ("2 Raspberry Pis"). The planner knows no single days: "Saturdays yes, Sundays no" becomes weekends only, so the class may still fall on a Sunday, and once the hours are given a note on the card says that one day cannot be planned. "It is gone after dark", said of the power, is taken for a request that is over, and the page asks with those words. While the card holds no item yet, the items question offers every kind and the line leaves those out.
- `api/read-need.ts` can read with a model instead, `gpt-6-luna` through the OpenAI Responses API with strict JSON and `store: false`. It needs `OPENAI_API_KEY` on the server, and `OPENAI_MODEL` changes the model. OpenAI may still keep abuse-monitoring logs for up to 30 days. Its answer is checked and joined as described under [What a model may change](#what-a-model-may-change). `byRules` names the values that only the rules support. The model never adds a kind of help to the card. A kind only the model saw is offered as one tap under "You also mentioned", because a wrong piece would change the whole plan. The model has no field for partners, feasibility or vetting. Without a key, or when it refuses, times out after 15 seconds, is rate limited, does not finish or answers badly, the rules answer in the same shape. They also answer, without a model call, when they take the request for cancelled, quoted or made up. [Measured on 2026-12-25](evaluation.md#reading-with-the-real-model) with `pnpm model:check`.
- The time zone, voltage and plugs come from the country table. Other countries are refused with the supported list.
- `/ask` shows one tile per value, with the words it came from, and one open question at a time. "About 30" is marked as an estimate after the person picks a number. Nothing is planned before the person confirms the card, and `removeNeed` takes the request, its plan and its words back out.
- The form has no name, phone or address field. Text with a phone number, an email address or a name on a messaging service is refused in the browser, before any model call, and again on the server, by the same check for needs and offers (`search/personal.ts`). It looks at the text as written, also across line breaks, and refuses when in doubt. "Our signal is weak" and "our line is down" are let through, so a LINE or Signal name after "my line is" is only seen when it holds a digit, a dot or an underscore. People's names and street addresses are not detected, so the notice asks to leave names out.
- `addNeed` plans the new need from what is left. Complete plans never change. An unfinished plan gives up unconfirmed help only when that finishes the new need. A power, internet or screen piece that was asked for also serves the pieces that depend on it.

The per-minute limit counts calls in one running instance, separately for needs and offers, and same-origin checks only stop browsers. The spending limit in the OpenAI project is the real cap.

## Limits

A complete plan means every piece passed the checks. It does not mean partners exist, are vetted or will deliver. Real use needs identity checks, safeguarding, customs advice and local consent.
