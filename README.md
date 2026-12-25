# HumanityLink

**Help that is nearby is not always help that works.** The laptops are ready, but the plugs do not fit, nobody is there to receive them, and the teacher is asleep when the class starts. HumanityLink finds those hidden gaps, then puts several incomplete offers together into one plan that can really happen.

A GenHacks 2026 project. Everything in the public demo is **simulated**: the organizations, offers, replies and deliveries are invented, and nobody is contacted. Country shapes, plug types, voltages and indicators are real data.

![The first screen: the claim, a puzzle of a computer class with pieces from several countries, and a box to ask for help](docs/images/world.png)

## What you can do

A school near Mzuzu, Malawi has no computers. In this story, no partner has all of it: laptops, plug adapters, power, a teacher and a safe adult. It takes about a minute:

1. **Press "See how it gets solved".** The need is a picture with empty puzzle pieces, and it starts to fill.
2. **Watch the plan being sent back.** The first plan looks complete and fails. The laptops from Taipei are an older model: their plugs do not fit, and their chargers only take 100–120 V. A picture shows why. Then the pieces nobody asked for appear in yellow.
3. **Ask the partners.** Every partner gets a private link with only their own part. Open one and answer as them. Their piece turns solid in the plan.
4. **Press "Someone dropped out".** Only that partner's piece falls out and is replaced. If nobody can fill it, the page says what would finish the plan and which pieces wait for it. A partner who left can be asked again.

![A plan being sent back because a plug does not fit the socket](docs/images/team.png)

Then try your own:

- **Ask for help in one sentence.** The page shows what it read, marks the words it used, and asks one short question for each thing that is still open. After you confirm, your need becomes a puzzle too. If the invented partners cannot fill it all, the page lists what would finish it: bring that piece yourself, ask for less, or name a later day. It stays in your browser until you delete it.
- **Give something.** One study group starts without its laptops. Describe what you have, look at the charger, and the page tells you when you were the missing piece. If your help would not fill the gap, it says why before anything is added.

The same screens work in **English** and **Traditional Chinese**, on a phone, a tablet and a desktop, with a keyboard, and without an account or an API key.

| Plan | Partner link (phone) | Results |
| --- | --- | --- |
| ![The plan: the picture so far, and who has said yes](docs/images/plan.png) | ![A partner page on a phone, with one puzzle piece](docs/images/partner-phone.png) | ![One question from the saved experiment, drawn as ten small puzzles](docs/images/results.png) |

## Where the AI is

Planning and checking are ordinary code: the same input always gives the same plan, and every rule can be read. The five helpers on screen are the steps of that program, not five chatbots. A language model has one job, reading what people write, and it is optional. Its answer is checked, shown to the person and never decides a match. The page always says who read the words.

## Run it

Needs Node.js 22.18 or later and pnpm 10.34.9.

```sh
cd web
pnpm install --frozen-lockfile
pnpm dev          # http://localhost:5183
```

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:e2e` (Playwright: the demo and a request of your own, by mouse, by keyboard and on a phone, plus an accessibility sweep of every screen in both languages at 390, 768 and 1440 pixels). See [web/README.md](web/README.md).

## Limits

- Simulated data and recorded runs are labelled where they appear. A complete plan means every piece passed the checks. It does not mean real partners exist, are vetted or will deliver.
- The Results page reads saved experiment files from `web/bench/results`. They come from invented worlds and a checker that shares our dependency rules. They show the value of combining and checking, not real aid outcomes. The page lists every world where another method met more needs (none in the current run) and every world where another method reached more people (four).
- Sentences can be read by an OpenAI model when a server key is set. Without one the built-in rules read them. With one, the model can fill a gap or raise a question, and never replaces what the rules read. It helps little so far: on 2026-12-25 `gpt-6-luna` read 28 newly written requests, and 21 cards were fully correct against 20 with the rules alone. On 16 new offers it changed nothing. It can also ask what a thing is that the rules have no word for, such as a mifi. We wrote those sentences ourselves, so real messages will be harder. See [the evaluation](docs/evaluation.md#reading-with-the-real-model).
- The "vetted" box on the Give page is ticked by a person after a real check. Text never decides it.
- Requests written in the demo stay in your browser. The form has no field for names, phone numbers or addresses, and text with a phone number or an email address is refused.
- Delivery times are simulated too. In the demo a parcel needs a few days to cross a border. A real sea container to Mzuzu takes six to eight weeks (see [Why this matters](docs/market.md)).
- Deployment platform is not confirmed. `web/vercel.json` is written but not verified on a live host.

[Project overview](docs/project-overview.md) · [Architecture](docs/architecture.md) · [Design](docs/design.md) · [Evaluation](docs/evaluation.md) · [Why this matters](docs/market.md) · [Competition notes](docs/competition.md) · [Credits](docs/integrations.md)

## License

[MIT](LICENSE). Data, fonts and packages keep their own licenses, listed in [credits](docs/integrations.md).
