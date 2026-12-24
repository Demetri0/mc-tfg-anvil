# TFG Anvil Calculator

An anvil calculator for [TerraFirmaGreg-Modern](https://github.com/TerraFirmaGreg-Team/Modpack-Modern) (Minecraft 1.20.1). TerraFirmaCraft gives every anvil recipe a hidden target that depends on the world seed; this site computes it and shows the shortest sequence of hits that meets the recipe's rules.

- Keep a library of named world seeds in your browser.
- Russian and English interface.
- Works on a phone lying next to your keyboard.

Live site: **https://demetri0.github.io/mc-tfg-anvil/** · recipe data: TerraFirmaGreg-Modern 0.13.21 and 0.13.19.

- Search any recipe from anywhere with **Ctrl+K** (⌘K on a Mac), by item and metal, in the names the game shows:
  "copper axe", "медный топор", "оголовье кирки", "стержни"; typos and the wrong keyboard layout are forgiven.
  Metal names and unique prefixes offer metal pages; extra words are dropped when a search finds nothing.
- The address always holds the chosen recipe and seed: copy it to share exactly what you see. Opening a link does not touch your seed library; save the link's seed from the menu if you want to keep it.
- The whole crafting chain to an item, welds included, with a target and a hit plan for every forging and a
  quantity stepper.
- Favourites, a Main / All metal list in progression order, and the steps that make each metal first on its page.
- The newest pack version by default, an older one in the menu for a server that has not updated yet; the menu
  says when the pack has a newer release than the site's data.
- Light, dark or automatic theme; Russian names come with the English ones in brackets.

What changed in each release: `CHANGELOG.md`.

Unofficial fan project; see `NOTICE.md` for asset credits.

## Development

```bash
npm ci
npx playwright install chromium firefox   # once: browsers for the browser tests and e2e
npm run dev      # local server
npm run verify   # type check, lint, i18n keys, unit tests and browser tests (Chromium, Firefox)
npm run build && npm run e2e      # Playwright, phone and desktop viewports
```

See `AGENTS.md` for the architecture and the project rules.

## Updating the recipe data

Run `/kubejs export` in game, then
`python3 tools/datagen/generate.py --instance <prism instance>/minecraft --pack-version <version>` and add the
version to `BUNDLED_PACK_VERSIONS` in `src/lib/data/registry.ts`. See `AGENTS.md` for the details.
