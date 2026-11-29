/**
 * The YieldBlox replay from damper-contracts (`contracts/guarded-oracle/src/replay.rs`), re-run
 * with the contract's own clamp arithmetic (`aggregate::clamp`) in 7-decimal fixed point, so the
 * home page shows the same numbers the contract's tests assert. It is the replay's model pool,
 * not Blend itself.
 */

export const SCALAR = 10_000_000n;
/** $1.06, USTRY before the pump. */
export const USTRY_REAL = 10_600_000n;
/** $106.7372828, the price left resting on the SDEX book. */
export const USTRY_PUMPED = 1_067_372_828n;

export interface UpPolicy {
  upBpsPerHour: number;
  windowSecs: number;
}

/** The replay's collateral policy: 5%/hour up, the anchor may lag by at most 24 hours. */
export const REPLAY_POLICY: UpPolicy = { upBpsPerHour: 500, windowSecs: 24 * 3600 };

/** The contract refuses a poke within this long of the last anchor move. */
export const MIN_POKE_INTERVAL_SECS = 300;

const ATTACKER_USTRY = 125_000;
const COLLATERAL_FACTOR = 0.9;
const LIABILITY_FACTOR = 1.1;
/** 61.2M XLM at $0.16 plus 1M USDC: everything the replay's pool can lend. */
export const POOL_LIQUIDITY_USD = 61_200_000 * 0.16 + 1_000_000;

/** `aggregate::clamp` for a collateral asset: rises bounded by the policy, drops pass through. */
export function clampUp(price: bigint, anchor: bigint, elapsedSecs: number, policy: UpPolicy): bigint {
  if (anchor <= 0n) return 1n;
  const secs = BigInt(Math.min(Math.max(0, Math.floor(elapsedSecs)), policy.windowSecs));
  const hi = anchor + (anchor * BigInt(policy.upBpsPerHour) * secs) / 36_000_000n;
  const out = price < hi ? price : hi;
  return out > 1n ? out : 1n;
}

export function toUsd(fixed: bigint): number {
  return Number(fixed) / Number(SCALAR);
}

/** Most the attacker's 125,000 USTRY can borrow at `priceUsd`, capped by what the pool holds. */
export function borrowableUsd(priceUsd: number): number {
  return Math.min((ATTACKER_USTRY * priceUsd * COLLATERAL_FACTOR) / LIABILITY_FACTOR, POOL_LIQUIDITY_USD);
}

export interface ReplayPoint {
  /** Seconds since the pump reached every upstream feed. */
  t: number;
  /** What a pool reading the pumped feed directly sees. */
  pumpedUsd: number;
  /** What Damper's `lastprice` returns. */
  quoteUsd: number;
  anchorUsd: number;
}

/**
 * The pump held for `hours` while a keeper pokes every `pokeEverySecs` (the replay's
 * `sustained_pump_never_gets_close_to_draining_the_pool`), sampled every `stepSecs`.
 * Pass `pokeEverySecs: 0` for no keeper at all.
 */
export function replaySeries({
  hours = 24,
  stepSecs = 300,
  pokeEverySecs = 3600,
  policy = REPLAY_POLICY,
}: { hours?: number; stepSecs?: number; pokeEverySecs?: number; policy?: UpPolicy } = {}): ReplayPoint[] {
  let anchor = USTRY_REAL;
  let anchorAt = 0;
  const out: ReplayPoint[] = [];
  for (let t = 0; t <= hours * 3600; t += stepSecs) {
    if (pokeEverySecs > 0 && t > 0 && t % pokeEverySecs === 0 && t - anchorAt >= MIN_POKE_INTERVAL_SECS) {
      anchor = clampUp(USTRY_PUMPED, anchor, t - anchorAt, policy);
      anchorAt = t;
    }
    const quote = clampUp(USTRY_PUMPED, anchor, t - anchorAt, policy);
    out.push({ t, pumpedUsd: toUsd(USTRY_PUMPED), quoteUsd: toUsd(quote), anchorUsd: toUsd(anchor) });
  }
  return out;
}
