import { useMemo, useRef, useState } from 'react';
import { plotRows, ratio, TIER_LABEL, type SideName } from '../derive';
import { multiple, usd } from '../format';
import { href } from '../router';
import type { Pool, Report, Reserve, Side } from '../types';
import { logDomain } from './CostChart';
import { TableTwin } from './TableTwin';
import { TierBadge } from './TierBadge';
import { useWidth } from './useWidth';

interface Dot {
  key: string;
  pool: Pool;
  reserve: Reserve;
  which: SideName;
  side: Side;
}

const SIDE_LABEL: Record<SideName, string> = {
  collateral: 'Price pushed up (collateral)',
  debt: 'Price pushed down (borrowed asset)',
};

/** Every reserve-side the scanner can price, from every pool. */
export function mapDots(report: Report): Dot[] {
  const out: Dot[] = [];
  for (const pool of report.pools) {
    for (const which of ['collateral', 'debt'] as const) {
      for (const row of plotRows(pool, which)) {
        if (row.plottable) out.push({ key: `${pool.id}-${row.reserve.asset}-${which}`, pool, reserve: row.reserve, which, side: row.side });
      }
    }
  }
  return out;
}

const M = { top: 12, right: 16, bottom: 40, left: 74 };
/** Exposure ÷ cost at the tier boundaries the scanner uses (backend ADR 0002). */
const BOUNDARIES = [
  { k: 10, label: 'unlocks 10× the cost: critical above' },
  { k: 1, label: 'unlocks what it costs: high above' },
  { k: 0.1, label: 'unlocks a tenth: medium above' },
];

function Marker({ which, cx, cy, active }: { which: SideName; cx: number; cy: number; active: boolean }) {
  const r = active ? 7 : 6;
  const common = { fill: 'var(--series-1)', stroke: 'var(--surface-1)', strokeWidth: 2 };
  if (which === 'collateral') return <circle cx={cx} cy={cy} r={r} {...common} />;
  return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} transform={`rotate(45 ${cx} ${cy})`} rx={1.5} {...common} />;
}

export function RiskMap({ report }: { report: Report }) {
  const dots = useMemo(() => mapDots(report), [report]);
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useWidth(boxRef);
  const [active, setActive] = useState<string | null>(null);

  if (dots.length === 0) return null;
  const dom = logDomain(dots.flatMap((d) => [d.side.costUsd!, d.side.exposureUsd]))!;
  const height = Math.min(420, Math.max(280, width * 0.55));
  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const span = dom.hiE - dom.loE;
  const x = (v: number) => M.left + ((Math.log10(v) - dom.loE) / span) * plotW;
  const y = (v: number) => M.top + (1 - (Math.log10(v) - dom.loE) / span) * plotH;
  const lo = 10 ** dom.loE;
  const hi = 10 ** dom.hiE;
  const ticks = Array.from({ length: span + 1 }, (_, i) => 10 ** (dom.loE + i));
  const shown = dots.find((d) => d.key === active);

  /** The y = k·x line, clipped to the plot square. */
  const diag = (k: number) => {
    const x0 = Math.max(lo, lo / k);
    const x1 = Math.min(hi, hi / k);
    return x1 > x0 ? { x1: x(x0), y1: y(x0 * k), x2: x(x1), y2: y(x1 * k) } : undefined;
  };

  return (
    <div>
      <div className="legend">
        <span>
          <svg width="14" height="14" aria-hidden="true">
            <circle cx="7" cy="7" r="5" fill="var(--series-1)" />
          </svg>
          {SIDE_LABEL.collateral}
        </span>
        <span>
          <svg width="14" height="14" aria-hidden="true">
            <rect x="3" y="3" width="8" height="8" transform="rotate(45 7 7)" fill="var(--series-1)" />
          </svg>
          {SIDE_LABEL.debt}
        </span>
      </div>
      <div className="riskmap" ref={boxRef} onMouseLeave={() => setActive(null)}>
        {width > 0 && (
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Risk map: capital needed to move each price against what moving it would unlock, both on logarithmic dollar scales. Each mark links to its pool.">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={M.top} y2={M.top + plotH} stroke="var(--grid)" />
                <line x1={M.left} x2={M.left + plotW} y1={y(t)} y2={y(t)} stroke="var(--grid)" />
                <text x={x(t)} y={M.top + plotH + 18} textAnchor="middle" fontSize={12} fill="var(--text-muted)" className="num">
                  {usd(t)}
                </text>
                <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--text-muted)" className="num">
                  {usd(t)}
                </text>
              </g>
            ))}
            <text x={M.left + plotW} y={height - 4} textAnchor="end" fontSize={12} fill="var(--text-secondary)">
              Capital needed to move the price 10× →
            </text>
            <text transform={`translate(14 ${M.top}) rotate(-90)`} textAnchor="end" fontSize={12} fill="var(--text-secondary)">
              What moving it would unlock →
            </text>

            {BOUNDARIES.map(({ k, label }) => {
              const d = diag(k);
              if (!d) return null;
              // Labels sit a third of the way along each line, so the three do not pile into the corner.
              const lx = d.x1 + (d.x2 - d.x1) * 0.32;
              const ly = d.y1 + (d.y2 - d.y1) * 0.32 - 6;
              const angle = (Math.atan2(d.y1 - d.y2, d.x2 - d.x1) * 180) / Math.PI;
              return (
                <g key={k}>
                  <line {...d} stroke={k === 1 ? 'var(--text-muted)' : 'var(--axis)'} strokeDasharray={k === 1 ? undefined : '4 4'} />
                  {(k === 1 || width >= 560) && (
                    <text x={lx} y={ly} fontSize={11.5} fill="var(--text-muted)" textAnchor="middle" transform={`rotate(-${angle} ${lx} ${ly})`}>
                      {label}
                    </text>
                  )}
                </g>
              );
            })}

            {dots.map((d) => {
              const cx = x(d.side.costUsd!);
              const cy = y(d.side.exposureUsd);
              const label = `${d.pool.name} · ${d.reserve.symbol}, ${SIDE_LABEL[d.which].toLowerCase()}: costs ${usd(d.side.costUsd)}, unlocks ${usd(d.side.exposureUsd)}, ${TIER_LABEL[d.side.tier]}`;
              return (
                <a
                  key={d.key}
                  href={href.pool(d.pool.id)}
                  aria-label={label}
                  onMouseEnter={() => setActive(d.key)}
                  onFocus={() => setActive(d.key)}
                  onBlur={() => setActive(null)}
                >
                  <circle cx={cx} cy={cy} r={16} fill="transparent" />
                  <Marker which={d.which} cx={cx} cy={cy} active={d.key === active} />
                </a>
              );
            })}
          </svg>
        )}
        {shown && (
          <div
            className="tooltip"
            role="status"
            style={{
              left: Math.max(0, Math.min(x(shown.side.costUsd!) + 14, width - 240)),
              top: Math.max(0, y(shown.side.exposureUsd) - 20),
            }}
          >
            <strong>
              {shown.pool.name} · {shown.reserve.symbol}
            </strong>
            <dl>
              <dt>Attack</dt>
              <dd>{shown.which === 'collateral' ? 'push up' : 'push down'}</dd>
              <dt>Capital to move it 10×</dt>
              <dd>{usd(shown.side.costUsd)}</dd>
              <dt>Would unlock</dt>
              <dd>{usd(shown.side.exposureUsd)}</dd>
              <dt>Unlock ÷ cost</dt>
              <dd>{multiple(ratio(shown.side))}</dd>
              <dt>Tier</dt>
              <dd>
                <TierBadge tier={shown.side.tier} />
              </dd>
            </dl>
          </div>
        )}
      </div>
      <TableTwin>
        <table>
          <thead>
            <tr>
              <th>Pool · reserve</th>
              <th>Attack</th>
              <th className="r">Capital to move it 10×</th>
              <th className="r">Would unlock</th>
              <th className="r">Unlock ÷ cost</th>
              <th>Tier</th>
            </tr>
          </thead>
          <tbody>
            {dots.map((d) => (
              <tr key={d.key}>
                <td>
                  <a href={href.pool(d.pool.id)}>
                    {d.pool.name} · {d.reserve.symbol}
                  </a>
                </td>
                <td>{d.which === 'collateral' ? 'push up' : 'push down'}</td>
                <td className="r">{usd(d.side.costUsd)}</td>
                <td className="r">{usd(d.side.exposureUsd)}</td>
                <td className="r">{multiple(ratio(d.side))}</td>
                <td>
                  <TierBadge tier={d.side.tier} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableTwin>
    </div>
  );
}
