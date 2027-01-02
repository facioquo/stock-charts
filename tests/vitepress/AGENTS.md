# VitePress demo and integration test host for indy-charts

This VitePress website serves two purposes:

1. **Consumer documentation**: it shows `@facioquo/indy-charts` in the kind of site an adopter would build
2. **Integration test host**: Playwright tests run against it to check the package's public API

It is deployed at `https://indy-charts.stockindicators.dev` by the `indy-charts-docs` Cloudflare Worker (`wrangler.jsonc`), which serves static files only. `.github/workflows/deploy-docs-site.yml` deploys it when a merge to `main` changes a file its `paths` filter lists. Pull requests that do so get a preview, except from forks and Dependabot.

## Rules

- **Dependencies**: depends only on `@facioquo/indy-charts` (and indirectly on the REST API). Must not directly depend on `@facioquo/chartjs-chart-financial` or any aspects of the primary client website.
- **Heading style**: use sentence case for all headings.
- **No internal repo references**: documentation pages must not include VS Code task names, local port numbers, or other details specific to this repository's development environment.

## VitePress version

`vitepress` is pinned to `2.0.0-alpha.21` (a pre-release) on purpose, to evaluate the 2.x plugin and theme APIs. Downgrade to `1.x` only if the alpha blocks CI, and move to the stable `2.x` when it is published.
