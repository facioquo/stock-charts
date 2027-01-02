# @stock-charts/web

React, Vite, and React Router frontend for the Stock Charts demo. [AGENTS.md](../AGENTS.md#frontend-architecture) covers its architecture.

- **Entry and routes**: `src/main.tsx`, `src/router.tsx`
- **Pages**: `src/pages/`, inside the shell in `src/components/App.tsx`
- **API client**, with the offline snapshot fallback: `src/api/apiClient.ts`
- **Chart orchestration**: `src/charting/chartController.ts`
- **Saved preferences**: `src/services/userPrefs.ts`

## Commands

```bash
pnpm --filter @stock-charts/web dev       # Vite dev server (http://localhost:4200)
pnpm --filter @stock-charts/web build     # Typechecks, then builds into dist/app
pnpm --filter @stock-charts/web test      # Vitest
```

`VITE_API_URL` overrides the API address. The default is `http://localhost:8787` in development and the Cloudflare Worker in production.
