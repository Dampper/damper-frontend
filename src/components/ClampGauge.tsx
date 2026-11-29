import { useRef } from 'react';
import { multiple, price } from '../format';
import { UNBOUNDED } from '../oracleDerive';
import type { Rate } from '../types';
import { useWidth } from './useWidth';

export interface Band {
  lo: number | undefined;
  hi: number | undefined;
}

/** The prices the clamp allows `elapsedSecs` after the anchor moved, as the contract computes them. */
export function clampBand(anchor: number, rate: Rate, elapsedSecs: number): Band {
  const secs = Math.min(Math.max(0, elapsedSecs), rate.windowSecs);
  const move = (bps: number) => (anchor * bps * secs) / 36_000_000;
  return {
    hi: rate.upBpsPerHour >= UNBOUNDED ? undefined : anchor + move(rate.upBpsPerHour),
    lo: rate.downBpsPerHour >= UNBOUNDED ? undefined : Math.max(0, anchor - Math.min(anchor, move(rate.downBpsPerHour))),
  };
}

const H = 96;
const PAD = 18;
const TRACK_Y = 46;

export function ClampGauge({
  anchor,
  raw,
  quote,
  band,
}: {
  anchor: number;
  raw: number | undefined;
  quote: number | undefined;
  band: Band;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref);
  const values = [anchor, raw, quote, band.lo, band.hi].filter((v): v is number => v !== undefined && v > 0);
  const vMin = Math.min(...values) / 1.35;
  const vMax = Math.max(...values) * 1.35;
  const x = (v: number) => PAD + ((Math.log10(v) - Math.log10(vMin)) / (Math.log10(vMax) - Math.log10(vMin))) * (width - 2 * PAD);
  const bandLo = band.lo !== undefined && band.lo > 0 ? x(band.lo) : PAD;
  const bandHi = band.hi !== undefined ? x(band.hi) : width - PAD;
  const held = raw !== undefined && quote !== undefined && quote > 0 ? raw / quote : undefined;
  const clamped = held !== undefined && (held > 1.02 || held < 0.98);

  const summary =
    quote === undefined
      ? `No quote: the oracle returns nothing, so pool actions on this asset revert. Anchor ${price(anchor)}.`
      : `Anchor ${price(anchor)}; the clamp allows ${band.lo !== undefined ? price(band.lo) : 'any drop'} to ${band.hi !== undefined ? price(band.hi) : 'any rise'}; upstreams say ${price(raw)}; pools read ${price(quote)}.`;

  return (
    <div className="gauge" ref={ref}>
      {width > 0 && (
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="img" aria-label={summary}>
          <defs>
            <pattern id="held-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--series-2)" strokeWidth="1.5" strokeOpacity="0.55" />
            </pattern>
          </defs>
          <line x1={PAD} x2={width - PAD} y1={TRACK_Y} y2={TRACK_Y} stroke="var(--axis)" strokeWidth={2} strokeLinecap="round" />
          <rect x={bandLo} y={TRACK_Y - 9} width={Math.max(2, bandHi - bandLo)} height={18} rx={4} fill="var(--accent-soft)" stroke="var(--accent)" strokeOpacity={0.5} />
          {band.hi !== undefined && (
            <text x={bandHi} y={TRACK_Y + 28} textAnchor="middle" fontSize={11.5} fill="var(--text-muted)" className="num">
              ceiling {price(band.hi)}
            </text>
          )}

          {clamped && quote !== undefined && raw !== undefined && (
            <rect
              x={Math.min(x(quote), x(raw))}
              y={TRACK_Y - 5}
              width={Math.abs(x(raw) - x(quote))}
              height={10}
              fill="url(#held-hatch)"
            />
          )}

          <line x1={x(anchor)} x2={x(anchor)} y1={TRACK_Y - 16} y2={TRACK_Y + 16} stroke="var(--text-primary)" strokeWidth={2} strokeLinecap="round" />
          <text x={x(anchor)} y={TRACK_Y - 22} textAnchor="middle" fontSize={11.5} fill="var(--text-secondary)">
            anchor {price(anchor)}
          </text>

          {raw !== undefined && (
            <g>
              <circle cx={x(raw)} cy={TRACK_Y} r={7} fill="var(--surface-1)" stroke="var(--series-2)" strokeWidth={2.5} />
              <text x={x(raw)} y={TRACK_Y - 16} textAnchor={x(raw) > width - 80 ? 'end' : 'middle'} fontSize={11.5} fill="var(--text-secondary)">
                upstreams {price(raw)}
              </text>
            </g>
          )}
          {quote !== undefined && (
            <circle cx={x(quote)} cy={TRACK_Y} r={7} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
          )}
        </svg>
      )}
      <div className="gauge-legend">
        <span>
          <i className="dot" style={{ background: 'var(--series-1)' }} /> Quote pools read
        </span>
        <span>
          <i className="dot ring" style={{ borderColor: 'var(--series-2)' }} /> Raw median of the upstream feeds
        </span>
        <span>
          <i className="band" /> Band the clamp allows right now
        </span>
        {clamped && held !== undefined && (
          <strong className="gauge-held">Clamp holding the price back {multiple(held)}</strong>
        )}
      </div>
    </div>
  );
}
