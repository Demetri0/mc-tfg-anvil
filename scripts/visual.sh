#!/bin/sh
# Screenshots must be taken with the fonts of the pinned Playwright image.
exec docker run --rm -e PW_VISUAL=1 -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.65.2-noble \
  npx playwright test --project visual "$@"
