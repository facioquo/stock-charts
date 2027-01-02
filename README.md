# Stock Indicators for .NET demo

A demo showcasing the [FacioQuo.Stock.Indicators](https://www.nuget.org/packages/FacioQuo.Stock.Indicators) NuGet package with a React frontend, Chart.js charting, and a .NET Web API backend for financial indicators. See the [library documentation](https://dotnet.stockindicators.dev) for more examples, guides, and available indicators.

**Live demo:** [charts.StockIndicators.dev](https://charts.stockindicators.dev/)

![Stock chart visualization](https://raw.githubusercontent.com/facioquo/stock-indicators-dotnet/v2/docs/examples.webp)

## Author's note

This repository demonstrates the [Stock Indicators for .NET](https://dotnet.stockindicators.dev) library. **It is not meant to be a fully featured charting system** and may not be an architectural model that works for your use case. If you need a mature charting tool, please explore all of your [charting and visualization options](https://github.com/facioquo/stock-indicators-dotnet/discussions/430).

## Quick start

### Prerequisites

**All platforms:**

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) (v26 LTS or later)
- [pnpm](https://pnpm.io/) (v12 or later) - Installed via platform package managers:
  - **macOS**: Homebrew (`brew install pnpm`)
  - **Windows**: winget (`winget install pnpm.pnpm`)
  - **Linux**: Corepack (`corepack enable && corepack prepare pnpm --activate`)
- [.NET SDK](https://dotnet.microsoft.com/download/dotnet) (v11.0 or later)
- [Visual Studio Code](https://code.visualstudio.com/) (recommended) or [Visual Studio](http://visualstudio.com)
- .NET WebAssembly tools (`dotnet workload install wasm-tools`)

### Setup and run

```bash
git clone https://github.com/facioquo/stock-charts.git
cd stock-charts
pnpm install

pnpm run edge:dev  # Terminal 1: API in its Cloudflare Worker
pnpm start         # Terminal 2: React dev server (Vite)
```

In VS Code, the task "Run: Full development stack" starts both.

**Access:** Website at <http://localhost:4200>, API at <http://localhost:8787>

No storage emulator or cloud credentials are needed: the API serves a bundled backup dataset until quotes are stored in its local R2 bucket. That dataset covers the default symbol only, so the three endpoints that compare against a second security (beta, correlation, and price relative strength) return 503.

The API runs locally as it is deployed: compiled to WebAssembly, inside a Cloudflare Worker. See [server/edge/README.md](server/edge/README.md).

## Financial charts

The `candlestick`, `ohlc`, and `volume` chart types live in `libs/chartjs-financial`, and [`libs/indy-charts`](libs/indy-charts/README.md) builds the demo's charts on them.

The chart types are derived from [chartjs-chart-financial](https://github.com/chartjs/chartjs-chart-financial) and keep its license attribution in their source headers. The upstream license text is in [NOTICE](libs/chartjs-financial/NOTICE), and `notices.spec.ts` keeps the copies shipped with the package and both sites in step with it.

## Contributing

See the [contributing guidelines](docs/CONTRIBUTING.md). [AGENTS.md](AGENTS.md) holds the project's structure, commands, and conventions for AI coding agents.

## License

This project is licensed under the Apache 2.0 License - see [LICENSE](LICENSE) for details.
