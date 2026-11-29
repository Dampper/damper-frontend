import { useMemo } from 'react';
import { usd } from '../format';
import { borrowableUsd, POOL_LIQUIDITY_USD, replaySeries } from '../replay';
import { href } from '../router';
import { ReplayChart } from './ReplayChart';

export function Hero({ onExplore }: { onExplore: () => void }) {
  const { fiveMin, bestDay } = useMemo(() => {
    const s = replaySeries();
    return { fiveMin: s[1]!.quoteUsd, bestDay: Math.max(...s.map((p) => borrowableUsd(p.quoteUsd))) };
  }, []);

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="eyebrow">Manipulation-resistant price oracle · Blend on Stellar</p>
        <h1 id="hero-title">A bad price shouldn&rsquo;t drain a lending pool.</h1>
        <p className="hero-lede">
          In February 2026 one trade moved USTRY from $1.06 to $106.74, and the YieldBlox pool on Blend lent about $10.2M
          against it. Damper is a SEP-40 oracle that takes the median of fresh feeds and limits how fast a price may climb
          away from a slow-moving anchor, so a pump buys an attacker a long wait instead of a drained pool.
        </p>
        <div className="cta">
          <button type="button" className="button primary" onClick={onExplore}>
            See which pools are exposed
          </button>
          <a className="button" href={href.status()}>
            Watch the live oracle
          </a>
        </div>
        <dl className="hero-stats">
          <div>
            <dt>Lost in the incident</dt>
            <dd className="num">$10.2M</dd>
          </div>
          <div>
            <dt>Damper&rsquo;s quote 5 min in</dt>
            <dd className="num">${fiveMin.toFixed(4)}</dd>
          </div>
          <div>
            <dt>Borrowable after holding the pump a day</dt>
            <dd className="num">{usd(bestDay)}</dd>
          </div>
        </dl>
      </div>

      <figure className="card hero-figure">
        <figcaption>
          <h2>The YieldBlox pump, replayed through Damper</h2>
          <p className="muted">
            All three feeds pumped at once and held for a day. Without Damper the pool lends out all{' '}
            {usd(POOL_LIQUIDITY_USD)}.
          </p>
        </figcaption>
        <ReplayChart />
        <p className="fine">
          Computed with the contract&rsquo;s own clamp (5%/hour up, 24 h window) along the path its{' '}
          <a href="https://github.com/Dampper/damper-contracts/blob/main/contracts/guarded-oracle/src/replay.rs">
            replay test
          </a>{' '}
          asserts. A model pool sized like the incident, not Blend itself.
        </p>
      </figure>
    </section>
  );
}
