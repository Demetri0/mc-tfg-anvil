---
name: regenerate-data
description: Use when public/data must be rebuilt from the game - after changing tools/datagen (extract.py, icons.py, generate.py, overrides/names.*.json, overrides/progression.json), for a new TerraFirmaGreg pack version, or when icons, names, tiers or recipes in the dataset look wrong.
---

# Regenerate data

`public/data/<version>/` (dataset.json + icons.png) is built by `tools/datagen/generate.py` from the user's Prism
Launcher instance and is never edited by hand (AGENTS.md rule 6).

`$SCRATCH` below is the session scratchpad directory (it is outside the repository).

## 1. The instance

Prism is a flatpak here: `P=~/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/instances`. Several
instances may hold the same pack version; use the one whose `minecraft/local/kubejs/export` is not empty:

```bash
for d in "$P"/*/; do n=$(ls "$d/minecraft/local/kubejs/export" 2>/dev/null | wc -l); [ "$n" -gt 0 ] && echo "$d $(grep -h ManagedPackVersionName "$d/instance.cfg")"; done
```

The instance path to pass is that directory plus `/minecraft`. If no instance has an export, the user has to run
`/kubejs export` in game; ask them, the generator cannot work without it.

## 2. Run

Keep the old dataset to compare against, then run the generator **in the background** (`run_in_background`): a
full run takes a few minutes, past the foreground tool timeout.

```bash
cp public/data/<version>/dataset.json "$SCRATCH/before.json"
python3 tools/datagen/generate.py --instance "$I" --pack-version <version> --generated-at <generatedAt>
```

- Rebuilding a version that is already bundled: `--generated-at` takes the current `generatedAt` from its
  `dataset.json`, so the diff shows only what the change did.
- A new pack version: leave `--generated-at` out, then add the version to `BUNDLED_PACK_VERSIONS` in
  `src/lib/data/registry.ts`.

The last line it prints counts recipes, welds, items, icons and `missing icons`; that list must be empty.

## 3. Check

```bash
python3 -I .claude/skills/regenerate-data/scripts/check-dataset.py public/data/<version>/dataset.json "$SCRATCH/before.json"
```

It prints items without an icon, items with different icons in different places, metals whose menu icon is not
their ingot, names without Russian (all four must be empty; a new family needs a `family:<key>` line in
`overrides/names.ru.json`), and every change outside icon indices. Read that change list: each line
must follow from what you changed. An unexpected line is a bug in the change, not noise.

Then `python3 -m unittest discover -s tools/datagen/tests` and `npm run verify` (the Zod schema reads the new
dataset). For icon changes look at the icons too: the `visual-check` skill screenshots the affected pages.

## Report

The instance used, the generator's summary line, the check script's four counts and the non-icon changes (or
"none"), and the test results.
