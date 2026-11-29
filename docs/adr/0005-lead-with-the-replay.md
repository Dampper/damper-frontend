# 0005. Lead with the replay, map every reserve, draw the clamp

Status: accepted, 2026-11-29

## Context

The dashboard answered "which pools are exposed?" well for someone who already knew what Damper is and why the YieldBlox exploit matters. A first-time visitor landed on a table of pools and tiers with no account of the problem, no picture of what the oracle does about it, and no way to see a clamp working. The status page showed the right numbers, but as three disconnected tiles and a rate table, so "the clamp is holding the price back 96×" had to be worked out by hand.

## Decision

- **The home page opens with the incident and the replay.** A hero states the problem in one sentence and shows a chart of the YieldBlox pump held for a day: the price a pool reads from the pumped feed against Damper's quote with a keeper poking hourly. The series is computed in the browser by `src/replay.ts`, a port of the contract's `aggregate::clamp` in the same 7-decimal fixed point, along the path `replay.rs` tests. `test/replay.test.ts` pins it to the numbers the contract asserts ($1.0644 after 300 s, $2.332 at the window with no keeper, under $400k borrowable after 24 h), so the chart cannot drift from the contract without a failing test. It is labelled as the replay's model pool, not Blend.
- **A risk map on the pools page.** Every reserve side the scanner can price, from every pool, on one log–log plot of capital-to-move against what moving it would unlock, with the tier boundaries (0.1×, 1×, 10×) drawn as diagonals. The table shows pools; the map shows where the risk actually sits. The side (collateral or debt) is a shape, not a second colour, so the series colours keep the meaning they have on the pool page's dot plots.
- **A clamp gauge on the status page.** Per asset: the anchor, the band the effective policy allows at the time of the keeper's pass (`clampBand`, the contract's formula), the raw median and the quote, with the gap between them hatched and labelled. Evidence verdicts take the gate's `maxEvidenceAge` into account, so stale evidence reads as "stale: tight rate" rather than as a pass.
- Each new chart has a table view, which mounts only when opened.

## Consequences

- The first screen explains what the project is for, with numbers that are checked against the contract rather than written into copy.
- The replay chart uses the replay's 5%/hour policy, not the testnet demo's fitted 15%/hour (contracts ADR 0005). That is deliberate: it is the scenario the contract's tests assert. If the replay's policy changes, `src/replay.ts` and its test must change with it.
- The risk map is sparse today (only reserves priced from the Stellar DEX can be placed), and will fill in as the backend models more price sources.
