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

A need is a picture cut into pieces, one per slot. An empty piece is a coral outline with an icon. A filled piece shows the partner's picture and flag colour, and snaps into place. A hidden piece appears in yellow with one line of reason. When complete, the pieces form one illustration: a computer class, a desk at home, a meal shared in a kitchen. Draw these as SVG in one consistent flat style. Arcs on the globe link each piece to where it comes from.

## Screens

| Route | First thing you see | Main action |
| --- | --- | --- |
| `/` World | A globe that turns, with needs as coral pins and help as blue dots. Three story cards with pictures. | **Help this school** |
| `/need/:id` | The puzzle in the centre and a small globe with arcs. Agents appear as five small faces in a row, the active one speaking one line. | **Build the team** |
| `/need/:id/plan` | Partners as a picture row, then a timeline with icons. Shared class hours are drawn as two clocks. | **Ask the partners** |
| `/partner#…` | "You are the missing piece." Only that piece, its date and place. | **We can do this** / **Not this time** |
| `/give` | One large text box with three picture examples. The result is a card to confirm, then the needs it unlocks. | **Offer this** |
| `/results` | One question at a time, answered with rows of completed and incomplete puzzles | Open the data |

Navigation: World, Needs, Give, Results. Bottom bar on phones, top bar on wide screens. **Someone dropped out** is available on every confirmed plan, because recovery is the strongest moment of the demo.

## Words

- "40 laptops from Taipei", "Class starts at 15:00 there, 09:00 in Boston".
- One heading and at most one supporting line above the fold. Explanations open on demand.
- Never "beneficiary", "victim" or "the poor". Say student, family, neighbour.

## Motion

A piece snaps in 250 ms. Arcs draw in 300 ms. The globe turns slowly and stops on touch, focus or reduced motion. Skip is always available.

## Accessibility

A list view matches the globe. The puzzle is an ordered list for screen readers with a status in words. Skip link, visible focus ring, focus moved to the heading on route change, live region for results only, 44 px targets. State is never shown by colour alone.
