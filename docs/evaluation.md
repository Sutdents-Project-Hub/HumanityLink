# Evaluation

**Question.** How many needs can be met completely when partners are combined, compared with matching one giver to one need?

## Setup

200 seeded worlds, each with needs and offers drawn from the same capability and country tables but separate from the demo data. Every method gets the same worlds.

| Method | What it may do |
| --- | --- |
| One giver | One organization must meet the whole need |
| Best match per piece | Closest offer for each asked slot, no hidden pieces, no review |
| Swarm | Several partners, hidden pieces, review and up to five tries. In these worlds no plan needed more than three |
| Exact solver | Tries every combination on 32 small worlds, as a ceiling |

An independent checker decides whether a plan would work, using rules that all methods are told apply. Report two numbers: needs that **look** complete, where every requested item has a giver, and needs that **are** complete under the checker. The gap is the point of the project. The swarm has a small gap too: plans that still miss a hidden piece look complete by this measure, and the swarm marks them as blocked.

After planning, remove one random partner and measure recovery: finished plans hit, finished plans restored, confirmed pieces kept, pieces changed. The partners left in a finished plan count as confirmed, and every method may ask them for more.

`restored` is the mean number of plans per world that were finished before, lost the partner and were finished again. It is not a recovery rate. `finishedHit` is the matching number of finished plans that lost the partner, so the rate is one divided by the other.

## Measures

Needs fully met, people served, urgent needs met, partners per need, cost, days, share of local help, recovery, planning time. Give the mean, a 95% interval from paired bootstrap over worlds, and cases where the swarm lost.

Fix parameters before the full run and record them with the results. `scripts/experiment` writes `web/bench/results/*.json`, and the Results screen reads those files. No number is typed by hand. Keep the full run under about one minute per worker by splitting seeds.

## Results

Version 5 of the protocol, 200 worlds, 568 needs. The Results screen shows the same files with intervals.

| Per world | One giver | Best match per piece | Swarm |
| --- | --- | --- | --- |
| Needs that look complete | 1.460 | 2.250 | 2.500 |
| Needs fully met | 0.435 | 0.690 | 1.980 |
| People served | 6.6 | 10.2 | 30.2 |
| Finished plans hit by the drop-out | 0.280 | 0.430 | 1.305 |
| Of those, restored | 0.055 | 0.145 | 0.430 |

- The swarm met 1.55 more needs per world than one giver (95% interval 1.41 to 1.69) and 1.29 more than the best match per piece (1.15 to 1.43). It met fewer needs than another method in no world.
- Over all worlds, the best match per piece has 450 plans that look complete and 138 that work. The swarm has 500 and 396, and it marks the other 104 as blocked.
- On the 32 small worlds, the swarm completed the same number of needs as the exact solver. That is all this comparison shows. In three of those worlds the exact solver reached more people, because it prefers larger groups when the number of needs is equal and the swarm does not.
- The swarm restored 86 of 261 finished plans that lost a partner. The other 175 could not be finished with the supply that was left. A one-off exhaustive search, not kept in this repository, confirmed it for each of them.

### What changed since version 4

Version 4 reported 391 needs met by the swarm. Its checker had the same blind spots as the engine, so both accepted plans that would not work:

- a remote class at a site without power
- a projector with no plug or voltage recorded
- a class on a weekend that nobody had agreed to

It also accepted rooms and in-person help from places other than the site, and refused voltage converters whose output was inside the range the equipment takes. Under the corrected checker the version 4 plans meet 382 needs and the version 5 plans 396. Nine more needs are met because a plan that cannot be finished no longer holds help that would finish another, and five classes moved from a weekend to a weekday. Sharing also removed the three worlds where a simpler method met more needs. Urgent needs met fell from 195 to 193, because some earlier plans had no power. The two simple methods kept their numbers.

The engine and the checker were written for the same project, so another shared blind spot is possible. Agreement between them is not proof.

## Reading needs

How often does the rule-based reader fill in a request correctly, and how often does it fill in something the text does not say? The second is worse, because an empty field only costs one question.

`pnpm need:check` scores ten fields per sentence against labels and writes [need-reading.json](../web/bench/results/need-reading.json), with every miss listed. `tuned` holds 130 English and Chinese sentences used while writing the rules: spoken, misspelled, contradictory, half complete, unrelated and hostile. A test keeps its wrong count at zero. `heldOut.firstRun` holds 30 sentences scored once, before they led to any change, and is the number to quote for new text. It did contain wrong fields. `heldOut.current` is the same set after those were fixed, so it is no longer independent.

The same author wrote the rules and all sentences, so real messages will be harder. This is why a person confirms every card. The model reader uses the same sentences through `pnpm model:check` and has not been run, because no key is available.

## Reading offers

`pnpm offer:check` compares the form read from each sentence with a label for its four fields: kind, quantity, country and days until ready. It writes `web/bench/results/offer-reading.json`. A field is correct, blank (the text had it) or wrong (the text does not support it). A blank costs one answer. A wrong value can hide a gap.

`tuned` holds English and Chinese sentences used while writing the rules, including those of an independent review, so its score says nothing about new text. `heldOut` holds two rounds of 40 sentences, half ordinary and half hard, written with their answers after the reader was frozen. `firstRun` is the number to quote. It is recorded once, with its date and the version of the reader, and never replaced. `current` is the same round after later fixes and no longer independent. `before` is the reader at commit `1df42ae` on the same sentences.

In both first runs no ordinary sentence got a wrong value, and several hard ones did. Those were requests, refusals, a dropped plan, broken equipment and things the form does not cover. The person who writes the offer must therefore still confirm the form.

## What this cannot show

The worlds are invented and the checker uses our own dependency rules, which favours a method that knows them. Load on the power supply, the time each person needs and real delivery are not modelled. Results show the value of combining and checking under those rules. They do not predict real aid outcomes.
