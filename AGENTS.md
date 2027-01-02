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
│   ├── WebApi/               # HTTP host for WebApi.Core, for local development
│   ├── WebApi.Wasm/          # WebAssembly build of WebApi.Core, run by the edge Worker; not in Charts.slnx
│   ├── WebApi.Tests/         # xUnit tests for the Web API
│   ├── edge/                 # Cloudflare Worker: serves the API with caching and CORS + quote refresh cron
│   ├── Dockerfile            # Container image for the Web API, kept for rollback
│   ├── quote-dataset.contract.json  # Shared R2 dataset fixture (asserted from both languages)
│   ├── Directory.Build.props     # Centralized MSBuild settings (framework, analyzers)
│   └── Directory.Packages.props  # Centralized NuGet versions
├── tests/
│   ├── playwright/           # End-to-end tests against web + VitePress
│   └── vitepress/            # Docs site (Cloudflare Pages) + indy-charts integration host
├── docs/                     # Documentation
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
dotnet dev-certs https --trust # HTTPS certificate (task "Setup: HTTPS dev certificate")

# Development
pnpm start                         # Start React dev server (http://localhost:4200)
cd server/WebApi && dotnet run     # Start Web API (https://localhost:5001)
pnpm run edge:dev                  # Start the Worker with the API (http://localhost:8787, needs `dotnet workload install wasm-tools`)
pnpm run edge:build-api            # Build WebApi.Wasm into server/edge/dotnet
pnpm run edge:check-api            # Check the Worker answers every indicator as the Web API does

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
pnpm run test                 # Run all tests (frontend + backend)
pnpm run test:all             # Explicit all tests command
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

**Good example:**

```tsx
// ✅ Hooks-based state, strict types, explicit error handling
import { useState, useEffect } from "react";

interface ChartProps {
  symbol: string;
}

export function ChartComponent({ symbol }: ChartProps) {
  const [data, setData] = useState<OhlcData[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!symbol) return;
    let cancelled = false;
    setIsLoading(true);
    api
      .getQuotes(symbol)
      .then(response => {
        if (!cancelled) setData(response);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  return isLoading ? <p>Loading…</p> : <canvas id="chartOverlay" data-bars={data.length} />;
}
```

**Bad example:**

```tsx
// ❌ No types, vague names, no cleanup, no error handling
export function Chart({ s }) {
  const [data, setData] = useState();

  useEffect(() => {
    api.get("/data/" + s).then(r => setData(r));
  }, []);

  return <pre>{data}</pre>;
}
```

### Backend (C#/.NET)

**Good example:**

```csharp
// ✅ Record types for DTOs, async/await, explicit error handling
public record ChartDataRequest(string Symbol, DateTime StartDate, DateTime EndDate);

public class ChartService
{
    private readonly IQuoteService _quoteService;

    public async Task<IEnumerable<OhlcData>> GetChartDataAsync(
        ChartDataRequest request,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (string.IsNullOrWhiteSpace(request.Symbol))
            throw new ArgumentException("Symbol is required", nameof(request));

        var quotes = await _quoteService.GetQuotesAsync(
            request.Symbol,
            request.StartDate,
            request.EndDate,
            ct);

        return quotes.Select(q => new OhlcData(q.Timestamp, q.Open, q.High, q.Low, q.Close));
    }
}
```

**Bad example:**

```csharp
// ❌ No DTOs, poor naming, no cancellation support, no validation
public class Service
{
    public async Task<object> Get(string s, DateTime d1, DateTime d2)
    {
        var data = await _svc.GetData(s, d1, d2);
        return data.Select(x => new { x.Timestamp, x.Open, x.High, x.Low, x.Close });
    }
}
```

## Technology conventions

- **React v19**: hooks-based state, functional components, strict mode
- **Primer React**: every control in the React demo is a stock `@primer/react` component, with `@primer/octicons-react` icons and `@primer/primitives` tokens
- **Vite v8**: dev server and production bundler for the React frontend
- **pnpm packages**: pnpm workspace dependency management
- **NuGet**: centralized NuGet package management
- **Markdown**: sentence case, AGENTS.md as canonical source

## Project structure

### Frontend architecture

- **React v19 + Vite v8**: Functional components, hooks-based state, hot module replacement (HMR) dev server
- **Primer React**: `PrimerRoot` wraps the app in Primer's `ThemeProvider` and `BaseStyles`, following the site's dark/light switch.
  - Controls take Primer's colors as shipped. The site theme (`--bg`, `--text`, …) colors only the page, the title block, the site's own text, and the charts.
  - Only public Primer packages are used, so anyone can contribute.
- **TypeScript 7**: Strict mode enabled, comprehensive type safety
  - `tsc` comes from `@typescript/native`, an alias of `typescript@7`. The `typescript` name is the `@typescript/typescript6` alias, because typescript-eslint still imports the TypeScript 6 API; drop that alias once typescript-eslint supports TypeScript 7.
- **Chart.js v4+**: Financial chart types in `libs/chartjs-financial/`; bundled into `@facioquo/indy-charts` dist
- **React Router v8**: Client-side routing; import from `react-router`, and `RouterProvider` from `react-router/dom`
- **Offline snapshot**: `web/public/data/chart-api/` holds every catalog indicator at its default parameters, plus the demo's opening selections. `ApiClient` reads it when the API is unreachable, so a visitor with no cache still gets charts.
  - Regenerate it after the catalog, `DEFAULT_INDICATORS`, or the `@facioquo/indy-charts` version changes.
- **pnpm workspaces**: Unified dependency management across root and all workspace packages
- **Docs site deploys** (`tests/vitepress`): Cloudflare Pages builds every branch itself when a push changes `tests/vitepress/*` or `libs/*`, except specs and package docs. The filter is under _Build watch paths_ in the `stock-charts-vitepress` project settings, not in this repository. A comment-only edit in those paths still deploys.

Client-side project dependencies are strictly in this direction only: web → indy-charts → chartjs-financial

### Backend architecture

- **C# / .NET 11**: Latest language features, record types for DTOs
- **Web API**: REST endpoints for chart data. `server/WebApi.Core` answers every route; `server/WebApi` hosts it for local development, and `server/WebApi.Wasm` compiles it for the Worker
  - `IndicatorRoutes.cs` is the route table. A lambda's parameter names are the route's query parameters, so adding a route is one entry there
  - The library's `IndicatorJsonContext` serializes bars and results. A response type of this repository's own needs a `JsonSerializable` entry in `ApiJson.cs`, because the trimmed WebAssembly build has no reflection-based serialization
- **FacioQuo.Stock.Indicators**: NuGet library used in `server/WebApi.Core/Services/` to compute every indicator the API serves
- **Indicator catalog**: `Service.Metadata.cs` holds one `ChartListing` per indicator with presentation only: templates, colors, line styles, and thresholds. `LibraryCatalog` extends the library's `Catalog` listing with it. Everything else comes from the library, so the demo offers what the library accepts.
  - A `ChartListing` overrides a library value only where the demo differs from it. Examples are a variant of a listing charted several ways, or a fixed comparison symbol.
  - A result the library does not list needs its own display name.
  - A route or parameter named differently from the library needs an entry in its alias maps. A numeric library parameter an endpoint does not take goes in `NotServed`. A library listing the demo does not chart goes in `NotOffered`.
  - `LibraryCatalogTests` fails when a served parameter list differs from its endpoint's signature. It fails when a library listing is neither charted nor marked not offered. It fails when a chart value repeats the library's, or a threshold differs from the library's levels for its pane.
- **Cloudflare Worker** (`server/edge/`): serves the API. Answers CORS preflight, serves cached responses, and computes misses with the WebAssembly build. Also owns the `scheduled` cron that refreshes quote datasets from Alpaca into R2
- **R2**: stores one quote dataset per symbol, keyed by symbol and bar interval. The Worker reads them through its R2 binding
- **Directory.Packages.props**: Centralized NuGet version management
- **Directory.Build.props**: Centralized MSBuild settings — target framework, language version, and analyzer switches, so no `.csproj` restates them

#### Backend testing

`global.json` opts `dotnet test` into the Microsoft Testing Platform (MTP) runner.

- `WebApi.Tests` is a self-hosting xUnit.net v3 executable
- The project carries no VSTest packages and no `.runsettings` file
- Name the project with `--project`
- Place test application arguments (`--report-xunit-trx`) after a `--` separator
- Unrecognized tokens become test filters and silently match zero tests

#### Caching

Layered and built-in (no extra packages), so doc-site traffic doesn't redundantly recompute indicators:

1. **Worker response cache** (`server/edge/src/index.ts`) — the outermost tier, local to each Cloudflare location. A hit costs no compute time.
2. **Shared response cache** (`server/edge/src/shared-cache.ts`) — computed responses in R2 under `responses/`, shared by every location and served while the quote datasets are unchanged. Keys are scoped to the deployed Worker version.
3. **Server-side output cache** (`AddOutputCache`/`UseOutputCache`, `server/WebApi` only) — caches each computed indicator response keyed by path + query string, varied by `Origin`.
4. **In-memory quotes** — `server/WebApi` fetches each dataset at most once per window (`IMemoryCache` in `QuoteService`). The Worker keeps each dataset parsed, and reads it again only when R2 holds a changed one (`server/edge/src/compute.ts`).
5. **`Cache-Control: public, max-age=...`** — lets browsers and the CDN serve repeats.

Responses computed from the bundled failover quotes are `no-store`. No edge or browser tier keeps them after a storage outage. `server/WebApi` still holds that dataset for one window after storage recovers.

Lifetime for the server-side tiers and `max-age` is one knob in `server/WebApi`, `Caching:DurationMinutes`, in `CacheSettings`. `server/WebApi.Wasm/Program.cs` sets the same lifetime for the Worker, and `pnpm run edge:check-api` fails when they differ.

Worker cache entries are keyed by URL alone. All CORS headers are stripped before
storage. The correct `Access-Control-Allow-Origin` is written per request on the
way out. One entry therefore serves every allowed origin safely.

#### Quote dataset contract

`server/edge/src/quotes.ts` writes **PascalCase** JSON. The API deserializes with default,
case-sensitive `JsonSerializerOptions`, so camelCase would silently produce default-valued bars.
`server/quote-dataset.contract.json` is asserted from both sides — in `server/edge/src/quotes.spec.ts`
and `server/WebApi.Tests/Services/QuoteDatasetContractTests.cs`.

#### Published interface contract

`libs/indy-charts/backing-api.yml` specifies the HTTP interface `createApiClient` expects, for consumers hosting their own data source. It ships in the package, so it is a public contract rather than internal documentation.

These change the contract. Update `backing-api.yml` in the same pull request, and add a changeset:

- A field added to or removed from `IndicatorListing`
- A status code the client acts on
- A FacioQuo.Stock.Indicators version bump that moves `Bar`, which is defined upstream rather than here

Adding an indicator does not. Each catalog entry carries the `endpoint` and `parameters` it accepts, so the contract stays put.

Two guards run in CI. `backing-api.spec.ts` asserts the document against the exported types and the published `files`; `lint:openapi` checks it structurally.

Neither compares against a live server. Verify a wire-shape change against a real response.

#### Agent guide

`libs/indy-charts/llms.md` is the pattern book for the package, covering the charting API and hosting the backing API. The build copies it to `dist/llms.txt`, the name agents look for under an installed package. Author the markdown; the built file is generated.

It leads with the mistake a caller makes rather than the API surface, and states the footguns types cannot: the teardown contract, which status codes the client retries, where a chart renders.

`info.version` in the contract is a placeholder; the build overwrites it from `package.json`. Do not wire it to a test that compares the two, or every release pull request fails.

### Financial charts integration

Financial chart types (`candlestick`, `ohlc`, `volume`) are maintained in `libs/chartjs-financial/` and bundled into `@facioquo/indy-charts`:

- **Location**: `libs/chartjs-financial/`
- **Registration**: `setupIndyCharts()` is called once from `web/src/main.tsx` (or `setupIndyChartsForVue()` from the Vue/VitePress adapter). `registerFinancialCharts()` is a public export of `@facioquo/chartjs-chart-financial` but indy-charts callers do not invoke it directly — `setupIndyCharts` handles registration internally.
- **Data shape**: OHLC points as `{ x: timestamp, o, h, l, c }`
- **Theming**: `getFinancialPalette()` and `applyFinancialElementTheme()`
- **Factories**: `buildCandlestickDataset()`, `buildVolumeDataset()`, `buildFinancialChartOptions()`
- **Performance**: For 5k-10k candles, disable animations, use non-intersecting tooltip mode
- **Attribution**: Derived from [chartjs/chartjs-chart-financial](https://github.com/chartjs/chartjs-chart-financial)

## Boundaries

### ✅ Always do

- Run full code completion checklist before marking work complete
- Apply fixes: `pnpm run lint:fix`
- Lint with zero warnings: `pnpm run lint`
- Build the workspaces: `pnpm run build`
- Build the .NET solution: `dotnet build Charts.slnx`
- Typecheck with zero errors: `pnpm run typecheck`
- Run and pass all tests: `pnpm run test:all`
- Use TypeScript strict mode and React hooks for reactive state
- Implement async/await patterns for I/O operations
- Write unit tests for business logic
- Update documentation when changing project structure
- Use descriptive variable and method names
- Keep functions small and focused
- Handle errors explicitly with try/catch or Result types
- Validate inputs before processing
- Use centralized package management (pnpm workspaces, Directory.Packages.props)

### ⚠️ Ask first

- Adding new npm or NuGet dependencies
- Modifying workspace configuration (package.json, vite.config.ts, Charts.slnx)
- Changing CI/CD workflows (.github/workflows/)
- Modifying build configurations (tsconfig.json, .csproj files)
- Database schema changes or migrations
- Changing environment configurations
- Adding new API endpoints or Worker handlers
- Breaking `libs/indy-charts/backing-api.yml` — removing a field, narrowing a type, or changing a status code the client acts on, each of which breaks a consumer's own data source
- Changing Cloudflare deployment config (`server/edge/wrangler.jsonc`, `server/Dockerfile`)
- Modifying Chart.js extension implementations
- Changes to setup scripts that affect cross-platform compatibility

### 🚫 Never do

- Suppress TypeScript or ESLint errors without addressing root cause
- Use `@ts-ignore`, `any` types, or disable strict mode
- Skip or ignore failing tests
- Commit without running format and lint checks
- Suppress Roslynator or .NET analyzer warnings without justification
- Remove error handling to "simplify" code
- Commit secrets, API keys, or credentials
- Delete test coverage or reduce test scenarios
- Skip code completion checklist steps
- Mix frontend and backend code in same directory
- Use CommonJS `require()` in frontend (use ES6 imports)
- Hardcode environment-specific values (use environment configs)

## Development workflow

One-time setup:

1. **Setup**: VS Code task "Setup: Developer tools", which runs `pnpm install` first
2. **Certificate**: VS Code task "Setup: HTTPS dev certificate"
3. **Credentials** (optional): Alpaca API credentials drive the scheduled quote refresh
   - Production: `wrangler secret put ALPACA_KEY` / `ALPACA_SECRET` (see [server/edge/README.md](server/edge/README.md))
   - Charts render without credentials from the bundled backup dataset
   - No exceptions thrown when credentials are missing
   - The backup covers the default symbol only, so the three endpoints that compare against a second security — beta, correlation, and price relative strength — return 503 until a real quote host is configured

Typical lifecycle:

1. **Develop**: Start the services you need (WebApi or the edge Worker, plus the React dev server)
2. **Iterate**: Make changes, run tests, check linting
3. **Complete**: Execute full code completion checklist before commit
4. **Commit**: Ensure all quality gates pass (format, lint, build, test)

## VS Code integration

- **Tasks**: `Ctrl+Shift+P` → "Tasks: Run Task" for common operations
- **Formatting**: Auto-format on save (Prettier for code, JSON, and YAML; dotnet format for .NET)
- **Extensions**: ESLint, Prettier, C# Dev Kit, Containers (Docker tooling for `wrangler dev`)
- **Debugging**: F5 launches the Web API directly on <https://localhost:5001>; "Attach to .NET process" attaches to an already-running host.
- **Problem panel**: Navigate errors and warnings efficiently

## Context for AI assistance

When working on this codebase:

- **Purpose**: This is a demonstration/showcase project for FacioQuo.Stock.Indicators library
- **Workspace commands**: Run from root, use `pnpm --filter` for workspace-specific operations
- **Solution structure**: Use `Charts.slnx` for all .NET operations
- **Type safety**: Prioritize TypeScript strict mode, React hooks, C# nullable reference types
- **Financial accuracy**: Consider precision and performance for financial calculations
- **Responsive design**: Ensure charts render correctly across device sizes
- **Performance**: Optimize Chart.js rendering (disable animations for large datasets)
- **Quality**: Zero tolerance for suppressed errors, skipped tests, or incomplete implementations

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
