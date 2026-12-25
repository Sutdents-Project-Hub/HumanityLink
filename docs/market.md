# Why this matters

Checked on 24 December 2026.

| Finding | Source | Limit |
| --- | --- | --- |
| In Malawi, 46.9% of 8,939 schools have no electricity and 85.8% have no internet. There is one computer for every 356 learners. | [The Nation](https://mwnation.com/one-computer-for-356-learners-as-ict-gap-widens-in-schools/) and [Zodiak](https://www.zodiakmalawi.com/national-news/85-8-of-malawi-schools-remain-offline-as-connectivity-report-exposes-deep-digital-divide), April 2026 | Press reports. We did not find the study itself |
| More than 20 donated oxygen concentrators reached a hospital in The Gambia in 2000. All had the wrong voltage and frequency. Within weeks none was in use. | [Bulletin of the WHO, 2008](https://pmc.ncbi.nlm.nih.gov/articles/PMC2647344/) | One hospital, medical equipment |
| At least 100 computers handed to a school in Zimbabwe around 2014 were still unused in 2022, because it had no electricity. | [Business Times, 2022](https://businesstimes.co.zw/mugabe-computers-lying-idle/) | One school, one news report |
| 16 of 18 ICT teachers in Malawi said power problems disrupted more than 20% of computer lessons. | [Turing Trust, 2018](https://turingtrust.co.uk/wp-content/uploads/2020/09/TT-MandE-Report-2018_v5_compressed.pdf) | Small survey by the donor |
| 672 of 4,574 food rescue trips (15%) were never claimed by a volunteer. | [412 Food Rescue study, 2020](https://par.nsf.gov/servlets/purl/10215658) | One US organisation |
| In Taiwan, 26.8% of the lowest-income fifth of households own a computer, against 93.6% of the highest. | [DGBAS survey, 2023, table 10](https://ws.dgbas.gov.tw/001/Upload/466/ebook/ebook_336585//pdf/full.pdf) | Many of these are small, older households |
| In the US, 15.7% of children in the lowest-income quarter have only a smartphone or no internet at home. | [NCES, 2023 data](https://nces.ed.gov/programs/digest/d24/tables/dt24_702.12.asp) | Sum of two rows |
| About 2 billion people are offline. 93% of people in high-income countries use the internet, against 32% in low-income countries. | [ITU Facts and Figures 2026](https://www.itu.int/en/mediacentre/Pages/PR-2026-11-03-Facts-and-Figures.aspx) | Estimates |
| 234 million people are expected to need humanitarian aid in 2027. The UN plans to reach 148 million of them with 37 billion US dollars. | [Global Humanitarian Overview 2027](https://humanitarianaction.info/) | Planning figures |

HumanityLink does not claim to solve these totals. They show that help can arrive and still not work.

## Existing approaches

| Approach | Good at | What we add |
| --- | --- | --- |
| [Turing Trust and CEE](https://turingtrust.co.uk/our-work/malawi/) | Complete computer labs in Malawi, with repair and teacher training. [131 labs in 2025](https://turingtrust.co.uk/wp-content/uploads/AR-2025-The-Turing-Trusts-Annual-Report-2025-Compressed.pdf) | A way for separate small groups to combine what they have. They are far ahead of us in real delivery |
| [Computer Aid solar hubs](https://www.computeraid.org/solar-community-hubs/) | Power, space and computers in one building. 48 hubs so far | Smaller plans built from offers that already exist |
| [Labdoo](https://www.labdoo.org/en/) | Volunteers who repair laptops and carry them to schools. 67,600 devices | Checks on plugs, power, hours and language, plus teachers and companions |
| [Good360](https://good360.org/) | Moving company surplus to vetted nonprofits at scale | People, places and connection as well as goods |
| [Idealist, now with VolunteerMatch](https://www.idealist.org/volunteermatch) | Finding volunteers | Goods, places and connection as well as people |
| [NeedsList](https://needslist.co/) | Matching community needs with goods, services and information | One joint plan that is checked for missing parts |
| [Sahana Eden](https://sahanafoundation.org/) | Open source records of staff, stock and requests in a disaster | Finding a missing piece that nobody listed |
| [ResQConnect](https://www.mdpi.com/2071-1050/18/2/1014), research, 2026 | Agents that plan disaster relief and re-plan only when an event matters | Plans across independent partners, not relief routes |
| [ImpactX](https://taikai.network/en/outsystems/hackathons/build-for-the-future-2026/projects/cmvowt02901us14b3kichk2dq/idea) and [Resqio](https://tryresqio.vercel.app), prototypes | Matching donations and volunteers with AI | Checks on plugs, power, language and hours across borders |
| [Paper checklists](https://www.globalhealthpartnerships.org/wp-content/uploads/2017/07/Making-it-Work.pdf) | Asking the right questions about voltage, plugs and training | The same questions, asked every time |

In the pages we read, we did not find a tool that checks several independent partners as one plan and then reopens only the piece that failed. Our search was limited. We did not open Devpost projects, and some sites blocked us.

## Who would use it

| Question | Answer |
| --- | --- |
| First user | A coordinator at a small local nonprofit that already works with several partners. This is our assumption. We have not interviewed one |
| Who decides | The programme lead, with the school's agreement |
| Cost to start | Entering each partner's offer, and one person to vet companions |
| Cost to run | About $0.23 for 1,000 requests and $0.13 for 1,000 offers read with `gpt-6-luna`, plus [hosting](https://vercel.com/pricing) from $0. The rules work without a model |

The cost comes from the tokens of 200 requests and 303 offers read on 2026-12-25, at [$0.10 and $0.50 per million](https://developers.openai.com/api/docs/pricing). Those were short sentences. Longer messages cost more.

## Evidence against us

| Finding | What it means |
| --- | --- |
| A ten-year trial in 531 schools in Peru found [no significant effect of laptops on academic performance](https://www.nber.org/papers/w34495). | We claim that help can be used, not that grades improve |
| In a trial with 105 schools in Kenya, [phone tutoring lowered maths results](https://edworkingpapers.com/ai21-432) among students who returned to school. | Remote teaching needs its own evaluation |
| A container from Scotland takes [6 to 8 weeks to reach Mzuzu](https://turingtrust.co.uk/donate/sponsor-a-project/sponsor-port-to-classroom/). | Our simulated seven days is too short for sea freight |
| In The Gambia, [a transformer could not fix the frequency](https://pmc.ncbi.nlm.nih.gov/articles/PMC2647344/). | We check plug and voltage, not frequency |

We also do not model customs, surge protection or repairs.
