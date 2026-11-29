import { describe, expect, it } from 'vitest';
import {
  borrowableUsd,
  clampUp,
  POOL_LIQUIDITY_USD,
  REPLAY_POLICY,
  replaySeries,
  toUsd,
  USTRY_PUMPED,
  USTRY_REAL,
} from '../src/replay';

// Every expected value below is one damper-contracts' replay.rs asserts.
describe('clampUp matches the contract', () => {
  it('lets the quote rise 41.67 bps in the first 300 s of the pump', () => {
    expect(clampUp(USTRY_PUMPED, USTRY_REAL, 300, REPLAY_POLICY)).toBe(USTRY_REAL + 44_166n);
  });

  it('stops widening at the 24 h window with no keeper: $1.06 -> $2.332', () => {
    expect(clampUp(USTRY_PUMPED, USTRY_REAL, 30 * 24 * 3600, REPLAY_POLICY)).toBe((USTRY_REAL * 220n) / 100n);
  });

  it('lets drops straight through and never returns less than one unit', () => {
    expect(clampUp(5_000_000n, USTRY_REAL, 0, REPLAY_POLICY)).toBe(5_000_000n);
    expect(clampUp(0n, USTRY_REAL, 0, REPLAY_POLICY)).toBe(1n);
    expect(clampUp(USTRY_PUMPED, 0n, 300, REPLAY_POLICY)).toBe(1n);
  });
});

describe('replaySeries', () => {
  const series = replaySeries();

  it('samples every 5 minutes for 24 hours', () => {
    expect(series).toHaveLength(24 * 12 + 1);
    expect(series[0]).toMatchObject({ t: 0, quoteUsd: 1.06, anchorUsd: 1.06 });
    expect(series.every((p) => p.pumpedUsd === toUsd(USTRY_PUMPED))).toBe(true);
  });

  it('quotes $1.0644 five minutes in', () => {
    expect(series[1]!.quoteUsd).toBeCloseTo(1.0644166, 7);
  });

  it('compounds 5% an hour while the keeper pokes hourly, and never lets the pool be drained', () => {
    const end = series.at(-1)!;
    expect(end.quoteUsd).toBeCloseTo(1.06 * 1.05 ** 24, 3);
    const best = Math.max(...series.map((p) => borrowableUsd(p.quoteUsd)));
    expect(best).toBeLessThan(400_000); // the replay's own bound
    expect(best).toBeGreaterThan(340_000);
  });

  it('without a keeper the quote stops at the window instead', () => {
    const idle = replaySeries({ pokeEverySecs: 0 });
    expect(idle.at(-1)!.quoteUsd).toBeCloseTo(2.332, 6);
    expect(idle.every((p) => p.anchorUsd === 1.06)).toBe(true);
  });

  it('the pumped price alone lends out everything the pool holds', () => {
    expect(borrowableUsd(toUsd(USTRY_PUMPED))).toBe(POOL_LIQUIDITY_USD);
  });
});
