# TFG Anvil Calculator

An anvil calculator for [TerraFirmaGreg-Modern](https://github.com/TerraFirmaGreg-Team/Modpack-Modern) (Minecraft 1.20.1). TerraFirmaCraft gives every anvil recipe a hidden target that depends on the world seed; this site computes it and shows the shortest sequence of hits that meets the recipe's rules.

- Keep a library of named world seeds in your browser.
- Russian and English interface.
- Works on a phone lying next to your keyboard.

Recipe data: TerraFirmaGreg-Modern 0.13.19. Live site (after the first deploy): `https://<github user>.github.io/mc-tfg-anvil/`.

Unofficial fan project; see `NOTICE.md` for asset credits.

## Development

```bash
npm ci
npm run dev      # local server
npm run verify   # type check, lint, i18n keys, unit tests
npx playwright install chromium firefox   # once
npm run build && npm run e2e      # Playwright, phone and desktop viewports
```

See `AGENTS.md` for the architecture and the project rules.

## Updating the recipe data

Run `/kubejs export` in game, then
`python3 tools/datagen/generate.py --instance <prism instance>/minecraft --pack-version <version>`.
See `AGENTS.md` for the details.
