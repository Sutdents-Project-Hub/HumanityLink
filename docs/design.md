# Design

Pictures first, then pictures with a few words, then text. Warm and hopeful without pity: show people doing things, never suffering.

## Look

Bright paper world. This project has no slides, so it gets its own identity and shares nothing visual with the other entries.

| Token | Value | Use |
| --- | --- | --- |
| `bg` | `#F4F7FB` | Page |
| `surface` | `#FFFFFF` | Panels |
| `ink` | `#17233C` | Text |
| `sea` | `#2A5FC4` | Actions, links, confirmed |
| `coral` | `#D9472B` | Need, missing piece |
| `sun` | `#F6B73C` | Hidden piece found. Dark text only. |
| `leaf` | `#2E7D5B` | Delivered |

Check every pair for 4.5:1, or 3:1 for graphics. Avoid purple gradients, glass effects and stock photos.

Type: Bricolage Grotesque for headings, Instrument Sans for text (both SIL OFL). Chinese uses the system font. Body 16 px or larger. Lucide icons, no emoji. Radius 20, 8 px spacing.

## Signature visual: the puzzle

A need is a picture cut into pieces, one per slot. An empty piece is a coral outline with an icon. A filled piece shows the help itself and the name of the town it comes from, and snaps into place. A hidden piece appears in yellow with one line of reason, and keeps its yellow ground when the plan is done, so the finished picture still shows what nobody asked for. When complete, the pieces form one illustration: a computer class, a desk at home, a meal shared in a kitchen. Draw these as SVG in one consistent flat style. Arcs on the globe link each piece to where it comes from.

When something does not fit, show it: a type A plug in front of a type G socket, "100–120 V" beside "230 V", day here and night there. One picture explains the gap and one short sentence confirms it. These pictures live in `web/src/ui/art/gaps.tsx`.

The same small puzzle stands for a plan everywhere: on cards, in the needs list, beside a globe pin and in the results.

Partners are shown by what they bring and where from. Never draw a face for an organization. Flags appear only beside a country name and come from `country-flag-icons`; never draw one by hand.

## Screens

| Route | First thing you see | Main action |
| --- | --- | --- |
| `/` World | "The laptops are ready. The plugs don't fit." beside one plan that looks ready, fails, shows its gaps and works. Below it a box for your own request, six pictures of what goes wrong, three stories, and the globe. | **See how it gets solved** |
| `/ask` | Your sentence with the used words marked, the same values as picture tiles, and one question | **Fill the puzzle** |
| `/need/:id` | The puzzle, large. Beside it one sentence, what each helper did, and a small globe with arcs. Five small helpers sit under the picture, quiet until they work. | **Fill the puzzle**, then **See the plan** |
| `/need/:id/plan` | The picture so far: a piece turns solid when its partner says yes. Partners beside it, then two clocks and a timeline. Partners who left stay listed with a way to ask them again. | **Ask everyone** |
| `/partner#…` | "You are the missing piece." Only that piece, its date, place and any plug or voltage conversion. A reply is shown as recorded once it has been applied in the planner’s browser. | **We can do this** / **Not this time** |
| `/give` | One large text box with three picture examples, and what is missing right now. Somebody who comes from a gap finds a ready sentence for that piece. Then a card to confirm, the charger drawn as you would see it, and the finished picture with your piece in it. | **Offer this** |
| `/results` | "Looks complete, but does it work?" drawn as ten small puzzles. One question at a time. | See the numbers |

Navigation: Home, Needs, Give, Results. Bottom bar on phones, top bar on wide screens. **Someone dropped out** is available on every finished plan, because recovery is the strongest moment of the demo.

No column ends in empty space: on a wide screen the pieces, the globe or the clocks move under the picture when the other side is longer. On a 1440 × 900 screen the puzzle, the sentence and the next step fit without scrolling. On a 390 × 844 phone the claim, the picture and the main button do.

## Words

- "40 laptops from Taipei", "Class starts at 15:00 there, 09:00 in Boston".
- One heading and at most one supporting line above the fold. Explanations open on demand.
- Never "beneficiary", "victim" or "the poor". Say student, family, neighbour.
- Say "helpers" (助手), not "agents", and say once, near them, that planning and checking are ordinary code and that a language model only reads what people write.
- When a message may be over, somebody else's, or only an example, ask the way a person would ("Is help still needed?") and offer two ways out: one press to say it counts, or back to the words. A reason the page does not know gets the plain question for that field, never a code.
- Language names come from the browser's own list (`Intl.DisplayNames`), with small corrections in `format.ts`. Never write one into a page.
- Say what cannot be done as plainly as what can: "Not finished. 1 piece is still missing." Always add the next step: bring the piece, change the request, or ask a partner again.

## Motion

A piece snaps in 250 ms. Arcs draw in 300 ms. The globe turns slowly and stops on touch, focus or reduced motion. Skip is always available.

## Accessibility

A list view matches the globe. The puzzle is an ordered list for screen readers with a status in words. Skip link, visible focus ring, focus moved to the heading on route change, live region for results only, 44 px targets. State is never shown by colour alone.
