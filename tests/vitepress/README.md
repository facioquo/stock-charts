# indy-charts docs site

VitePress site that documents `@facioquo/indy-charts` and hosts its integration tests. [AGENTS.md](AGENTS.md) covers its rules and deployment.

Run these from the repository root, after `pnpm install`:

```bash
pnpm --filter @stock-charts/vitepress-example run dev       # dev server, after building the library
pnpm --filter @stock-charts/vitepress-example run build     # static build in .vitepress/dist
pnpm --filter @stock-charts/vitepress-example run preview   # serve that build
```

`.vitepress/theme/index.ts` registers the chart component, the API address, and the indicators that pages name.

## Chart not rendering

- The API at the theme's `baseUrl` is running, and its CORS allow list includes this site's origin.
- The page's indicator is registered in the theme's `indicators`.
- The VitePress cache is stale: delete `.vitepress/cache`.
