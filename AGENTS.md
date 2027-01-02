# Stock Charts

Full-stack financial charting application showcasing the [FacioQuo.Stock.Indicators](https://www.nuget.org/packages/FacioQuo.Stock.Indicators) NuGet package. React frontend with Chart.js visualization and a .NET backend, both hosted on Cloudflare.

## Primary directive

Enable developers to quickly evaluate and understand the FacioQuo.Stock.Indicators library capabilities through interactive financial charting demonstrations, accelerating their decision-making about library adoption and reducing integration learning time.

## Secondary directives

1. Provide reference implementation patterns that developers can copy into their own projects to reduce implementation errors and time-to-production (not as important as evaluation acceleration)
2. Ensure seamless first-run experience for developers on all platforms through automated setup and clear documentation (not as important as #1)
3. Maintain visual quality and performance that reflects real-world production requirements so developers can trust the library's capabilities (not as important as #2)

## Repository structure

```text
stock-charts/
├── package.json              # Root workspace config
├── eslint.config.ts          # The one ESLint config for every package, script, and Markdown fence
├── tsconfig.base.json        # Strictness every package tsconfig extends
├── tsconfig.json             # Root tooling: eslint.config.ts and scripts/
├── pnpm-workspace.yaml       # pnpm workspace definition
├── .changeset/               # Pending release notes for @facioquo/indy-charts
├── Charts.slnx                # .NET solution file
├── web/                      # React + Vite frontend
│   ├── src/
│   │   ├── charting/         # Chart controllers and canvas helpers
│   │   ├── components/       # React components
│   │   ├── services/         # Data fetching and state services
│   │   └── styles/           # SCSS stylesheets
│   ├── public/data/chart-api/  # Committed offline snapshot of the API (generated)
│   ├── index.html            # App shell
│   ├── vite.config.ts        # Vite config
│   ├── tsconfig.json         # TypeScript config
│   └── package.json          # Frontend dependencies
├── libs/                     # Shared TypeScript libraries
│   ├── chartjs-financial/    # Chart.js financial chart types (candlestick, OHLC, volume)
│   └── indy-charts/          # Reusable financial indicator charts library
│       ├── backing-api.yml   # Published HTTP contract for a self-hosted data source
│       └── llms.md           # Agent guide; built to dist/llms.txt
├── server/                   # Backend
│   ├── WebApi.Core/          # Indicator routes, batch, and catalog, with no web framework
│   │   ├── Models/           # Data models
│   │   └── Services/         # Route table, calculations, and responses
│   ├── WebApi.Wasm/          # WebAssembly build of WebApi.Core, run by the edge Worker; not in Charts.slnx
│   ├── WebApi.Tests/         # xUnit tests for the Web API
│   ├── edge/                 # Cloudflare Worker: serves the API with caching and CORS + quote refresh cron
│   ├── reference-answers.cs  # Answers routes on native .NET, for the Worker to be checked against
│   ├── quote-dataset.contract.json  # Shared R2 dataset fixture (asserted from both languages)
│   ├── Directory.Build.props     # Centralized MSBuild settings (framework, analyzers)
│   └── Directory.Packages.props  # Centralized NuGet versions
├── tests/
│   ├── playwright/           # End-to-end tests against web + VitePress
│   └── vitepress/            # Docs site (Cloudflare Worker) + indy-charts integration host
├── docs/                     # Contributing guidelines
├── scripts/                  # TypeScript utility scripts run by tsx, and setup and clean shell scripts
└── .github/
    └── workflows/            # CI/CD configs
```

## Commands

```bash
# Install dependencies
pnpm install                   # Install all workspace dependencies

# Setup (or VS Code task "Setup: Developer tools")
bash scripts/setup-tools.sh    # .NET local tools, ShellCheck, actionlint, E2E browser
dotnet workload install wasm-tools # Builds the API for the Worker (task "Setup: .NET WebAssembly tools")

# Development
pnpm start                         # Start React dev server (http://localhost:4200)
pnpm run edge:dev                  # Start the API in its Worker (http://localhost:8787)
pnpm run edge:build-api            # Build WebApi.Wasm into server/edge/dotnet
pnpm run edge:check-api            # Check the Worker answers every indicator as native .NET does

# Building
pnpm run build                # Build all workspaces
pnpm run build:prod           # Production build with optimizations
dotnet build Charts.slnx       # Build .NET solution

# Code quality
pnpm run lint                 # library build, lint:ts, lint:prettier, lint:md, lint:css, lint:dotnet, lint:sh, then typecheck
pnpm run lint:fix             # Auto-fix linting issues
pnpm run lint:ts              # ESLint over the whole repository, warnings fail
pnpm run lint:workflows       # actionlint over the GitHub workflows
pnpm run typecheck            # Typecheck the root tooling and every workspace, spec files included

# Testing
pnpm run test                 # Unit tests of the scripts and every pnpm package, the edge Worker included
pnpm run test:all             # Website, library, .NET, and browser tests; not the edge Worker's
pnpm --filter @stock-charts/edge run test          # Edge Worker tests only
pnpm --filter @stock-charts/web run test           # Frontend tests only
pnpm run test:dotnet          # Backend tests only
dotnet test --project server/WebApi.Tests/WebApi.Tests.csproj  # .NET tests directly

# Offline snapshot the demo falls back to when the API is down (needs network)
pnpm run generate:offline-snapshot   # Rewrites web/public/data/chart-api; commit the result

# Releasing @facioquo/indy-charts (see .changeset/README.md)
pnpm changeset                # Describe a consumer-visible change; commit with the PR
pnpm run changeset:status     # Show what would be released

# Workspace-specific
pnpm --filter @stock-charts/web run <command>      # Run command in web workspace
```

## Code style

### Lint and TypeScript baseline

- **One ESLint config**: the root `eslint.config.ts` lints every package, script, and TypeScript fence in Markdown.
  - The config applies typescript-eslint's `strictTypeChecked` through the project service.
  - The project service type-checks a file through its package's `tsconfig.json`, so a new TypeScript file goes in that tsconfig's `include`.
  - Packages have no ESLint config or `lint` script of their own.
- **One strictness baseline**: every `tsconfig.json` extends `tsconfig.base.json`, which adds `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` to `strict`. A library's `tsconfig.build.json` narrows its `tsconfig.json` to the shipped files.
- **No suppressions**: no `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, or `prettier-ignore`. Fix the code instead of loosening a rule.
- **Formatting split**: Prettier formats code, JSON, and YAML; markdownlint formats Markdown, so `.prettierignore` skips `*.md`.
- **pnpm for every Node.js command**: use `pnpm run <script>`, `pnpm exec <declared tool>`, or `pnpm dlx <tool>`. Do not use `npx` or `npm exec`.
  - Exception: consumer install instructions in package READMEs may show each package manager.
  - Repository scripts are TypeScript, run by `tsx` from a `package.json` script, except the shell scripts that set up and clean a workstation.
  - CI steps and VS Code tasks call those package scripts.
- **.NET analysis**: every analyzer finding fails the check, hidden ones included.
  - `pnpm run lint:dotnet` verifies.
  - `pnpm run lint:dotnet:fix` applies the available fixes.
  - `.editorconfig` reports every Roslynator rule as a build warning.
  - CI builds with `-warnAsError`.
- **Workflows**: actionlint, with ShellCheck, checks `.github/workflows/` in CI. Each job sets up with `pnpm/setup`, which reads Node.js from `devEngines.runtime`, and takes registry auth from a step-level `pnpm_config__auth`.

### Frontend (TypeScript/React)

- Function components with hooks and typed props.
- Effects that fetch or subscribe return a cleanup, so no state is set after unmount.
- Every request handles its loading and failure states.

### Backend (C#/.NET)

- Record types for data that crosses an API boundary, not `object` or an anonymous type.
- Async methods take a `CancellationToken` and pass it on.
- Public methods validate their arguments before any work.

## Architecture

### Frontend architecture

- **React v19 + Vite v8**: strict mode, function components, and a hot-reloading dev server
- **Primer React**: every control except the indicator rows and color swatches is a stock `@primer/react` component, with `@primer/octicons-react` icons and `@primer/primitives` tokens. `PrimerRoot` wraps the app in Primer's `ThemeProvider` and `BaseStyles`, following the site's dark/light switch.
  - Controls take Primer's colors as shipped. The site theme (`--bg`, `--text`, …) colors only the page, the title block, the site's own text, and the charts.
  - Only public Primer packages are used, so anyone can contribute.
- **TypeScript 7**: `tsc` comes from `@typescript/native`, an alias of `typescript@7`. The `typescript` name is the `@typescript/typescript6` alias, because typescript-eslint still imports the TypeScript 6 API; drop that alias once typescript-eslint supports TypeScript 7.
- **Chart.js v4+**: Financial chart types in `libs/chartjs-financial/`; bundled into `@facioquo/indy-charts` dist
- **React Router v8**: Client-side routing; import from `react-router`, and `RouterProvider` from `react-router/dom`
- **Offline snapshot**: `web/public/data/chart-api/` holds every catalog indicator at its default parameters, plus the demo's opening selections. `ApiClient` reads it when the API is unreachable, so a visitor with no cache still gets charts.
  - Regenerate it after the catalog, `DEFAULT_INDICATORS`, or the `@facioquo/indy-charts` version changes.
- **Docs site deploys** (`tests/vitepress`): `deploy-docs-site.yml` deploys the `indy-charts-docs` Worker when the site or a library it bundles changes. Its `paths` filter lists what counts.

Client-side project dependencies are strictly in this direction only: web → indy-charts → chartjs-financial

### Backend architecture

- **Web API**: REST endpoints for chart data. `server/WebApi.Core` answers every route; `server/WebApi.Wasm` compiles it for the Worker.
  - `IndicatorRoutes.cs` is the route table. A lambda's parameter names are the route's query parameters, so adding a route is one entry there.
  - The library's `IndicatorJsonContext` serializes bars and results. A response type of this repository's own needs a `JsonSerializable` entry in `ApiJson.cs`, because the trimmed WebAssembly build has no reflection-based serialization.
- **FacioQuo.Stock.Indicators**: the NuGet library that computes every indicator the API serves, called from `server/WebApi.Core/Services/`
- **Indicator catalog**: `Service.Metadata.cs` holds one `ChartListing` per indicator with presentation only: templates, colors, line styles, and thresholds. `LibraryCatalog` extends the library's `Catalog` listing with it. Everything else comes from the library, so the demo offers what the library accepts.
  - A `ChartListing` overrides a library value only where the demo differs from it. Examples are a variant of a listing charted several ways, or a fixed comparison symbol.
  - A result the library does not list needs its own display name.
  - A route or parameter named differently from the library needs an entry in its alias maps. A numeric library parameter an endpoint does not take goes in `NotServed`. A library listing the demo does not chart goes in `NotOffered`.
  - `LibraryCatalogTests` fails when a served parameter list differs from its endpoint's signature. It fails when a library listing is neither charted nor marked not offered. It fails when a chart value repeats the library's, or a threshold differs from the library's levels for its pane.
- **Cloudflare Worker** (`server/edge/`): answers CORS preflight, serves cached responses, and computes misses with the WebAssembly build. Its `scheduled` cron refreshes quote datasets from Alpaca into R2.
- **R2**: stores one quote dataset per symbol, keyed by symbol and bar interval. The Worker reads them through its R2 binding
- **Shared .NET settings**: `Directory.Packages.props` holds NuGet versions. `Directory.Build.props` holds the target framework, language version, and analyzer switches, so no `.csproj` restates them.

#### Backend testing

`global.json` opts `dotnet test` into the Microsoft Testing Platform (MTP) runner.

- `WebApi.Tests` is a self-hosting xUnit.net v3 executable
- The project carries no VSTest packages and no `.runsettings` file
- Name the project with `--project`
- Place test application arguments (`--report-xunit-trx`) after a `--` separator
- Unrecognized tokens become test filters and silently match zero tests

#### Caching

Each tier answers repeat requests before the next one is asked:

1. **Worker response cache** (`server/edge/src/index.ts`) — the outermost tier, local to each Cloudflare location. A hit costs no compute time.
2. **Shared response cache** (`server/edge/src/shared-cache.ts`) — computed responses in R2 under `responses/`, shared by every location and served while the quote datasets are unchanged. Keys are scoped to the deployed Worker version.
3. **In-memory quotes** — the Worker keeps each dataset parsed, and reads it again only when R2 holds a changed one (`server/edge/src/compute.ts`).
4. **`Cache-Control: public, max-age=...`** — lets browsers and the CDN serve repeats.

Responses computed from the bundled failover quotes are `no-store`. No edge or browser tier keeps them after a storage outage.

Every tier takes its lifetime from `max-age`, which `cacheDuration` in `server/WebApi.Core/Services/ChartsApi.cs` sets.

Worker cache entries are keyed by URL alone. All CORS headers are stripped before storage. The correct `Access-Control-Allow-Origin` is written per request on the way out. One entry therefore serves every allowed origin safely.

#### Quote dataset contract

`server/edge/src/quotes.ts` writes **PascalCase** JSON. The API deserializes with default, case-sensitive `JsonSerializerOptions`, so camelCase would silently produce default-valued bars. `server/quote-dataset.contract.json` is asserted from both sides — in `server/edge/src/quotes.spec.ts` and `server/WebApi.Tests/Services/QuoteDatasetContractTests.cs`.

#### Published interface contract

`libs/indy-charts/backing-api.yml` specifies the HTTP interface `createApiClient` expects, for consumers hosting their own data source. It ships in the package, so it is a public contract.

These change the contract. Update `backing-api.yml` in the same pull request, and add a changeset:

- A field added to or removed from `IndicatorListing`
- A status code the client acts on
- A FacioQuo.Stock.Indicators version bump that moves `Bar`, which is defined upstream rather than here

Adding an indicator does not. Each catalog entry carries the `endpoint` and `parameters` it accepts, so the contract stays put.

Two guards run in CI. `backing-api.spec.ts` asserts the document against the exported types and the published `files`; `lint:openapi` checks it structurally.

Neither compares against a live server. Verify a wire-shape change against a real response.

#### Agent guide

`libs/indy-charts/llms.md` is the pattern book for the package, covering the charting API and hosting the backing API. The build copies it to `dist/llms.txt`, the name agents look for under an installed package. Author the markdown; the built file is generated.

Lead with the mistake a caller makes, and state what the types cannot: the teardown contract, which status codes the client retries, where a chart renders.

`info.version` in the contract is a placeholder; the build overwrites it from `package.json`. Do not wire it to a test that compares the two, or every release pull request fails.

### Financial charts integration

Financial chart types (`candlestick`, `ohlc`, `volume`) are maintained in `libs/chartjs-financial/` and bundled into `@facioquo/indy-charts`:

- **Registration**: call `setupIndyCharts()` once, as `web/src/main.tsx` does. In Vue or VitePress, `setupIndyChartsForVue()` registers only `<StockIndicatorChart>`, which calls `setupIndyCharts()` when it loads, so call it yourself before building a chart by hand.
- **Data shape**: OHLC points as `{ x: timestamp, o, h, l, c }`
- **Performance**: for 5k-10k candles, disable animations and use non-intersecting tooltip mode
- **Attribution**: Derived from [chartjs/chartjs-chart-financial](https://github.com/chartjs/chartjs-chart-financial)

## Boundaries

### ✅ Always do

- Before marking work complete, pass these with zero warnings:
  - `pnpm run lint:fix`
  - `pnpm run lint`
  - `pnpm run build`
  - `dotnet build Charts.slnx`
  - `pnpm run typecheck`
  - `pnpm run test:all`
  - `pnpm --filter @stock-charts/edge run test`
- Write unit tests for business logic
- Update documentation when changing project structure
- Handle errors explicitly, and validate inputs before processing
- Keep package versions in their central files (pnpm workspaces, Directory.Packages.props)

### ⚠️ Ask first

- Adding new npm or NuGet dependencies
- Modifying workspace configuration (package.json, vite.config.ts, Charts.slnx)
- Changing CI/CD workflows (.github/workflows/)
- Modifying build configurations (tsconfig.json, .csproj files)
- Changing environment configurations
- Adding new API endpoints or Worker handlers
- Breaking `libs/indy-charts/backing-api.yml` — removing a field, narrowing a type, or changing a status code the client acts on, each of which breaks a consumer's own data source
- Changing Cloudflare deployment config (`server/edge/wrangler.jsonc`, `tests/vitepress/wrangler.jsonc`)
- Modifying Chart.js extension implementations
- Changes to setup scripts that affect cross-platform compatibility

### 🚫 Never do

- Suppress a TypeScript or ESLint finding
- Suppress a Roslynator or .NET analyzer warning without justification
- Use `any` types or disable strict mode
- Skip or ignore failing tests
- Remove error handling to "simplify" code
- Commit secrets, API keys, or credentials
- Delete test coverage or reduce test scenarios
- Mix frontend and backend code in same directory
- Use CommonJS `require()` in frontend (use ES6 imports)
- Hardcode environment-specific values (use environment configs)

## One-time setup

1. **Setup**: VS Code task "Setup: Developer tools", which runs `pnpm install` first
2. **WebAssembly tools**: VS Code task "Setup: .NET WebAssembly tools"
3. **Credentials** (optional): Alpaca API credentials drive the scheduled quote refresh
   - Production: `wrangler secret put ALPACA_KEY` / `ALPACA_SECRET` (see [server/edge/README.md](server/edge/README.md))
   - Charts render without credentials from the bundled backup dataset
   - The backup covers the default symbol only, so the three endpoints that compare against a second security (beta, correlation, and price relative strength) return 503 until that security's quotes are stored in R2

To debug, "Attach to .NET process" works on the `WebApi.Tests` host. The API in the Worker has no .NET debugger.

## Pull request conventions

PR titles follow Conventional Commits format: `type: Subject` (no scope)

- `type` is lowercase: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`, `plan`
- `Subject` starts with an uppercase letter; keep total title length ≤ 65 characters
- Ignore for PRs labeled `bot`, `dependencies`, or `automated`

Pull request screenshots of the React site are captured on request:

- `.github/workflows/pr-screenshots.yml` adds a **Trigger screenshots** box to the description of a pull request that changes what the site shows, when it opens ready, is pushed to, is reopened, or is marked ready.
- Ticking the box captures before and after images of the changed scenes into the description; the run then unticks the box, so a later tick captures a later push.
- Tick it when the review needs screenshots, such as for a change meant to alter a view; leave it unticked for a dependency update or a refactor.
- A change to only Markdown or unit tests is offered no box.
- The scenes live in `tests/playwright/pr-screenshots.spec.ts`; add one there when a change alters a view no scene shows.
- CI owns the section between the `pr-screenshots` markers; leave it unedited unless you are fixing that workflow.
- The full rules are under "Pull request screenshots" in `@facioquo/design-system`'s `llms.txt`.
