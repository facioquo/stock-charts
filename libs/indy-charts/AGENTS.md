# Indicator charts (indy-charts)

A reusable Chart.js library that draws indicators in documentation sites and the demo website.

- It depends on one workspace package, [`@facioquo/chartjs-chart-financial`](../chartjs-financial/), and bundles it, so consumers install a single package.
- It reaches the [REST API](../../server/) through configuration only.
- The [VitePress docs site](../../tests/vitepress) is its integration test.
- It is published to GitHub Packages for this organization, never to a public registry.
- A change consumers can observe needs a changeset, which sets the version. See [.changeset/README.md](../../.changeset/README.md).
