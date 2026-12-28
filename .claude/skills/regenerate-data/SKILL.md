---
name: regenerate-data
description: Use when public/data must be rebuilt from the game - after changing tools/datagen (extract.py, icons.py, generate.py, overrides/names.*.json, overrides/progression.json), for a new TerraFirmaGreg pack version, or when icons, names, tiers or recipes in the dataset look wrong.
---

# Regenerate data

`public/data/<version>/` (dataset.json + icons.png) is built by `tools/datagen/generate.py` from the user's Prism
Launcher instance and is never edited by hand (AGENTS.md rule 6).

`$SCRATCH` below is the session scratchpad directory (it is outside the repository).

## 1. The instance

Prism is a flatpak here: `P=~/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/instances`. Every
bundled version is generated from an instance of **that** pack version (`ManagedPackVersionName` in its
`instance.cfg`), and only one with a non-empty `minecraft/local/kubejs/export`. Several instances may have an
export (an old pack version kept beside the new one, a copy of the same version); list them:

```bash
for d in "$P"/*/; do n=$(ls "$d/minecraft/local/kubejs/export" 2>/dev/null | wc -l); [ "$n" -gt 0 ] && echo "$d $(grep -h ManagedPackVersionName "$d/instance.cfg")"; done
```

Pick the line whose version is the `--pack-version` you build; the instance path to pass is that directory plus
`/minecraft`. If no instance of that version has an export, the user has to run `/kubejs export` in game; ask them,
the generator cannot work without it. A generator change touches every bundled version: rebuild each one from its
own instance and check each (step 3).

For a new version, back its export up into the repository's git-ignored `exports/<version>/` (the export takes a
game run to make again):

```bash
mkdir -p exports/<version> && cp -a "$I/local/kubejs/export" "$I/../instance.cfg" "$I/options.txt" exports/<version>/
```

`exports/` holds only the export: the generator still needs the instance's mods, kubejs scripts and resource packs.
If an instance is lost, install that pack version again and copy `exports/<version>/export` back to
`minecraft/local/kubejs/export`.

## 2. Run

Keep the old dataset to compare against, then run the generator **in the background** (`run_in_background`): a
full run takes a few minutes, past the foreground tool timeout.

```bash
cp public/data/<version>/dataset.json "$SCRATCH/before.json"
python3 tools/datagen/generate.py --instance "$I" --pack-version <version> --generated-at <generatedAt>
```

- Rebuilding a version that is already bundled: `--generated-at` takes the current `generatedAt` from its
  `dataset.json`, so the diff shows only what the change did.
- A new pack version: leave `--generated-at` out, then add the version to the front of `BUNDLED_PACK_VERSIONS` in
  `src/lib/data/registry.ts` (newest first: the first one is the default). Older versions stay. Compare the new
  dataset with the previous version's (`check-dataset.py new.json public/data/<previous>/dataset.json`): the change
  list is what the pack changed, and new recipes often bring forms or names the generator does not know yet.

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
dataset). Run `npm run visual`; if only the data changed the screenshots, inspect each changed PNG and update
with `npm run visual:update`. Run `npm run search-eval:update` for a new version or an intended rank change reported by search-eval.
For icon changes look at the icons too: the `visual-check` skill screenshots the affected pages.

## Report

The instance used, the generator's summary line, the check script's four counts and the non-icon changes (or
"none"), and the test results.
