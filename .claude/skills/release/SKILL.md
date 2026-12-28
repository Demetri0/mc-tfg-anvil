---
name: release
description: Use when shipping work in this repository to the live site, when the user says "выкатывай", "выкатить", "сливай", "ship it", "deploy" or "release", or when merging a finished branch into main. The site deploys from every push to main.
---

# Release

Every change to `main` deploys the site (GitHub Pages, `.github/workflows/deploy.yml`), and `main` changes only
through a merged pull request. So every merge is a release: it gets a version, a CHANGELOG section and a tag. The footer shows the version from `package.json`.

## Before you start

- Merge and push only on the user's go-ahead for this branch ("выкатывай", "сливай", "да, сливай"). Approval for
  an earlier branch does not carry over. Without it, finish everything up to step 4 on the branch and end the
  message with the question in a paragraph of its own: "Слить `<branch>` в `main`, поставить тег `v<version>` и
  отправить на GitHub?"
- Talk to the user in Russian; commits, CHANGELOG and tag messages are in English.

## Steps

1. **What ships.** `git fetch -q origin`, then `git log --oneline $(git describe --tags --abbrev=0 origin/main)..<branch>`.
   Everything listed goes out in this release, including commits already on `main` that no tag covers.
2. **The version.** Any `feat` in that list raises the minor number (0.6.1 → 0.7.0); fixes, styles and docs alone
   raise the patch number (0.6.1 → 0.6.2).
3. **On the branch, never on `main`:**
   - `npm version <x.y.z> --no-git-tag-version` (changes `package.json` and `package-lock.json` together);
   - a new top section in `CHANGELOG.md`, `## [x.y.z] - <today>`, with `### Added` / `### Changed` / `### Fixed`,
     one line per change a user would notice, covering every commit from step 1; and a compare link at the
     bottom: `[x.y.z]: https://github.com/Demetri0/mc-tfg-anvil/compare/v<previous>...vx.y.z`;
   - `npm run format`, then commit (a fix may carry the bump in its own commit; otherwise `chore(release): x.y.z`).
4. **Checks, on the branch:** `npm run verify`, `npm run build && npm run e2e`, `npm run visual`, and
   `python3 -m unittest discover -s tools/datagen/tests` when `tools/` or `public/data/` changed. All green, or
   stop and report the failure with its output.
5. **Pull request.** `main` is protected (ruleset "Protect Main", no bypass): it takes changes only through a pull
   request whose required checks pass on a branch up to date with `main` (`build`, `visual`, `coverage`, `audit`,
   `dependency-review`). A direct push to `main` is refused.
   ```bash
   git push -q -u origin <branch>
   gh pr create --base main --head <branch> --title "x.y.z: <what the release is>" --body "<CHANGELOG lines, checks>"
   ```
   Behind `main`: rebase the branch on `origin/main`, rerun step 4, push (a rebased branch is a new branch: push it
   under a new name rather than force-pushing).
6. **Wait for the checks** in the background, then read each job's result; the exit code of a watch is not enough:
   ```bash
   gh pr checks <pr> --required --watch
   gh pr checks <pr> --required --json name,state -q '.[] | "\(.name) \(.state)"'
   ```
   Every required check `SUCCESS`, or stop and report the failure with its log (`gh run view <run> --log-failed`).
   Never merge a pull request with a failed or pending required check.
7. **Merge and tag** the merge commit on `main` (release tags `v*` are protected: they cannot be moved or deleted,
   so check the commit before tagging):
   ```bash
   gh pr merge <pr> --merge --subject "Merge x.y.z: <what the release is>"
   git checkout -q main && git pull -q --ff-only
   git tag -a vx.y.z -m "vx.y.z: <what the release is, a few words>" && git push -q origin vx.y.z
   git branch -d <branch>
   ```
8. **Watch the deploy** in the background (`run_in_background`), it takes several minutes:
   `gh run watch $(gh run list --branch main --workflow deploy.yml --limit 1 --json databaseId -q '.[0].databaseId') --exit-status`,
   then `gh run view <run> --json jobs -q '.jobs[] | "\(.name) \(.conclusion)"'`: deployed means the `deploy` job
   is `success`. Report the outcome when it arrives; until then say it is still running.

## The report (Russian)

Version and tag, what changed for the user (from the CHANGELOG section), the check counts (tests, e2e), and the
deploy state: passed, failed with the reason, or still running.

## Common mistakes

| Mistake                                   | Instead                                                                    |
| ----------------------------------------- | -------------------------------------------------------------------------- |
| CHANGELOG lists only the branch's own fix | Cover every commit since the last tag (step 1)                             |
| Version bumped on `main` after the merge  | Bump on the branch, so `main` only moves by fast-forward                   |
| Only `verify` before the merge            | e2e too: CI runs it, and a red CI leaves the site on the old version       |
| Merged with a red or pending check        | `gh pr checks --required` shows every required check `SUCCESS` first       |
| Lightweight tag (`git tag v1`)            | Annotated: `git tag -a … -m …`; `--follow-tags` pushes only annotated tags |
| Waiting for CI in the foreground          | Background it; a foreground wait hits the tool timeout                     |
| Saying "deployed" when the push succeeded | Deployed means the CI run finished with success                            |
