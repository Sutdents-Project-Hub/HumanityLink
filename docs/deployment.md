# Deployment

Not deployed yet. The plan is a Vercel project named `humanitylink` with root directory `web`, install `pnpm install --frozen-lockfile`, build `pnpm build` and output `dist`. The main flow needs no environment variables. `web/vercel.json` holds the single-page rewrites, security headers and the function settings. It has not been verified on a live host.

## Optional model reading

| Variable | Needed | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | No | Turns on model reading in `web/api/read-offer.ts`. Server only. Never prefix it with `VITE_`. |
| `OPENAI_MODEL` | No | Overrides the default `gpt-6-luna` (for example `gpt-6.2-sol`) |

Without the key the whole app works and the Give page says it uses built-in rules. With the key, the page names the model and tells people their text goes to OpenAI.

**Set a hard spending limit first.** The function limits calls per instance (20 a minute), input size and time, and accepts same-origin requests only. Those do not stop a determined person, because a public page can be scripted and each instance counts separately. The real ceiling is the OpenAI project's own limit: in the OpenAI dashboard open the project, then Project settings, Limits, Edit spend limit, and choose **Enforce a hard limit**.

Privacy: requests use `store: false`, so OpenAI does not keep the response for later retrieval. OpenAI can still keep abuse-monitoring logs for up to 30 days. Do not put personal data in the text. The function logs no text, key or upstream reply.

Local use: copy `web/.env.example` to `web/.env.local` and add the key. `pnpm dev` and `pnpm preview` then serve `/api/read-offer`. `pnpm model:check` runs five fixed cases against the real service and prints passes, time, tokens and estimated cost. **It has not been run: no key was available, so the real model's behaviour is unverified.** Everything else is tested with a fake upstream.

To roll back, promote the previous deployment in Vercel. There is no stored data to migrate.
