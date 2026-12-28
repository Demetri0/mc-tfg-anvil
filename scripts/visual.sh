#!/bin/sh
# Keep the image tag in sync with package.json, .github/workflows/deploy.yml and tests/README.md.
# Screenshots must be taken with the fonts of the pinned Playwright image. The container runs as the calling user,
# so the screenshots and test-results/ it writes stay theirs; HOME points at a writable place for npx.
exec docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -e PW_VISUAL=1 -v "$PWD":/work -w /work \
  mcr.microsoft.com/playwright:v1.66.1-noble npx playwright test --project visual "$@"
