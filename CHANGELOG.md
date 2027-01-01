# Changelog

What changed for people using the calculator, release by release. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/) in its `0.x` form: a new feature raises the minor number, a fix
the patch number. Releases before 0.6.0 were tagged afterwards, at the end of each stage of work.

## [0.11.1] - 2027-01-01

### Fixed

- Five ingots (brass, cast iron, copper, gold, zinc) had English names in Russian under "Needed" and in welds;
  they now read as the same ingot does as a recipe input ("Серый чугун (Слиток)", "Медный слиток").
- The metal menu called cast iron "Iron" ("Железо"), while every one of its items says cast iron; it is now
  "Cast Iron" ("Серый чугун"). Searching "iron" or "железо" still opens its page.
- A variant button titled by its input no longer repeats it underneath ("Ingot / from Ingot"); the Russian
  "из …" on the other variant buttons reads "сырьё: …".

## [0.11.0] - 2026-12-29

### Added

- A wrong hit on the anvil no longer means guessing: tap the hit where it went wrong and say what happened (one
  press too many, one fewer in a run, or another button on a pad laid out as in the game). The rest of the plan is
  recomputed at once from the real work and last hits, the card says how much longer it is, and Undo steps back.
  A press that destroys the piece says so. Nothing has to be marked beforehand.
- Lost count: put the green arrow where the game shows it on a larger copy of the ruler (the number beside it is
  a trial) and get a plan from there.

### Changed

- A tap on a hit opens the correction instead of marking hits; "Done up to here" in it marks them. Done hits are
  readable (no longer faded) with a check, the next hit is ringed and off-plan hits are dashed.

## [0.10.7] - 2026-12-29

### Changed

- Nothing a user would notice: the last step of the code reorganisation (the seed form, the custom recipe form,
  the pack switch and the menu now share one way of working), checked against 0.10.6 on phone and desktop.

## [0.10.6] - 2026-12-29

### Changed

- The Main / All metal switch, the Favourites grouping, the theme and the work bar's look follow a change made in
  another tab at once. The hit order stays as each tab chose it, so a plan in progress is never reset.

### Fixed

- The Main / All switch in the menu updates the metal list beside it at once.
- An item opened after a custom recipe shows up in Recent again.
- The Recent list in an open search panel shows items another tab opens meanwhile.

## [0.10.5] - 2026-12-29

### Fixed

- Changing the rules of a custom recipe starts its chain from the default variants, instead of keeping the
  choices made for the old rules.
- When a link names a recipe this pack version does not have, the tab shows the app's name, not the previous
  recipe's.

## [0.10.4] - 2026-12-29

### Changed

- Nothing a user would notice: the checks that run before each release are steadier.

## [0.10.3] - 2026-12-28

### Fixed

- Search words joined by commas, dashes, slashes or dots ("кирка,для,шахты") find the same items as words joined by
  spaces, including when a word has to be dropped to find anything.
- The "without …" note under search names the dropped words as you typed them (case and ё kept), and never reads
  empty.

## [0.10.2] - 2026-12-28

### Fixed

- 0.10.1 did not reach the site (a check failed before the deploy); this release brings its changes.

## [0.10.1] - 2026-12-28

### Fixed

- Group headings and the repeat counts on hit chips are easier to read: both meet the 4.5:1 contrast in both themes.
- The quantity button is named with the number it shows, so voice control reaches it by what you see.
- Seeds and favourites added in another tab are no longer lost when this tab saves, also after the browser
  brings a tab back from its page cache.
- Each tab keeps its own pack version: choosing one in another tab no longer changes it here.
- A pack version that fails to load leaves the current one on screen with a message, and the choice is not saved.
- When the saved pack version cannot load at start, another one can be picked in the menu.
- Switching the pack version clears the marked hits, since the other version may plan the forging differently.
- A link to a recipe this pack version does not have keeps its address and says so, instead of showing the
  previous recipe under the link's seed.
- Typing the id of a recipe from the list into the custom recipe form offers to open that recipe instead.
- An item opened on the Other page says which metal makes it, as a recipe without a family already did.

### Changed

- Dependencies updated (Svelte, Vite, fonts and the tools); nothing you see should change.

## [0.10.0] - 2026-12-28

### Added

- Screen readers hear whether each hit of a plan is done, partly done or still to do, and the hit plan, the
  route variants and the chain card are named.

### Fixed

- Closing the metal list no longer leaves its panel behind in the page.

## [0.9.0] - 2026-12-26

### Changed

- Each forging shows its work bar the way the game does: labels every 20, ticks every 10 and 5, the striped bar,
  the red target arrow above and the green work arrow below. Mark your hits and compare the arrow with the game's.
- The menu offers a simpler look of that bar, in plain lines.
- Plans put the big pluses first where that costs no extra hit, so one wrong button almost never destroys the piece
  (from about 2 such buttons per plan down to 0.05).
- The menu offers a second hit order, Pairs: at most two equal hits in a row where the plan allows, so three equal
  icons in the game mean one press too many. Runs, with fewer button changes, stays the default.

## [0.8.0] - 2026-12-24

### Added

- Search finds the names the game shows: "оголовье кирки", "недоделанный шлем", "медь прут". A word from one
  metal's items opens that metal ("купроникель", "чугун").
- Russian word forms: "стержни", "слитки", "клещи", "латунный болт", "нож" (before greaves and shears).
- A query typed on the wrong keyboard layout ("njgjh") is understood.
- A query that names a metal ("медь", "кованое железо") offers its page first.
- An empty search field lists recently opened items under Favourites.
- One word too many: results without the word that matches nothing, and the panel says which.
- Result rows show the item they open, as in Favourites and on the card, and the anvil tier.
- Words players use besides the game's names: "лампа", "лист", "бур", "кирка", "скребок", "шестерёнка".
- Typing the start of a metal's name ("латун") offers its page too.

### Changed

- A favourite rises among comparable results but no longer above better matches.
- A result opens in the metal you are browsing, even when another metal of it is starred.
- A swap of two neighbouring letters counts as one typo ("мендый").
- Russian item names are the game's own: "Оголовье кирки", "Недоделанный шлем", "Прут" instead of our
  "Наконечник кирки", "Заготовка шлема", "Длинный стержень".
- Weak matches far below the best are no longer listed; long result lists load as you scroll.
- Search answers each keystroke about ten times faster.

### Fixed

- Result rows overlapped on a phone.
- No results suggested "try another metal", though search covers every metal.
- The result count said "recipes" but counted items.
- The last results hid under the phone's on-screen keyboard.
- Screen readers announced the count on every key.

## [0.7.1] - 2026-12-24

### Fixed

- The metal menu keeps one order in every pack version: by tier, the main metals in progression order, then the
  rest by name. It no longer reshuffles when a version adds recipes.
- The GitHub star button in the menu can be reached with Tab.

## [0.7.0] - 2026-12-24

### Added

- Recipe data for TerraFirmaGreg-Modern 0.13.21: foil from a plate or an ingot for every metal, the fluid cell, the
  small wrought iron spring.
- Both 0.13.21 and 0.13.19 are available: the newest opens by default, an older one can be picked in the menu.
  "(latest)" marks the newest when the pack's releases on GitHub confirm it; a newer pack release shows a note.
- The header shows the pack version of the loaded data.
- A GitHub star button in the header (wide screens) and in the menu.

## [0.6.3] - 2026-12-24

### Fixed

- 0.6.2 did not reach the site: a test failed in the build. This release ships its changes.

## [0.6.2] - 2026-12-24

### Fixed

- Search no longer breaks when two metals of one item are both in Favourites.
- The "unknown recipe" notice from a link goes away once another recipe is picked.
- With the menu open, the header behind it can no longer be reached with Tab.
- A second link to a custom recipe fills the custom recipe form with its own id, not the first link's.
- An anvil without a name in the data is read out as "Needs an anvil of tier N or higher".
- Variant buttons name their inputs in Russian in the Russian interface.

### Changed

- The empty-search hint and the "newer version" notice are worded to match what the app does.
- Search ranks a match on a Russian word stem above a typo match, as intended.

## [0.6.1] - 2026-12-23

### Fixed

- A recipe that is not part of a family (the red steel bucket, the paper) no longer stays open on every metal page.
  On another page an alert says where it is made, as it already did for other items; its own page shows it again.

## [0.6.0] - 2026-12-23

### Added

- The metal menu has a Main / All switch. Main lists the pack's progression metals (copper, brass, the bronzes,
  iron, wrought iron, the steels and the late-game alloys); All lists every metal.
- A metal page starts with "Making the metal": the steps that make its ingot, such as the refined bloom and the
  wrought iron ingot, or high carbon steel and the steel ingot.
- A plate forged from a double ingot carries a hint that machines make plates from fewer ingots.
- The footer shows the version and links to this changelog.

### Changed

- A metal's tier is the anvil most of its forgings need; tiers start at T1 for copper (T0 is the stone anvil).
  Main metals lead their tier in progression order; the bronzes go plain, bismuth, black.
- The chain card is titled by the item it makes ("Steel Ingot"), as in Favourites and the tab title.
- A chain step names a material of another metal in full ("High Carbon Steel Ingot", not a second "Ingot").
- The collapsed custom recipe form shows a marker that it opens.

### Fixed

- Each item has one icon everywhere. Steel showed three different ingots, wrought iron a near-white one in the
  menu, and some rods two different colours.
- Gears and the hardwood pulp of the paper recipe have icons, and gears have Russian names.

## [0.5.1] - 2026-12-17

### Fixed

- GT item icons have the pack's material colours (black bronze parts were the wrong colour).
- Long rods of different metals are different items; every long-rod weld showed the bismuth bronze rod.

## [0.5.0] - 2026-12-14

### Added

- Favourite recipes: star a goal in its chain card. Favourites come first on every metal page and in search,
  and have a page of their own.
- The tab title names the goal you are working on.
- A material under "Need" opens the chain that makes it.

### Fixed

- Goal siblings that make the same item are labelled by their input.
- The side list's scrollbar no longer covers its items.

## [0.4.0] - 2026-12-08

### Added

- Crafting chains: the card shows every step to the goal in working order, welds included, each forging with
  its own target and hit plan.
- A quantity stepper updates runs, materials and spares; intermediate variants change the route.
- The compact sticky view shows the chain while browsing, with tappable hit chips.
- Weld goals appear on metal pages and in search.

## [0.3.0] - 2026-12-05

### Added

- The address is the screen's state: Back and Forward walk through every change.
- Search returns a ranked list, one row per item across all its metals.
- The material badge opens the recipe that makes the input.
- A compact sticky card while scrolling; a metal that does not make the open item says so.

### Changed

- A metal page groups its recipes by input first, with Tools / Armor / Parts subgroups.

## [0.2.0] - 2026-12-03

### Added

- Metals in a left column (a drawer on phones); a metal page shows all its recipes.
- The required anvil appears as a badge with its tier.
- A link's seed is used for viewing only and saved to the library on request.

### Fixed

- A metal's tier comes from its family recipes, so one-off recipes do not lower it.
- The menu is a real modal: focus moves in, Tab stays inside, the page behind is inert.

## [0.1.0] - 2026-12-02

### Added

- The anvil target for a world seed, with the formula of TFC's `AnvilRecipe.computeTarget`, checked against the
  game's own output.
- The shortest hit plan that meets the recipe's rules and keeps the work between 0 and 150.
- A named seed library, recipe search in English and Russian, shareable links, light and dark themes.
- A mobile-first layout that keeps the phone screen on while a plan is in progress.

[0.11.1]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.10.7...v0.11.0
[0.10.7]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.10.6...v0.10.7
[0.10.6]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.10.5...v0.10.6
[0.10.5]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.10.4...v0.10.5
[0.10.4]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.10.3...v0.10.4
[0.10.3]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.10.2...v0.10.3
[0.10.2]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.10.1...v0.10.2
[0.10.1]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.10.0...v0.10.1
[0.10.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.6.3...v0.7.0
[0.6.3]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.5.1...v0.6.0
[0.5.1]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Demetri0/mc-tfg-anvil/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Demetri0/mc-tfg-anvil/releases/tag/v0.1.0
