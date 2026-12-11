# Interface design notes

**Job of the interface:** let a compliance analyst trust, or quickly distrust, an answer. Everything serves the move from claim to source.

**Signature element: the highlighter.** When an answer cites [2], the source pane opens passage 2 and draws a marker-yellow stroke behind the sentences that support it, the way an analyst marks up a printed circular. The yellow is used for nothing else in the product, so it always means "this is where the claim comes from". It animates once, like a pen stroke, and only when reduced motion is not requested. In forced-colours mode it becomes the system `Mark` colour.

**Two voices in type.** Public Sans (a typeface designed for government interfaces) carries the product: questions, answers, controls. Source Serif 4 is used *only* for the regulator's own words, in the source pane and the document reader, so you can tell at a glance whether you're reading the assistant or the circular. Paragraph numbers (`¶ 4.2`) sit in the margin, as in the printed documents.

**Palette.** Cool paper (`#F5F7FA`), navy ink (`#121A2E`), one registry blue (`#2547B8`) for actions and citation chips, and the highlighter (`#FFE45C`). RBI and SEBI each have a quiet badge hue. Dark mode is designed separately (ink `#0D1322`, the highlight becomes a translucent band), not an inversion.

**Layout.** The home page is the question box and nothing competing with it. After asking, the answer is on the left and the sticky source pane on the right; on phones the source opens as a bottom sheet. Status lines say exactly what happened ("6 passages · written by claude-haiku-4-5 · 2.1 s") rather than showing spinners.

**Honesty in the UI.** Abstentions say so plainly. Weakly supported sentences are listed with their support score. "Quotes only" lets a user skip the model entirely. The footer says it's a research aid and not affiliated with either regulator.

**Quality floor.** Keyboard reachable throughout (<kbd>/</kbd> focuses the question, <kbd>Ctrl/⌘ K</kbd> opens the palette), visible focus rings, skip link, `aria-live` on the answer, a table view next to every chart, and responsive down to 360 px.
