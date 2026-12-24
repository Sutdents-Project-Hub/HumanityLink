# Services, data and credits

## Optional services

| Service | When it is used | What is sent | If it is missing |
| --- | --- | --- | --- |
| Language model through `web/api/read-offer.ts` | A key is set on the server and the giver chooses it | The offer text | Rule-based reader |
| Multilingual sentence model on the device (Transformers.js) | The user accepts the download | Nothing leaves the device. The model file comes from Hugging Face. | Word list matching |
| [Hermes Agent](https://github.com/NousResearch/hermes-agent) (MIT) | A developer runs `pnpm hermes:sync` | A saved run, to a local installation only | The in-app board works alone |

Keys stay on the server. The app never sends anything without saying so on the page. Record the model name, date and settings whenever a model result is shown to judges.

## Credits to keep

- World Bank Open Data (CC BY 4.0), Natural Earth through world-atlas (public domain, ISC)
- d3-geo (ISC), React and Vite (MIT), Lucide (ISC), Bricolage Grotesque and Instrument Sans (SIL OFL 1.1)

Add every new dependency, font, image and data source here with its licence before it is merged.
