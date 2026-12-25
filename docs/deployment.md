# Deployment

Not deployed yet. The plan is a Vercel project named `humanitylink` with root directory `web`, install `pnpm install --frozen-lockfile`, build `pnpm build` and output `dist`. The main flow needs no environment variables. `web/vercel.json` holds the single-page rewrites, security headers and the function settings. It has not been verified on a live host.

## Optional model reading

| Variable | Needed | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | No | Turns on model reading in `web/api/read-offer.ts` and `web/api/read-need.ts`. Server only. Never prefix it with `VITE_`. |
| `OPENAI_MODEL` | No | Overrides the default `gpt-6-luna` (for example `gpt-6.2-sol`) |

Without the key the whole app works and the pages say that built-in rules did the reading. With the key, the pages name the model and tell people that their text goes to OpenAI, before anything is sent.

| Request | Answer |
| --- | --- |
| `GET /api/read-offer`, `GET /api/read-need` | `{ "model": "gpt-6-luna" }`, or `null` without a key |
| `POST /api/read-offer` with `{ text, consent: true }` | `{ mode: "model", model, fields, byRules, questions }`, or `{ mode: "rules", reason }`. The browser then uses its own rules. 422 when the text holds contact details. |
| `POST /api/read-need` with `{ text, consent: true, today }` | `{ mode: "model", model, reading }` or `{ mode: "rules", reason, reading }`. 422 when the text holds contact details. |

`byRules` (inside `reading` for a need) names the fields that only the built-in rules support, so the page can say so. `questions` lists offer fields on which the model and the rules differ. Those fields are `null` and the page asks. The code `perhaps` holds a kind of help the model suggests for words the rules do not know, and the count in front of them. When the model says that an offer no longer stands, all fields are `null` and `questions` holds one entry for `capability` with the code `not-current`, `not-own` or `not-real`. For a need the same codes are in `reading.issues`.

**Set a hard spending limit first.** Each function limits calls per instance (20 a minute), input size and time, and refuses requests a browser marks as cross-origin. A request with neither `Origin` nor `Sec-Fetch-Site` is allowed. Those do not stop a determined person, because a public page can be scripted and each instance counts separately. The real ceiling is the OpenAI project's own limit: in the OpenAI dashboard open the project, then Project settings, Limits, Edit spend limit, and choose **Enforce a hard limit**.

Privacy: requests use `store: false`, so OpenAI does not keep the response for later retrieval. OpenAI can still keep abuse-monitoring logs for up to 30 days. Do not put personal data in the text. Text with a phone number, an email address or a name on a messaging service is refused before it is sent, but people's names and street addresses are not detected. Text is sent only when the notice was on the page when the person pressed the button. The function logs no text, key or upstream reply.

Local use: copy `web/.env.example` to `web/.env.local` and add the key. `pnpm dev` and `pnpm preview` then serve both functions. `pnpm model:check` reads five fixed offers and five fixed needs with the real service and prints the scores beside those of the rules, with tokens and estimated cost. It was last run on 2026-12-25 from a development Mac with `gpt-6-luna`: all ten were fully correct in each of five runs ([full results](evaluation.md#reading-with-the-real-model)). It has not been run from a deployed function, and no other model has been measured. Automated tests use a fake upstream.

## Before the first deployment

- Every address except files and `/api` must return `index.html`: open `/need/school` directly and reload it.
- `/third-party-licenses.txt` must open as text.
- `GET /api/read-need` must answer JSON, not the page.
- Set an absolute `og:image` address in `web/index.html` once the host is known.

`pnpm build && pnpm preview` checks the same things locally. `E2E_PORT` and `E2E_WORKERS` move and slow down the browser tests on a busy machine.

To roll back, promote the previous deployment in Vercel. There is no stored data to migrate.
