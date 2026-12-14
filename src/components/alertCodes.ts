/**
 * What each alert code the keeper can raise for an asset means and what an operator usually
 * does about it (#23). Every code the keeper emits into `AssetStatus.alerts` (damper-backend's
 * `src/keeper/decide.ts` and, for changes queued behind the oracle's delay, `control.ts`) is
 * covered; an unrecognized code (the frontend
 * running ahead of a backend that added one) falls back to a generic entry instead of
 * breaking.
 */
export interface AlertCodeInfo {
  explanation: string;
  response: string;
}

export const ALERT_CODES: Record<string, AlertCodeInfo> = {
  'no-policy': {
    explanation: 'This asset has no clamp policy set, so the oracle returns the raw upstream median with no protection at all.',
    response: 'Expected until an operator sets a policy for this asset. Set one before relying on its price.',
  },
  unseeded: {
    explanation: 'A policy is set, but the anchor was never seeded, so the oracle returns no price for this asset yet.',
    response: 'An operator needs to seed the anchor (an admin action) before this price is usable.',
  },
  'no-quote': {
    explanation: 'Too few upstream feeds are fresh, or all of them are stale, so the oracle cannot produce a price right now.',
    response: "Check the upstream feeds' health. This asset has no usable price until enough of them report again.",
  },
  'anchor-stale': {
    explanation: 'The anchor has not moved for longer than its clamp window, so the quote may be lagging what the market is doing.',
    response: 'Usually clears on the next keeper pass. If it persists, check that the keeper is still running.',
  },
  'clamp-binding': {
    explanation: 'Upstream feeds disagree with what pools currently read. Either a real move is being rate-limited by the clamp, or someone is pushing the price.',
    response: 'Compare the raw median against the quote. If the raw price keeps diverging further, expect a suspicious-move alert next.',
  },
  'suspicious-move': {
    explanation: "The raw price sits far enough from the anchor that the keeper is holding pokes rather than moving towards it immediately, in case it's manipulation rather than a real move.",
    response: "Check what moved the upstream market during the hold. A genuine, sustained move still goes through once the hold period ends (watch for hold-expired).",
  },
  'hold-expired': {
    explanation: 'A price move this far from the anchor has now lasted through the entire hold period, so the keeper resumes poking even though it still looks like manipulation.',
    response: 'Look at the upstream markets directly: a real crash and a very patient attacker look identical to the oracle at this point, so this needs a human judgment call.',
  },
  'evidence-stale': {
    explanation: "No fresh market-cost evidence has been published for this asset, so the cost gate has switched it to its slower tight rate.",
    response: "Usually clears once the keeper publishes fresh evidence on its next pass. If it persists, check that evidence publishing is running.",
  },
  'gate-tight': {
    explanation: 'Fresh evidence shows the market is currently cheap enough to manipulate for this direction (below the cost gate’s minimum ratio), so it is held to the tight rate.',
    response: 'Expected in a thin or temporarily illiquid market. Clears once the market provides enough depth for fresh evidence to clear the gate again.',
  },
  'sources-queued': {
    explanation: 'The oracle admin has queued new upstream feeds for this asset. They replace the current ones once the delay has passed, and whoever controls a majority of the feeds sets the median.',
    response: 'Check who runs every new feed before it applies. If nobody on your team queued it, the admin key may be compromised: cancel it with cancel_change before it is due, and move the admin role to a new key with propose_admin and accept_admin.',
  },
  'policy-queued': {
    explanation: 'The oracle admin has queued a looser clamp policy for this asset: a faster rate, a longer window, or a bound on a direction that is free today. Pools keep reading the current policy until the delay has passed.',
    response: 'Compare the queued rates with the market’s real volatility before it applies. If nobody on your team queued it, the admin key may be compromised: cancel it with cancel_change before it is due, and move the admin role to a new key with propose_admin and accept_admin.',
  },
  'gate-queued': {
    explanation: 'The oracle admin has queued a looser cost gate for this asset, so it would fall back to its tight rate less often. Nothing changes until the delay has passed.',
    response: 'Check the queued ratio and tight rates against the asset’s market depth before it applies. If nobody on your team queued it, the admin key may be compromised: cancel it with cancel_change before it is due, and move the admin role to a new key with propose_admin and accept_admin.',
  },
  'reseed-queued': {
    explanation: 'The oracle admin has queued a re-seed of this asset’s anchor to a fixed, announced price. When applied, it bypasses the clamp, so the quote can jump to that price at once.',
    response: 'Compare the announced price with the market before it applies. If nobody on your team queued it, the admin key may be compromised: cancel it with cancel_change before it is due, and move the admin role to a new key with propose_admin and accept_admin.',
  },
};

const UNKNOWN_ALERT_CODE: AlertCodeInfo = {
  explanation: 'This alert code is not yet documented here.',
  response: 'Check damper-backend’s src/keeper/decide.ts and src/keeper/control.ts for what raised it.',
};

export function alertCodeInfo(code: string): AlertCodeInfo {
  return ALERT_CODES[code] ?? UNKNOWN_ALERT_CODE;
}
