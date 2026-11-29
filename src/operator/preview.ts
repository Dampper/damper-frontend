import { borrowableUsd, POOL_LIQUIDITY_USD, replaySeries, type UpPolicy } from '../replay';
import { bounds, gateOf, policyOf, UNBOUNDED, type AssetInput } from './config';

export interface ReplayPreview {
  /** False when the policy leaves upward moves unbounded: the pump reaches the pool in full. */
  bounded: boolean;
  policy: UpPolicy | undefined;
  /** Quote after holding the pump 24 h with the keeper poking hourly. */
  quoteAfterDay: number;
  /** Most the attacker could borrow at any point in that day. */
  worstBorrowable: number;
  /** The same with the gate's tight rate in force (no fresh evidence), when there is a gate. */
  tightWorstBorrowable: number | undefined;
  stopsDrain: boolean;
}

function worst(policy: UpPolicy): { quote: number; borrowable: number } {
  const s = replaySeries({ policy });
  return { quote: s.at(-1)!.quoteUsd, borrowable: Math.max(...s.map((p) => borrowableUsd(p.quoteUsd))) };
}

/** What this asset's policy would have done to the YieldBlox pump (`src/replay.ts`). */
export function previewAsset(a: AssetInput): ReplayPreview {
  const pol = policyOf(a);
  if (!bounds(a.role).up || pol.up_bps_per_hour >= UNBOUNDED || !(pol.up_bps_per_hour > 0) || !(pol.window_secs > 0)) {
    return { bounded: false, policy: undefined, quoteAfterDay: 106.7372828, worstBorrowable: POOL_LIQUIDITY_USD, tightWorstBorrowable: undefined, stopsDrain: false };
  }
  const policy: UpPolicy = { upBpsPerHour: pol.up_bps_per_hour, windowSecs: pol.window_secs };
  const w = worst(policy);
  const g = gateOf(a);
  const tight = g && g.tight_up_bps_per_hour > 0 && g.tight_up_bps_per_hour < pol.up_bps_per_hour ? worst({ ...policy, upBpsPerHour: g.tight_up_bps_per_hour }) : undefined;
  return {
    bounded: true,
    policy,
    quoteAfterDay: w.quote,
    worstBorrowable: w.borrowable,
    tightWorstBorrowable: tight?.borrowable,
    stopsDrain: w.borrowable < POOL_LIQUIDITY_USD,
  };
}
