# Changelog

All notable changes to this repository are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Nothing has been released yet.

## [Unreleased]

### Added

- Pool risk dashboard: pools overview with filters and a "what stands out" list, a pool page with reserves, price sources and two cost-versus-exposure dot plots, and a method page.
- Light and dark themes, following the system with a manual override.
- Reads the scanner's published report and falls back to a bundled snapshot, with validation of the report format.
- CI, and deployment to GitHub Pages, later moved to Vercel (see decision record 0003).
- Operator page: configure a guarded oracle with checks that mirror the contract, a preview against the YieldBlox replay, generated `stellar` CLI commands, and deploy-and-configure from Freighter on testnet (see decision record 0006).
- Redesign: a home page that opens with the YieldBlox replay (computed with the contract's own clamp and pinned to its tests), a risk map of every priced reserve on the pools page, a clamp gauge and evidence verdicts on the status page, a sticky header and a full footer (see decision record 0005).
- Oracle status page: reads the keeper's own published report for each asset's raw price, quote, anchor, policy versus the rate in force, gate evidence and alerts (see decision record 0004).
- Explanations for the keeper's alerts on changes queued behind the oracle's delay (`sources-queued`, `policy-queued`, `gate-queued`, `reseed-queued`): what each would change, and what to do if nobody on the team queued it.
