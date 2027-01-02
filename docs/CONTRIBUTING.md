# Contributing guidelines

Thanks for taking the time to contribute! We accept:

- Bug reports and fixes
- Demonstrations of other `FacioQuo.Stock.Indicators` NuGet package features

## Reporting bugs

Submit an Issue with a clear description of the problem, steps to reproduce, code samples, and any reference materials.

## Development setup

Follow the [quick start](../README.md#quick-start) to install the prerequisites and run the website and the API. Then install the developer tools: the .NET local tools, ShellCheck, actionlint, and the Chromium that the E2E tests launch. Building actionlint needs [Go](https://go.dev/dl/).

```bash
bash scripts/setup-tools.sh
```

In VS Code, the tasks "Setup: Developer tools" and "Setup: .NET WebAssembly tools" do the same. On Linux and WSL, a browser that fails to launch for a missing system library needs this once per machine; it uses `sudo`:

```bash
pnpm --filter @stock-charts/playwright-tests exec playwright install-deps chromium
```

[AGENTS.md](../AGENTS.md) describes the repository's structure, commands, and conventions, for people and AI coding agents alike. [server/edge/README.md](../server/edge/README.md) covers the API's Worker, its datasets, and its deployment.

## Before you open a pull request

Run these from the repository root. Each must pass, and CI checks them again:

```bash
pnpm run lint:fix              # Fix formatting and lint findings
pnpm run lint                  # No warnings
dotnet build Charts.slnx       # No errors
pnpm run test:all              # Website, library, .NET, and browser tests
pnpm --filter @stock-charts/edge run test   # Edge Worker tests
```

- `pnpm run lint` leaves out `lint:workflows`, because the CI runner that lints has no actionlint. The Actions workflow checks the workflows instead.
- Fix a lint finding instead of suppressing it.
- Keep changes small and focused, with one contribution in each pull request.

### Codacy (optional, local)

Codacy analyzes every pull request as a required check, configured by `.codacy.yml`. To see its findings before you push, set up Codacy's own agent tooling in your user environment; nothing in this repository installs it:

- **Claude Code**: install the [Codacy Skills](https://docs.codacy.com/codacy-skills/) plugin and the CLIs it drives, then sign in with `codacy login`.
- **Other agents**: add the [Codacy MCP server](https://github.com/codacy/codacy-mcp-server) to your own MCP configuration, with an account token in `CODACY_ACCOUNT_TOKEN`.

Create tokens under Codacy → My account → Access management. Never commit one.

## Submitting changes

Submit a pull request with a clear description of what it changes and why. New to this? See [Contributing to open-source GitHub projects](https://codeburst.io/a-step-by-step-guide-to-making-your-first-github-contribution-5302260a2940) and GitHub's [pull requests guide](http://help.github.com/pull-requests/).

Merging to `main` does not deploy the website or the API. A maintainer runs the **Deploy website** workflow (`workflow_dispatch`) on `main`, and its **Verify the offline snapshot** step fails the run unless `https://charts.stockindicators.dev/data/chart-api/quotes.json` parses as JSON. Previews are behind Cloudflare Access, so that step runs on `main` only.

The indy-charts docs site is the exception: the **Deploy docs site** workflow deploys it when a merge to `main` changes the site or a library it bundles.

## Contact us

Contact us through the NuGet [Contact Owners](https://www.nuget.org/packages/FacioQuo.Stock.Indicators) method, privately direct message [@daveskender](https://twitter.com/messages/compose?recipient_id=27475431) on Twitter, or [submit an Issue](https://github.com/facioquo/stock-charts/issues) with your question if it is publicly relevant.

Thanks,
Dave Skender
