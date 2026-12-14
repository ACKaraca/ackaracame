# Branch workflow

- The only long-lived branch is `master` (the default branch). No other branch stays around.
- Changes may be committed straight to `master` and pushed; a pull request is not required. Start from a fresh `master` (`git pull --ff-only origin master`). When several agents work in parallel, rebase onto `origin/master` before pushing; never force-push `master`.
- A short-lived branch with a PR is still fine for a change that wants review. Branch from `origin/master`, never from another feature branch; the repository deletes head branches on merge.
- Every push to `master` releases itself: `.github/workflows/deploy-master.yml` runs the quality gate (lint, typecheck, tests, rules tests, audit, build) and, only if it passes, deploys rules, indexes, Storage, Functions and Hosting. Nobody reviews the push, so run the checks related to your change first and watch the run (`gh run watch`); a red run leaves the previous release live.
- A local `firebase deploy` is only the fallback for when the workflow cannot run. Do it from an up-to-date `master`, so the live site always matches `master`.
