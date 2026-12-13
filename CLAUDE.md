# Project rules (daily ship)

The source of truth is `SPEC.md` (what "done" means) and `features.json` (each acceptance criterion, pass/fail).

## How to work
- One feature per session. The gate only tests finished features + the one you're on, so stop once yours passes. Start by reading `PROGRESS.md` and `git log --oneline -15`, then run `./init.sh`.
- Pick the first feature in `features.json` with `"passes": false`. Build only that.
- Prove it works in a real browser before flipping its `passes` to true. Show the command output or screenshot.
- Commit after each feature with a short human title. If the repo has a remote, `git push` right after. Update `PROGRESS.md`: what's done, what's next, anything weird.
- When every feature passes, ask the `reviewer` agent. Fix what it finds.

## Never
- Placeholder, mock or "simple" implementations. If something is hard, say so in PROGRESS.md.
- Assume something isn't built: search the code first.
- Edit tests, screenshots baselines, `SPEC.md` or `scripts/check.sh` once `features.json` is locked. A hook blocks it. Fix the app.
- Fake a canvas/WebGL render or catch errors just to make checks green.

## Look first
If SPEC.md has a `## Look` section, session 1 builds only the hero frame (no features), saves `shots/look-*.png` and stops for Nithin to approve. Don't build features on an unapproved look.

## Checks
`scripts/check.sh` runs before you can stop: typecheck, lint, build, browser tests (console errors, failed requests, canvas actually drew, desktop + mobile screenshots, video). If it fails, keep going.

## For anything 3D / canvas
Set `document.body.dataset.ready = "1"` after the first real frame renders. Tests wait for it.
