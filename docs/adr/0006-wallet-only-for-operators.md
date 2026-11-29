# 0006. A wallet only on the operator page, testnet only

Status: accepted, 2026-11-29

## Context

The dashboard was read-only by design: everything it shows is public, and a security tool that asks visitors to approve transactions is a phishing template. Configuring a guarded oracle is different. `set_sources`, `set_policy`, `set_gate`, `seed_anchor` and `set_keeper` must be signed by the oracle's admin, and doing that by hand meant copying JSON arguments into CLI calls. Issue #9 asked for a page that generates those commands; sending them from a wallet is the natural next step for an operator.

## Decision

- **One page connects a wallet: `#/operator`.** The pool and status pages stay read-only and never load wallet or SDK code. The operator page is a lazy route, so `@stellar/stellar-sdk` and `@stellar/freighter-api` (about 115 kB gzipped) are fetched only when someone opens it.
- **Testnet only.** `assertTestnet` refuses before building a transaction unless both the page and the wallet are on testnet. The contract is unaudited; there is no mainnet switch to flip.
- **The CLI path stays.** Every configuration produces the exact `stellar` commands, so the page works without a wallet and an operator can review or script the same calls.
- **One wallet interface, Freighter first.** `src/operator/wallet.ts` defines what the flow needs (an address, a network, a way to sign). Freighter is the only adapter today; others plug in behind the same interface.
- **The form mirrors the contract.** `validate` repeats each check the contract makes (quorum, seven-source limit, decimals, the seven-day window, gate bounds), so a bad configuration is caught before a fee is spent. Encoding and the generated commands were run end to end against testnet: a fresh oracle deployed from the installed wasm, configured by every planned call, quoted a price.
- **The preview uses the replay.** Each bounded asset's policy runs through the same YieldBlox model as the home page (decision record 0005), with and without the gate's tight rate.

## Consequences

- The "never asks for a wallet" promise now holds for every page but one, and that page says what it does before it asks.
- Contract errors come back as `Error(Contract, #n)`; `explain` maps them to the contract's `OracleError` names. If the contract adds an error, the map needs the new code.
- The deploy uses the wasm hash behind the testnet demo (`TESTNET_WASM_HASH`). A new contract build needs installing on testnet and the constant updating.
