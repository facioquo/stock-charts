# Contributing guidelines

Thanks for taking the time to contribute! We accept:

- Bug reports and fixes
- Demonstrations of other `FacioQuo.Stock.Indicators` NuGet package features

## Reporting bugs

Submit an Issue with a clear description of the problem, steps to reproduce, code samples, and any reference materials.

## AI agents

If you're using AI coding agents (GitHub Copilot, Claude, etc.), refer to [AGENTS.md](../AGENTS.md) for comprehensive project context including directives, structure, commands, and boundaries.

## Development setup

### Prerequisites

**All platforms:**

- [Git](https://git-scm.com/) and [Node.js](https://nodejs.org/) (v26 LTS or later)
- [pnpm](https://pnpm.io/) (v12 or later) - Installed via platform package managers:
  - **macOS**: Homebrew (`brew install pnpm`)
  - **Windows**: winget (`winget install pnpm.pnpm`)
  - **Linux**: Corepack (`corepack enable && corepack prepare pnpm --activate`)
- [.NET SDK](https://dotnet.microsoft.com/download/dotnet) (v11.0 or later)
- [Visual Studio Code](https://code.visualstudio.com/) (recommended) or [Visual Studio](http://visualstudio.com)
- .NET WebAssembly tools (`dotnet workload install wasm-tools`) - _optional_, only to run the API as deployed via `pnpm run edge:dev`

### Installation

Clone the repository and install dependencies:

```bash
git clone https://github.com/facioquo/stock-charts.git
cd stock-charts
pnpm install
```

Then install the developer tools (.NET local tools, ShellCheck, actionlint, and the Chromium the E2E tests launch), which needs [Go](https://go.dev/dl/) to build actionlint:

```bash
bash scripts/setup-tools.sh
```

Trust the ASP.NET Core certificate for <https://localhost:5001> with `dotnet dev-certs https --trust`.

In VS Code, `Ctrl+Shift+P` → "Tasks: Run Task" → "Setup: Developer tools" and "Setup: HTTPS dev certificate" do the same. On Linux and WSL, a browser that fails to launch for a missing system library needs `pnpm --filter @stock-charts/playwright-tests exec playwright install-deps chromium` once per machine; it uses `sudo`.

### Verify installation

After installation, verify all tools:

```bash
node --version    # Should be v26+
pnpm --version    # Should be 12+
dotnet --version  # Should be 11.0+
```

### Quick setup

```bash
# Clone and install
git clone https://github.com/facioquo/stock-charts.git
cd stock-charts
pnpm install
```

### Start development environment

**Option 1: VS Code Tasks** (recommended)

```bash
# Ctrl+Shift+P → "Tasks: Run Task" → "Run: Full development stack"
```

This starts the Web API and the React dev server.

### Start manually

Open 2 terminals and run in order:

```bash
# Terminal 1: Web API
cd server/WebApi && dotnet run

# Terminal 2: React dev server (Vite)
pnpm start
```

Access at: Website <http://localhost:4200>, Web API <https://localhost:5001>

No storage emulator or cloud credentials are required. Without a reachable quote host the API
falls back to a bundled backup dataset, so a fresh clone renders charts immediately.

### Running the API as deployed

In production the API runs as WebAssembly inside a Cloudflare Worker that owns caching and CORS.
To reproduce that locally (requires `dotnet workload install wasm-tools`):

```bash
pnpm run edge:dev   # Worker and API on http://localhost:8787
```

See [server/edge/README.md](../server/edge/README.md) for the full local workflow, the R2 dataset
contract, and deployment steps.

### Project structure

The repository uses **pnpm workspaces**:

```text
stock-charts/          # Root
├── package.json       # Workspace config + shared scripts
├── pnpm-workspace.yaml # pnpm workspace definition
├── web/               # React + Vite frontend
└── server/            # Backend
    ├── WebApi.Core/   # Indicator routes and calculations
    ├── WebApi/        # ASP.NET Core host for local development
    ├── WebApi.Wasm/   # WebAssembly build the Worker runs
    └── edge/          # Cloudflare Worker: serves the API + quote refresh cron
```

Available pnpm scripts are in `package.json`. Key scripts:

- `pnpm run build` / `pnpm run build:prod` — Build workspaces
- `pnpm run lint` / `pnpm run lint:fix` — Lint and fix
- `pnpm run test:all` — Run all tests

`pnpm run lint` leaves out `lint:workflows` because the CI runner that lints has no actionlint; the Actions workflow checks the workflows instead.

Workspace-specific: `pnpm --filter @stock-charts/web run build`

## Development workflow

1. **Make your changes**
2. **Run checks** (before committing):
   - Lint and format: `pnpm run lint:fix`
   - Test: `pnpm run test:all`
   - Build: `dotnet build Charts.slnx`

## Code quality requirements

All contributions must pass these checks (required before PR acceptance):

- ✅ **Linting and formatting:** `pnpm run lint` (zero warnings)
- ✅ **Build:** `dotnet build Charts.slnx` (no errors)
- ✅ **Tests:** `pnpm run test:all` (all pass)
- ✅ **No linting suppressions** without team review

### Codacy (optional, local)

Codacy analyzes every pull request as a required check, configured by `.codacy.yml`. To see its findings before you push, set up Codacy's own agent tooling in your user environment; nothing in this repository installs it:

- **Claude Code**: install the [Codacy Skills](https://docs.codacy.com/codacy-skills/) plugin and the CLIs it drives, then sign in with `codacy login`.
- **Other agents**: add the [Codacy MCP server](https://github.com/codacy/codacy-mcp-server) to your own MCP configuration, with an account token in `CODACY_ACCOUNT_TOKEN`.

Create tokens under Codacy → My account → Access management. Never commit one.

## Guidelines for contributions

- Read first: [Contributing to open-source GitHub projects](https://codeburst.io/a-step-by-step-guide-to-making-your-first-github-contribution-5302260a2940)
- **Keep changes small and focused.** Do not comingle multiple contributions in one PR.
- **Build must pass.** As a demo project, all PRs must build and run without errors.
- **Failed builds block acceptance.** Ensure all checks pass locally before opening a PR.

## Submitting changes

Submit a Pull Request with a clear description of what you've done. See [pull requests guide](http://help.github.com/pull-requests/) for details.

Merging to `main` does not deploy the website or the API. Those releases are manual: a maintainer runs the **Deploy website** workflow (`workflow_dispatch`) on `main`, and its **Verify the offline snapshot** step fails the run unless `https://charts.stockindicators.dev/data/chart-api/quotes.json` parses as JSON. Previews are behind Cloudflare Access, so the step runs on `main` only. Turnaround time varies.

The indy-charts docs site is the exception: the **Deploy docs site** workflow deploys it when a merge to `main` changes the site or a library it bundles.

## Contact us

Contact us through the NuGet [Contact Owners](https://www.nuget.org/packages/FacioQuo.Stock.Indicators) method, privately direct message [@daveskender](https://twitter.com/messages/compose?recipient_id=27475431) on Twitter, or [submit an Issue](https://github.com/facioquo/stock-charts/issues) with your question if it is publicly relevant.

Thanks,
Dave Skender
