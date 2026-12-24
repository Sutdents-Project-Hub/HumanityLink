# Evaluation

**Question.** How many needs can be met completely when partners are combined, compared with matching one giver to one need?

## Setup

200 seeded worlds, each with needs and offers drawn from the same capability and country tables but separate from the demo data. Every method gets the same worlds.

| Method | What it may do |
| --- | --- |
| One giver | One organization must meet the whole need |
| Best match per piece | Closest offer for each asked slot, no hidden pieces, no review |
| Swarm | Several partners, hidden pieces, review and up to three attempts |
| Exact solver | Best possible answer on small worlds, as a ceiling |

An independent checker decides whether a plan would work, using rules that all methods are told apply. Report two numbers: needs that **look** complete, where every requested item has a giver, and needs that **are** complete under the checker. The gap is the point of the project. The swarm has a small gap too: plans that still miss a hidden piece look complete by this measure, and the swarm marks them as blocked.

After planning, remove one random partner and measure recovery: needs restored, confirmed partners kept, pieces changed.

## Measures

Needs fully met, people served, urgent needs met, partners per need, cost, days, share of local help, recovery, planning time. Give the mean, a 95% interval from paired bootstrap over worlds, and cases where the swarm lost.

Fix parameters before the full run and record them with the results. `scripts/experiment` writes `web/bench/results/*.json`, and the Results screen reads those files. No number is typed by hand. Keep the full run under about one minute per worker by splitting seeds.

## Reading needs

How often does the rule-based reader fill in a request correctly, and how often does it fill in something the text does not say? The second is worse, because an empty field only costs one question.

`pnpm need:check` scores ten fields per sentence against labels and writes [need-reading.json](../web/bench/results/need-reading.json), with every miss listed. `tuned` holds 130 English and Chinese sentences used while writing the rules: spoken, misspelled, contradictory, half complete, unrelated and hostile. A test keeps its wrong count at zero. `heldOut.firstRun` holds 30 sentences scored once, before they led to any change, and is the number to quote for new text. It did contain wrong fields. `heldOut.current` is the same set after those were fixed, so it is no longer independent.

The same author wrote the rules and all sentences, so real messages will be harder. This is why a person confirms every card. The model reader uses the same sentences through `pnpm model:check` and has not been run, because no key is available.

## What this cannot show

The worlds are invented and the checker uses our own dependency rules, which favours a method that knows them. Results show the value of combining and checking under those rules. They do not predict real aid outcomes.
