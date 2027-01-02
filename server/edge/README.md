# Edge worker

Cloudflare Worker that serves the .NET indicator API and refreshes quote datasets.

It has two responsibilities:

- **`fetch`** — answers CORS preflight, serves cached indicator/quote responses, and computes misses with the .NET library, compiled to WebAssembly ([../WebApi.Wasm](../WebApi.Wasm)).
- **`scheduled`** — pulls daily bars from Alpaca into R2. It never runs the API.

## Layout

| File | Purpose |
| :--- | :--- |
| [src/index.ts](src/index.ts) | Request pipeline: CORS → route check → cache → shared cache → compute |
| [src/compute.ts](src/compute.ts) | One runtime per isolate, its quotes, and each answer |
| [src/runtime.ts](src/runtime.ts) | Starts .NET in a Worker |
| `dotnet/` | The built API, written by `pnpm run edge:build-api` and not committed |
| [src/shared-cache.ts](src/shared-cache.ts) | Shared R2 response cache and its validity rule |
| [src/routes.ts](src/routes.ts) | Routes the API serves, and the edge `robots.txt` |
| [src/container.ts](src/container.ts) | The container build of the API, used only for a [rollback](#rollback) |
| [src/cors.ts](src/cors.ts) | Origin allow list and cache-safe CORS rewriting |
| [src/quotes.ts](src/quotes.ts) | Alpaca → R2 dataset refresh |
| [wrangler.jsonc](wrangler.jsonc) | Bindings, container instance type, cron schedule, vars |

## The API inside the Worker

`pnpm run edge:build-api` ([../../scripts/build-edge-api.ts](../../scripts/build-edge-api.ts)) publishes `WebApi.Wasm` and edits the .NET loader, which assumes a browser or Node.js, so it starts in a Worker. The build fails when an edit no longer matches, which a new .NET SDK can cause.

An isolate starts the runtime on its first cache miss and keeps it. Each miss asks R2 for both quote datasets with the last etag it saw, so a changed dataset is used at once and an unchanged one is not read again. The API's bundled backup replaces a missing or malformed QQQ dataset. SPY has no backup, so without it the indicators that compare against it answer 503. When R2 cannot be read, the isolate answers from the quotes it already has. Answers from the backup or from unchecked quotes are `no-store`.

A runtime that fails is discarded, and the next miss starts a new one.

`pnpm run edge:check-api` ([../../scripts/check-edge-api.ts](../../scripts/check-edge-api.ts)) starts the Worker and the ASP.NET Core host on the same quotes, and fails unless every catalog indicator answers with the same JSON from both. CI runs it on every pull request.

Limits to watch, in the Worker's metrics: memory (128 MB for each isolate) and CPU time (30 seconds for each request).

## Caching and CORS

Cache entries are keyed by URL alone and stored with **all** CORS headers stripped; the correct
`Access-Control-Allow-Origin` is written per request on the way out. That is what lets a single
entry serve the demo site, the docs site, and preview deployments without one origin poisoning
another's cached copy (facioquo/stock-charts#517).

The Worker cache is local to each Cloudflare location. Behind it sits a shared tier in R2, under
the `responses/` prefix of the quotes bucket ([src/shared-cache.ts](src/shared-cache.ts)), so one
computed response serves every location. A shared entry is served while it is younger than its
`max-age`, as the Worker cache would, and after that for as long as the quote datasets stay
unchanged. It counts as unchanged once it was computed at least two `max-age` windows after the
newest dataset upload, because the container build's own quote and output caches can each hold older data
for one window. Overnight, after the close, and over weekends, a repeat request is therefore served
without computing it, while a new bar still reaches charts as quickly as before.

A shared hit is served with its `max-age` cut to the time the entry has left, and the location
keeps its own copy for that long. An entry that is still unchanged gets a full window each time.

Keys start with the deployed Worker version id (the `CF_VERSION_METADATA` binding), so a deploy
does not read entries from the previous version. After a [rollback](#rollback), the container image rolls out after the new Worker
goes live, so the previous API build can still compute the first entries under the new id. The
Worker therefore counts its own upload time as a change, like a dataset upload: entries computed
within two windows of a deploy are served only for their own `max-age`. A rollout that takes longer
than two windows could still leave older entries behind; delete `responses/<version id>/` if one
does. The API marks any response computed from
its bundled backup quotes `no-store`, so a storage outage is never replayed from the shared tier.

Responses carry `x-edge-cache: HIT|SHARED|MISS` so the behaviour is visible in browser devtools.

Shared entries are never deleted by the Worker. A bucket lifecycle rule removes them; it is a
one-time operator step in [First cutover](#first-cutover).

## Dataset freshness

`/quotes` responses carry `X-Quotes-As-Of`, the newest bar's UTC timestamp, set by the API and
exposed to cross-origin scripts. A dataset is stale once it misses two weekdays after its newest
bar; one is allowed so a market holiday is not an alarm.

Two checks report it, and both log `Stale quote dataset`:

- **The scheduled refresh** reads each stored dataset back after writing and fails the
  invocation when one is stale, missing, or empty. That catches a run that succeeds but leaves a
  symbol behind.
- **The fetch path** logs when a computed response or a shared cache hit serves a stale
  `/quotes`. That catches a refresh that never runs at all, which the first check cannot see.
  Per-location cache hits are not checked, so each location logs at most once per window.

A run writes a dataset only when its content changed, so an R2 object's upload time is when its
data last changed, not when the cron last ran. Look for `Unchanged dataset` or `Updated dataset`
in the scheduled invocation's logs to confirm runs.

## Unknown paths and crawlers

The Worker refuses any path the API does not serve with a `404` before the cache, the rate limiter,
or the API, so scanners probing paths like `/wp-login.php` cost no compute time. The API's
fixed routes match without regard to case; indicator routes must be the catalog's uppercase ids.
`src/routes.spec.ts` checks that every route in the API's
[route table](../WebApi.Core/Services/IndicatorRoutes.cs) passes.

`/robots.txt` is answered at the edge and disallows everything. The API serves chart data, not
pages, so crawlers have nothing to index there.

`/` is answered at the edge too, with the API's health message, so uptime monitors that poll it
never run the API. It reports that the Worker is up.

## Rate limiting

Cache **misses** are rate limited per client IP (120/minute via the Workers `ratelimits`
binding); over-limit requests get a `429` with `Retry-After`.
Cache hits are never throttled — they cost nothing, while unique query strings could otherwise
bypass the cache at will. Counting is per-Cloudflare-location
and eventually consistent: an abuse damper, not an accounting system. The Workers binding is used
instead of a zone WAF rule because the zone's Free plan cannot scope rules to this hostname.

## Dataset contract

`src/quotes.ts` writes **PascalCase** keys. The API deserializes with default, case-sensitive
`JsonSerializerOptions`, so camelCase would silently produce default-valued bars.
[../quote-dataset.contract.json](../quote-dataset.contract.json) is asserted from both sides —
here in [src/quotes.spec.ts](src/quotes.spec.ts) and in
[../WebApi.Tests/Services/QuoteDatasetContractTests.cs](../WebApi.Tests/Services/QuoteDatasetContractTests.cs).

## Local development

Unit tests need nothing but Node:

```bash
pnpm --filter @stock-charts/edge run test
```

Running the Worker with the API needs the .NET SDK and its WebAssembly tools:

```bash
dotnet workload install wasm-tools   # once
pnpm run edge:dev                    # http://localhost:8787
```

With no datasets in local R2, the API answers from its bundled backup.

Smoke checks against `edge:dev`:

```bash
curl -s localhost:8787/                                    # "API is functioning nominally."
curl -s "localhost:8787/RSI?lookbackPeriods=14" | head -c 200
curl -si -H "Origin: https://stock-charts-vitepress.pages.dev" localhost:8787/quotes \
  | grep -i -e access-control -e x-edge-cache
curl -si -X OPTIONS -H "Origin: https://stock-charts-vitepress.pages.dev" \
  -H "Access-Control-Request-Method: GET" localhost:8787/quotes   # 204
```

To exercise the cron locally, run `wrangler dev --test-scheduled` and request `/__scheduled`.

The API also runs without the Worker (`cd ../WebApi && dotnet run`).

## Deployment

CI deploys from `main` when the workflow is run by hand ([../../.github/workflows/deploy-website.yml](../../.github/workflows/deploy-website.yml)).
Manual deploy:

```bash
pnpm run edge:deploy
```

### Rollback

To compute cache misses in the container instead, set `API_HOST` to `container` in [wrangler.jsonc](wrangler.jsonc) and deploy. Every deploy keeps the container's image current, and it costs nothing while no request reaches it. The image runs the same API; [src/container.ts](src/container.ts) gives it the R2 datasets through an internal hostname, so it holds no storage credentials.

### One-time account setup

```bash
wrangler r2 bucket create stock-charts-quotes
pnpm --filter @stock-charts/edge exec wrangler secret put ALPACA_KEY
pnpm --filter @stock-charts/edge exec wrangler secret put ALPACA_SECRET
```

The `CLOUDFLARE_API_TOKEN` repository secret needs these permissions (verified empirically on
the first production deploy — each one gated a different step):

- **Account** — Workers Scripts: Edit (script upload), Containers: Edit (container registration),
  Cloudflare Pages: Edit (site deploy)
- **Zone** (`stockindicators.dev`) — Workers Routes: Edit (the `charts-api` custom-domain route);
  DNS: Edit is only needed if the custom-domain DNS record must be (re)provisioned

R2 permissions are **not** required: the deploy only attaches the bucket binding as script
metadata, and runtime access goes through the Worker's binding, never this token.
`CLOUDFLARE_ACCOUNT_ID` is unchanged.

Computing in the Worker needs the **Workers Paid** plan: starting the runtime takes more CPU time than the Free plan allows.

### Configuration to review

| Setting | Where | Notes |
| :--- | :--- | :--- |
| `PUBLIC_BASE_URL` | [wrangler.jsonc](wrangler.jsonc) | The Worker's custom domain (`charts-api.stockindicators.dev`), so `/indicators` emits reachable absolute endpoint URLs. Must match the `routes` entry |
| `ALLOWED_ORIGINS` | [wrangler.jsonc](wrangler.jsonc) | Production CORS allow list. Supports `*.` subdomain wildcards for preview deployments |
| Production API URL | `web/src/config/env.ts`, `tests/vitepress/.vitepress/theme/index.ts`, `tests/playwright/vitepress.spec.ts` | Must match the deployed Worker hostname. The offline snapshot generator (`pnpm run generate:offline-snapshot`) reads `INDICATORS_API_BASE` on a manual run |
| `Caching:DurationMinutes` | `../WebApi/appsettings.json` | Drives the ASP.NET Core host's `max-age`, which is what the Worker cache honours. `../WebApi.Wasm/Program.cs` sets the Worker's |

### First cutover

1. Create the R2 bucket and set the Alpaca secrets (above).
2. Deploy the Worker. The `charts-api.stockindicators.dev` custom domain in
   `routes` is provisioned automatically — the zone lives in the same account, so the DNS
   record and certificate are created by the deploy (`workers_dev` is off; the custom domain
   is the only public host).
3. Add the lifecycle rule that expires shared response cache entries, once per bucket:

   ```bash
   pnpm --filter @stock-charts/edge exec wrangler r2 bucket lifecycle add stock-charts-quotes \
     expire-responses responses/ --expire-days 7
   ```

4. Seed R2 by triggering the cron once (`wrangler dev --test-scheduled`, or wait for the schedule).
   Until it runs, `/quotes` correctly serves the bundled 2018 backup dataset.
5. Verify against `https://charts-api.stockindicators.dev` before pointing the site at it:
   - a repeat request returns `x-edge-cache: HIT`;
   - load the Pages site and the VitePress demo back to back in one browser and confirm neither
     poisons the other's cached `/quotes` (the failure mode in facioquo/stock-charts#517);
   - `wrangler tail` shows the cron firing and `SPY-DAILY.json` / `QQQ-DAILY.json` landing in R2.
6. Deploy the site, then leave the old origin running for about a week — already-loaded browser
   bundles still point at it — before decommissioning.
