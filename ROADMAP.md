# Roadmap

## Done

- Pools overview, pool page with two dot plots, method page, light and dark themes, report validation with a bundled fallback, deployment to GitHub Pages, later moved to Vercel (ADR 0003).
- Oracle status page: each asset's raw price against the price pools read, the anchor and its age, the policy rate against what is actually in force, and the keeper's alerts, read from the keeper's own published report (ADR 0004).
- Operator setup: configure a guarded oracle with a replay preview, then send it from Freighter on testnet or run the generated CLI commands (ADR 0006).
- Home page that opens with the YieldBlox replay, a risk map of every priced reserve, and a clamp gauge on the status page (ADR 0005).

## Next

- **More wallets** for the operator page, behind the same interface (`src/operator/wallet.ts`).
- **Per-asset history.** Cost and exposure over time, once the scanner publishes more than the latest report.
- **Compare a pool across scans** to show what changed.
- **Permalinkable chart state** and a share image per pool.
