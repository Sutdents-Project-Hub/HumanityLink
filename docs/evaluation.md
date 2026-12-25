# Evaluation

**Question.** How many needs can be met completely when partners are combined, compared with matching one giver to one need?

## Setup

200 seeded worlds, each with needs and offers drawn from the same capability and country tables but separate from the demo data. Every method gets the same worlds.

| Method | What it may do |
| --- | --- |
| One giver | One organization must meet the whole need |
| Best match per piece | One offer for each asked slot: the closest that covers all of it, or else the closest. No hidden pieces, no review |
| One giver, checked | The planner and reviewer of the swarm, hidden pieces included, but one organization must supply the whole need |
| Swarm | Several partners, hidden pieces, review and up to five tries. In these worlds no plan needed more than three |
| Exact solver | Tries every combination on 32 small worlds, as a ceiling |

An independent checker decides whether a plan would work, using rules that all methods are told apply. Report two numbers: needs that **look** complete, where every requested item has a giver, and needs that **are** complete under the checker. The gap is the point of the project. The swarm has a gap too: plans that still miss a hidden piece look complete by this measure, and the swarm marks them as blocked.

The checker gives every class, remote or in person, a full hour that the site can use. It comes after everything the class needs is there, on a weekday inside the opening hours, and before the deadline. Other help is on time until the end of the day it is due. [Dates and classes](architecture.md#dates-and-classes) has the exact rules.

After planning, remove one random partner and measure recovery: finished plans hit, finished plans restored, confirmed pieces kept, pieces changed. The partners left in a finished plan count as confirmed, and every method may ask them for more. The partner is drawn from those the method uses, so methods can lose different ones, and their recovery numbers are not a direct comparison.

`restored` is the mean number of plans per world that were finished before, lost the partner and were finished again. It is not a recovery rate. `finishedHit` is the matching number of finished plans that lost the partner, so the rate is one divided by the other.

## Measures

Needs fully met, people served, urgent needs met, partners per need, cost, days, share of local help, recovery, planning time. Give the mean, a 95% interval from paired bootstrap over worlds, and cases where the swarm lost.

Fix parameters before the full run and record them with the results. `scripts/experiment` writes `web/bench/results/*.json`, and the Results screen reads those files. No number is typed by hand. Keep the full run under about one minute per worker by splitting seeds.

## Results

Version 6 of the protocol, 200 worlds, 568 needs. The Results screen reads the same files, with intervals.

| Per world | One giver | Best match per piece | One giver, checked | Swarm |
| --- | --- | --- | --- | --- |
| Needs that look complete | 1.460 | 2.430 | 1.445 | 2.450 |
| Needs fully met | 0.435 | 0.755 | 0.680 | 1.935 |
| People served | 6.6 | 11.0 | 10.2 | 29.5 |
| Finished plans hit by the drop-out | 0.280 | 0.460 | 0.420 | 1.265 |
| Of those, restored | 0.055 | 0.150 | 0.055 | 0.425 |

- Per world, the swarm met 1.500 more needs than one giver (95% interval 1.365 to 1.635) and 1.180 more than the best match per piece (1.045 to 1.315). It met fewer needs than another method in no world.
- One giver, checked, separates the two ideas. Finding hidden pieces and reviewing raises one giver from 0.435 to 0.680. Combining partners on top of that adds another 1.255 (1.125 to 1.390).
- Over all worlds, the best match per piece has 486 plans that look complete and 151 that work. The swarm has 490 and 387, and it marks the other 103 as blocked.
- On the 32 small worlds, the swarm completed the same number of needs as the exact solver. That is all this comparison shows. In three of those worlds the exact solver reached more people, because it prefers larger groups when the number of needs is equal and the swarm does not. For the same reason one checked giver reached more people than the swarm in one of the 200 worlds, 26 against 14.

### Restored plans

253 finished plans of the swarm lost a partner, and it restored 85 of them **at the same time**. That does not mean each of the other 168 was impossible. `pnpm recovery:check` repeats the same drop-outs with an exhaustive search and writes [recovery.json](../web/bench/results/recovery.json):

- 92 could be finished if each were the only one to repair.
- At most 85 fit at the same time. In six worlds, several of these plans need the same remaining supply.

The search keeps every piece that other partners confirmed, lets them give more, and treats help held by plans that were never finished as free. The file lists these conditions and the six worlds.

### What changed since version 5

The version 5 files are in the history of `web/bench/results`.

| Needs fully met, all worlds | Version 5 | Version 6 |
| --- | --- | --- |
| One giver | 87 | 87 |
| Best match per piece | 138 | 151 |
| One giver, checked | | 136 |
| Swarm | 396 | 387 |
| Exact solver, 32 worlds | 40 | 40 |

- **Checker.** It used to give an hour to remote classes only. A class in person passed even when the site had no usable hour left before the deadline, for example only a weekend. Now every class gets an hour. A day also means the calendar day at the site everywhere, where some rules counted 24 hours.
- **Swarm.** It follows the same rules, and meets nine needs fewer. Urgent needs met went from 193 to 188.
- **Best match per piece.** It used to take the closest offer even when that covered only part of a piece. It now prefers one that covers all of it, which makes it a stronger comparison.

The engine and the checker were written for the same project, so another shared blind spot is possible. Agreement between them is not proof.

## Reading needs

How often does the rule-based reader fill in a request correctly, and how often does it fill in something the text does not say? The second is worse, because an empty field only costs one question.

`pnpm need:check` scores ten fields per sentence against labels and writes [need-reading.json](../web/bench/results/need-reading.json), with every miss listed. `tuned` holds English and Chinese sentences used while writing the rules: spoken, misspelled, contradictory, half complete, unrelated and hostile, and since the second review also requests that are over, quoted, made up or waiting for a decision. A test keeps its wrong count at zero. `heldOut` (round 1) and `rounds` (round 2 on, half ordinary and half hard) hold sentences written with their answers after the rules were frozen. `firstRun` is scored once, before a round leads to any change, is never replaced, and is the number to quote for new text. `current` is the same round after its misses were fixed, so it is no longer independent.

| First run | Sentences | Fully correct | Fields correct | Fields blank | Fields wrong |
| --- | ---: | ---: | ---: | ---: | ---: |
| Round 1 | 30 | 21 | 286 | 8 | 6 |
| Round 2, ordinary | 20 | 14 | 187 | 13 | 0 |
| Round 2, hard | 20 | 9 | 180 | 10 | 10 |

In round 2 no ordinary sentence got a wrong value, and several hard ones did: a need that somebody had already met, a count corrected later in the text, power that works half the day, and a thing the writer has enough of. Some of those were not asked about either. Each miss in `rounds` says so in `asked`.

The same author wrote the rules and all sentences, so real messages will be harder. This is why a person confirms every card. How a model does on the same sentences is under [Reading with the real model](#reading-with-the-real-model).

## Reading offers

`pnpm offer:check` compares the form read from each sentence with a label for its four fields: kind, quantity, country and days until ready. It writes `web/bench/results/offer-reading.json`. A field is correct, blank (the text had it) or wrong (the text does not support it). A blank costs one answer. A wrong value can hide a gap.

`tuned` holds English and Chinese sentences used while writing the rules, including those of an independent review, so its score says nothing about new text. `heldOut` holds three rounds of 40 sentences, half ordinary and half hard, written with their answers after the reader was frozen. `firstRun` is the number to quote. It is recorded once, with its date and the version of the reader, and never replaced. `current` is the same round after later fixes and no longer independent. `before` is the reader at commit `1df42ae` on the same sentences.

| First run | Sentences | Fully correct | Fields correct | Fields blank | Fields wrong |
| --- | ---: | ---: | ---: | ---: | ---: |
| Round 1, ordinary | 20 | 12 | 70 | 10 | 0 |
| Round 1, hard | 20 | 9 | 63 | 11 | 6 |
| Round 2, ordinary | 20 | 12 | 71 | 9 | 0 |
| Round 2, hard | 20 | 10 | 61 | 10 | 9 |
| Round 3, ordinary | 20 | 14 | 70 | 10 | 0 |
| Round 3, hard | 20 | 10 | 58 | 6 | 16 |

In all first runs no ordinary sentence got a wrong value, and several hard ones did. Those were requests, refusals, a dropped plan, broken equipment, things the form does not cover and, in round 3, laptops that were already gone, hearsay, help waiting for a signature and a text written for a lesson. The same author wrote the rules and the sentences, so real messages will be harder. The person who writes the offer must therefore still confirm the form.

## Reading with the real model

`pnpm model:check --all --save` sends every labelled sentence through the same functions the pages call, scores the card a person would get, and writes [model-reading.json](../web/bench/results/model-reading.json). Measured on 2026-12-25 with `gpt-6-luna`, `reasoning.effort: "low"`. Some sentences are never sent, because the rules find contact details or no live request in them, so there are fewer calls than sentences.

Each cell holds fully correct sentences, then fields correct / left to ask / wrong. The reader got a few more small corrections after these runs, for sentences outside these sets: the offers were read before all of them, the needs before the last ones. The rules still score the same on every set, and the model was not asked again. Each run in the file names the version that gave it.

| Sentences | Rules alone | Model joined with the rules |
| --- | --- | --- |
| Offers, tuned (386, 303 calls) | 386, 1544 / 0 / 0 | 386, 1544 / 0 / 0 |
| Offers, earlier rounds (120, 101 calls) | 106, 461 / 19 / 0 | 107, 463 / 17 / 0 |
| **Offers, new 2 (16, 12 calls), first run** | 11, 58 / 6 / 0 | 11, 58 / 6 / 0 |
| Needs, tuned (252, 200 calls) | 221, 2476 / 44 / 0 | 223, 2476 / 44 / 0 |
| Needs, earlier rounds (70, 60 calls) | 64, 692 / 7 / 1 | 61, 687 / 11 / 2 |
| Needs, new 1 (40, 38 calls) | 18, 367 / 32 / 1 | 20, 371 / 28 / 1 |
| **Needs, new 2 (28, 23 calls), first run** | 20, 268 / 11 / 1 | 21, 270 / 9 / 1 |

**Which sentences were new.** Only first runs say something about text nobody has worked with. `new 2` was written before the current checks and read once, after the code was finished. `new 1` was new for an earlier version of the reader, which got 21 of 40 fully correct against 18 for the rules, and has been used to change the code since. The earlier rounds are the held-out rounds of the two sections above. The rules had already been changed because of them before any model read them, so they were never unseen here. `firstRun` in the file keeps the first run of each new set with its version, `earlier` keeps the runs of older versions and `replayed` a set of stored answers read again by commit `4d16d8a`.

**The model helps little.** With the current checks it adds at most two fully correct sentences per set, nothing on the new offers, and is worse on the earlier needs. An independent review showed that an invented answer could put wrong values on the card: a number of people as a number of laptops, a resource that is asked for as one that is there. The checks now judge every quote in its full sentence ([architecture](architecture.md#what-a-model-may-change)). That also costs right values: the older version with looser checks had 226 tuned needs fully correct and 2 wrong fields, the current one 223 and none.

**Where it does help.** Later the same day the model was allowed to suggest what an unknown thing in an offer is, as a question. It fills no field, so the table stays as it is. We wrote ten offers and looked at the answers once. It suggested the right kind for all five things the rules have no word for (refurbished notebooks, beamers, a mifi, Lenovo Yogas, 翻新機), with the right count where one was written, and suggested nothing for whiteboards, bicycles and paper notebooks. The rules read the other two. The question is also asked when no word of giving stands beside the thing, as in "14 refurbished notebooks we no longer use", and never when somebody asks for it. A few sentences are an example, not a measurement.

**Where it is worse.**

- The model also says whether a message still stands, and the page then asks before it shows the card. Three requests that our labels count as live are asked about that way: a friend's in India, a neighbour's in Busan, and "I am writing a story about a school in Kenya". In the last run "What time is it in Nairobi?" was asked about as well. One tap brings back what the rules read. In these sets it found no dead request that the rules had missed.
- Of the wrong fields in the last three rows, one comes from the model: "children" for a daughter aged 11, where our label says nothing. The others are the rules' own. One of those is "Hakka" for a grandmother who speaks only Hakka, which our label forgot. Labels are not changed after a run.
- One tuned sentence is now left open on purpose. It starts with an order to the reader, and nothing after such words fills a field. That is why the rules alone went from 222 to 221.

**Steadiness, cost and time.** Five fixed offers and five fixed needs were read five times by the code before those last changes: all correct every time. No call in the runs above went without an answer. A request costs about US$0.00028 and an offer US$0.00016. In runs earlier that day the median answer took 1 to 2 seconds and the slowest about 6.

**What this does not show.**

- One author wrote the sentences, the rules and the checks. Real messages will be harder. `new 2` is small: 28 requests and 16 offers.
- Each large set was read once with the current code, from one computer. Answers vary a little between runs. No other model or effort was measured.
- The tests that try to mislead the reader use invented answers from a fake server (`web/scripts/model-answers.test.ts`). They cover the cases of the review and combinations of them, not every possible answer.

## What this cannot show

The worlds are invented and the checker uses our own dependency rules, which favours a method that knows them. Load on the power supply, the time each person needs and real delivery are not modelled. Results show the value of combining and checking under those rules. They do not predict real aid outcomes.
