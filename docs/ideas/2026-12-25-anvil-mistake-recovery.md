# Recovering from a wrong hit on the anvil: ideas

Collected on 2026-12-25 from four reviews (an analyst, a game designer, a TFC modding expert and an experienced
player) of the owner's problem: a wrong button or one press too many, and the tool gives no way out. The player
guesses a fix or melts the piece. The game shows no numbers, only a bar where the current-work arrow must meet the
target arrow.

## Facts (checked in TFC / TFG Core-Modern 0.9.38 sources and on the owner's screenshots)

- The anvil screen is TFG's own (TFC is forked into TerraFirmaGreg-Core-Modern). Both arrows are drawn at
  `guiLeft + 13 + value`: 1 GUI pixel = 1 work unit; on screen one unit is GUI-scale pixels. Green arrow = current
  work, red arrow = target.
- The bar has a ruler from the bundled "Perfected Anvil Helper" pack: labels every 20 (0…140), a dark tick every 10,
  a light tick every 5. No tick per unit, with or without the owner's HD pack (the HD pack only adds digits to the
  buttons). By eye a player reads the value to about ±1–2.
- Above the hit buttons the screen shows the recipe's three rules (orange frames until met) and, below them, the
  player's last three hits. Rule frames light up live.
- Work, target, the last three hits and the hit count live in the item's NBT (`tfc:forging`). Reheating, taking the
  piece off or moving it to another anvil reset nothing. Work cannot be reset except by melting.
- Work below 0 or above 150 destroys the piece (exactly 150 is allowed). A negative hit is blocked only as the very
  first hit of a fresh piece. `anvilAcceptableWorkRange` is 0 in TFG. Every extra hit lowers the forging bonus.
- A hit does not count when the piece is too cold or there is no hammer (the game says so in chat).

## Numbers (simulated on 0.13.21: 829 recipes, 54 rule sets, targets 40…113)

- Recovery needs the current value only: ignoring the hit history makes the plan longer in 0.4% of cases, by 0.012
  hits on average. The target is reachable from any value 0…150, in 6.6 hits on average, 15 at most.
- One wrong button: 94.7% of pieces can be saved, 5.3% are destroyed at once; a new plan costs 2.8 extra hits on
  average (7 at most); "Perfectly forged" survives in 83%. One press too many of the same button costs nothing in
  52% of cases, 1.5 hits on average.
- 99.5% of destroyed pieces go below 0 on the 2nd–3rd hit: plans start with small pluses (+2, +7), and a −15 or −9
  by mistake there is fatal. Putting the big pluses first keeps the plan length and cuts destroying mistakes 28×
  (≈5% → ≈0.2%).
- Playing on after losing count by ±1 costs 9.4 hits against 5.2 with the value known; melting is cheaper in 3%.

## Ideas

Effort: S small, M medium, L large.

### Core, needed by every in-tool option
1. Replan from the middle (S): **done** — `solve(goal, rules, start, history)` plans from the work now and counts
   the hits already made for the rules; on the goal with the rules met it returns no hits. (The old "no minus at
   0" check was redundant: the bounds check refuses it, as the game refuses a minus on a fresh piece.)
2. Big pluses first (S): **done**, as a cost rather than a sort: among the shortest plans the solver takes the one
   with fewest buttons that would destroy the piece (2.01 → 0.045 per plan on 0.13.21). Plus a hit order setting
   from the designer's grouping review: Runs (default, owner's decision 2026-12-26: fewer button changes, 2.98 per
   plan) or Pairs (no three equal hits in a row where avoidable: runs of 3+ in 15% of plans instead of 86%, an extra
   press visible in the game's three icons in 96% of cases; 4.46 button changes).

### Correcting a mistake in the tool
3. Fix on the chip (S–M): **done** — [recovery design](../superpowers/specs/2026-12-29-mistake-recovery-design.md), R2. Tapping a hit offers "pressed as planned", "pressed once more", "pressed this instead"
   (a 2×4 pad laid out as in the game); the plan is recomputed at once.
4. "I made a mistake" (M): point at the last right chip and enter what was pressed after it; "×N ±1" shortcuts.
5. A log of real hits (S–M, on top of 1): the chips become a log with undo; the plan follows every press.
6. Enter the current value (S): **done** — R3 of the [recovery design](../superpowers/specs/2026-12-29-mistake-recovery-design.md). Lost count copies the green arrow with a native slider and fine adjustment buttons; the new plan meets the rules without relying on earlier hits. The visible number is an owner trial.
7. "Where am I" from the ruler and the icons (M): an approximate value (±2) plus the three last-hit icons from the
   game pin the exact value.
8. Candidates (M): after losing count in a series, offer the possible values on an enlarged bar.
9. A probe hit (M): a hit that tells two candidates apart on the bar.
10. "The arrows meet but it is not done" (S): the value is right, only the rules are not; offer a zero-sum series.
11. A safe mode (S–M): match the arrows by eye, then close the rules with a zero-sum series; ≈4 extra hits, may cost
    "Perfectly forged".

### Preventing mistakes
12. Checkpoints in the plan (S): under hit groups show the expected value with a ruler hint ("60 and 4 ticks"); the
    main one is the value before the last hits (target minus their sum). **Owner: show the same ruler as the game.** The ruler itself is done (`AnvilRuler`). A number next to the arrow
    and the work after each hit group under the chips were built and rejected by the owner (2026-12-25): not to
    be proposed again.
13. Match the game's icons (S): "after this hit the game shows [+16][+16][+13]".
14. Tell the approach from the finish (S): mark the last three hits, where the rules apply.
15. Warnings (S): work cannot be reset; leaving 0…150 destroys the piece.
16. A mandatory checkpoint: +26% hits, not recommended by default.

### Reading the value from the screen
17. A pasted screenshot on desktop (L): exact; also checks the seed through the target. iagocq/tfc-anvil does this
    (AGPL: the idea only, not the code).
18. A phone photo of the monitor (L, ±1–2): only together with 7.

### In the game, outside the tool
19. A KubeJS client tooltip "Work 57 → 82, last: …" from the item's NBT (S, untested sketch in the modding review).
20. A tick per unit in the HD pack's bar texture (S).
21. Numbers on the bar: a pull request to TFG Core-Modern (M).
22. `anvilAcceptableWorkRange` forgives small misses: a server setting.
23. The TFC trip hammer moves work 12 toward the target and never overshoots; availability in TFG unchecked.
24. The TFC Anvil Enhancer mod (1.20.1) replans after every hit from the item: could the pack include it?

### Not to do
A separate undo table (replanning is shorter); an overlay over the game (impossible from a browser); a phone photo
as the main path; "go to 0 to reset" (below 0 destroys the piece).

## Suggested order

1. 1, 2, 3, 6. 2. 10, 12, 13, 14. 3. 17, 8, 5. Separately: 19.
