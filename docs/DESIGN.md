# Interface design notes

**Job of the interface:** let a compliance analyst trust, or quickly distrust, an answer. Everything serves the move from claim to source.

**Signature element: the highlighter.** When an answer cites [2], the source pane opens passage 2 and draws a marker-yellow stroke behind the sentences that support it, the way an analyst marks up a printed circular. The yellow is used for nothing else in the product, so it always means "this is where the claim comes from". It animates once, like a pen stroke, and only when reduced motion is not requested. In forced-colours mode it becomes the system `Mark` colour.

**Three voices in type.** Bricolage Grotesque sets display headlines; Geist carries the product: questions, answers, controls. Source Serif 4 is used *only* for the regulator's own words, in the source pane and the document reader, so you can tell at a glance whether you're reading the assistant or the circular. Paragraph numbers (`¶ 4.2`) sit in the margin, as in the printed documents.

**Palette.** Cool paper (`#F6F7FB`), navy ink (`#0F1629`), an electric blue → violet → cyan gradient (`#3A55F5` → `#7C4DFF` → `#06B6D4`) for brand moments and the primary action, and the highlighter (`#FFE45C`), which is used for nothing except marking source text. RBI and SEBI each have a quiet badge hue. Dark mode is designed separately (ink `#070B17`, the highlight becomes a translucent band), not an inversion.

**Layout.** The home page is the question box and nothing competing with it. After asking, the answer is on the left and the sticky source pane on the right; on phones the source opens as a bottom sheet. Status lines say exactly what happened ("6 passages · written by claude-haiku-4-5 · 2.1 s") rather than showing spinners.

**Honesty in the UI.** Abstentions say so plainly. Weakly supported sentences are listed with their support score. "Quotes only" lets a user skip the model entirely. The footer says it's a research aid and not affiliated with either regulator.

**Quality floor.** Keyboard reachable throughout (<kbd>/</kbd> focuses the question, <kbd>Ctrl/⌘ K</kbd> opens the palette), visible focus rings, skip link, `aria-live` on the answer, a table view next to every chart, and responsive down to 360 px.

**Motion.** Built with Motion and used to explain state, not to decorate: a hero entrance and slow aurora behind it, a typewriter placeholder cycling real example questions, a looping replay of a real question on the home page, count-up numbers, staggered list entrances, a sliding nav pill, live progress steps while an answer is produced, a marker stroke that draws across cited sentences, a scroll-drawn timeline on How it works, and a spring bottom sheet on phones. Everything collapses to instant changes under `prefers-reduced-motion`.
