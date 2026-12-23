---
name: visual-check
description: Use when a UI change in this repository needs to be seen, not only tested - layout, icons, colours, Russian texts, the phone width - or when the user sends a screenshot of a problem and you want to see the same page yourself.
---

# Visual check

See the built app the way the user does (Russian UI, dark theme) and look at the PNGs with Read.

`$SCRATCH` below is the session scratchpad directory (it is outside the repository).

```bash
npm run build
npx vite preview --port 4317 --strictPort   # run_in_background; keep its task id to stop it later
node .claude/skills/visual-check/scripts/shot.mjs "$SCRATCH/shots" '/m/steel?seed=1' '/r/tfc:anvil/steel_ingot?seed=1&at=steel'
node .claude/skills/visual-check/scripts/shot.mjs "$SCRATCH/shots" '/m/steel?seed=1' --phone
```

- **Port 4317**, not 4173: the e2e suite serves on 4173 and would collide.
- **Addresses** are the part after `#`, in the format of AGENTS.md ("The address is the screen's state"):
  `/m/<metal>?seed=1`, `/r/<recipe id>?seed=1[&at=<metal>]`, `/other?seed=1`, `/fav?seed=1`. Metal keys and recipe
  ids are in `public/data/<version>/dataset.json`.
- **Flags:** `--en` for the English UI, `--light` for the light theme, `--phone` for 360×740 with touch. The
  defaults (Russian, dark) are what the user sees.
- The script prints one full-page PNG path per address; open each with Read. To show the user a detail, crop it
  with PIL rather than describing it.
- **A state reached by clicks:** `--click=<button name>`, repeatable, presses buttons by their exact accessible
  name in the chosen language after the page loads: `--click=Все` for the All metals tab, `--click=Меню` for the
  menu. Names are in `messages/<locale>.json`. For anything else (typing, links), extend `shot.mjs` in place: a
  copy outside the repository cannot import `playwright`.
- Rebuild after every code change: preview serves `dist/`, not the sources.
- Stop the preview by its task id (or the PID you started) when done, never with a broad `pkill`.

When you name a screenshot to the user, give its full absolute path.
