# REVIEW.md

## Direction

- **Purpose:** a public demo where developers evaluate every library indicator on current data, through readable, interactive charts, and the reusable `@facioquo/indy-charts` package behind it.
- **Now:** an evaluation-ready showcase whose charts say what they show, and charts that embed in documentation and other sites.
- **Not here:** a user guide, so no documentation links, copyable code, or how-to UI in the demo; and indicator math anywhere but the .NET library.
- **Source:** [open Issues](https://github.com/facioquo/stock-charts/issues)

## Always check

- Are the diff and pull request materials free of private personal information and, in this public repository, of sensitive organizational information, including confidential or proprietary material?
- Does a change to the Worker, cache keys, or API routes avoid adding requests that miss every cache?
- Does a chart keep the library's own defaults and labels, except where the pull request says why the demo differs?

## Must, should, never

- **Never:** compute an indicator anywhere but `server/WebApi.Core`, which calls the library for both the ASP.NET Core host and the Worker's WebAssembly build.

## Do not report

- Formatting, ESLint, typecheck, and Markdown lint findings; CI enforces them.
- Generated files under `web/public/data/chart-api/`.
- A `tsx` devDependency or `tsx <file>.ts` script: repository scripts run under `tsx` by design, even where Node can strip types. Never suggest `node <file>.ts`.
- That a change to `.github/zizmor.yml` does not trigger the workflow lint: only workflow file changes trigger it, by design.
- That linter installs are unpinned, by design: actionlint is built from `main`, not a pinned commit or `@latest`, and rebuilt on every setup.

## Org review preferences

These are defaults a reviewer weighs, never a checklist in place of its own review.

- The change solves the stated problem at its cause, with the simplest change that does.
- The premise the change rests on holds; a convention copied without its reason is worth questioning.
- Weigh deleting over adding: unused code and speculative options are usually worth raising.
