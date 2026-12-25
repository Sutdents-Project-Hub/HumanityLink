# Services, data and credits

## Optional services

| Service | When it is used | What is sent | If it is missing |
| --- | --- | --- | --- |
| OpenAI Responses API (`gpt-6-luna` by default) through `web/api/read-offer.ts` and `web/api/read-need.ts` | `OPENAI_API_KEY` is set on the server and the person presses the button under the notice that says so | The text of that one offer or request, with `store: false`. OpenAI may keep abuse-monitoring logs for up to 30 days. Text with a phone number, an email address or a name on a messaging service is refused before it is sent. Do not enter personal data. | Rule-based readers, and the page says which one read the text |
| Multilingual sentence model on the device (Transformers.js) | Planned, not built | Nothing leaves the device. The model file would come from Hugging Face. | Word list matching |
| [Hermes Agent](https://github.com/NousResearch/hermes-agent) (MIT) | A developer runs `pnpm hermes:sync` | A saved run, to a local installation only | The in-app board works alone |

Keys stay on the server. The app never sends anything without saying so on the page. The card names the model that read the text, and says so when the built-in rules read part of it. Record the model name, date and settings whenever a model result is shown to judges. The real model was measured on 2026-12-25 with `gpt-6-luna` and effort `low`: see [the evaluation](evaluation.md#reading-with-the-real-model).

## Credits to keep

The build collects the full licence text of everything it ships into `third-party-licenses.txt` (`web/scripts/licences.ts`), and the footer of every page links to it.

- World Bank Open Data (CC BY 4.0), Natural Earth through world-atlas (public domain, ISC)
- d3-geo (ISC) and topojson-client (ISC): the globe. world-atlas 2.0.2 (ISC) with Natural Earth data (public domain): the country shapes.
- React and Vite (MIT), Tailwind CSS (MIT: base styles only), Zod (MIT), Noble Hashes (MIT)
- Flags: [`country-flag-icons`](https://gitlab.com/catamphetamine/country-flag-icons) 1.6 (MIT). Only the flags of countries in the demo are bundled.
- Lucide icons through `lucide-react` (ISC). Icons that come from Feather are MIT, Copyright (c) 2013-present Cole Bemis.
- Bricolage Grotesque and Instrument Sans (SIL Open Font License 1.1), self-hosted through `@fontsource-variable/*`. Chinese text uses the system font.
- Playwright (Apache 2.0) and `@axe-core/playwright` with axe-core (MPL 2.0): tests only, not shipped
- ITU, Facts and Figures 2026: the two internet-use shares on the Needs page, with a link to the source
- The illustrations in `web/src/ui/art/` and the app icon and social image are original work for this project. No stock images are used.

Add every new dependency, font, image and data source here with its licence before it is merged.
