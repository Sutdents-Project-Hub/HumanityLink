# Services, data and credits

## Optional services

| Service | When it is used | What is sent | If it is missing |
| --- | --- | --- | --- |
| OpenAI Responses API (`gpt-6-luna` by default) through `web/api/read-offer.ts` | `OPENAI_API_KEY` is set on the server and the giver presses Read it (the page says so first) | The offer text only, with `store: false`. OpenAI may keep abuse-monitoring logs for up to 30 days. Do not enter personal data. | Rule-based reader, and the page says which one read the text |
| Multilingual sentence model on the device (Transformers.js) | Planned, not built | Nothing leaves the device. The model file would come from Hugging Face. | Word list matching |
| [Hermes Agent](https://github.com/NousResearch/hermes-agent) (MIT) | A developer runs `pnpm hermes:sync` | A saved run, to a local installation only | The in-app board works alone |

Keys stay on the server. The app never sends anything without saying so on the page. The card names the model that read the text. Record the model name, date and settings whenever a model result is shown to judges. The real model has not been tested yet: `pnpm model:check` does it once a key exists.

## Credits to keep

- World Bank Open Data (CC BY 4.0), Natural Earth through world-atlas (public domain, ISC)
- d3-geo (ISC) and topojson-client (ISC): the globe. world-atlas 2.0.2 (ISC) with Natural Earth data (public domain): the country shapes.
- React and Vite (MIT), Tailwind CSS (MIT: base styles only), Zod (MIT), Noble Hashes (MIT)
- Lucide icons through `lucide-react` (ISC, with parts MIT)
- Bricolage Grotesque and Instrument Sans (SIL Open Font License 1.1), self-hosted through `@fontsource-variable/*`. Chinese text uses the system font.
- Playwright (Apache 2.0) and `@axe-core/playwright` with axe-core (MPL 2.0): tests only, not shipped
- The illustrations in `web/src/ui/art/` and the app icon and social image are original work for this project. No stock images are used.

Add every new dependency, font, image and data source here with its licence before it is merged.
