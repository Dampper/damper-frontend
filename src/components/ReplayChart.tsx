import { useMemo, useRef, useState } from 'react';
import { price, usd } from '../format';
import { borrowableUsd, REPLAY_POLICY, replaySeries, type ReplayPoint, type UpPolicy } from '../replay';
import { TableTwin } from './TableTwin';
import { useWidth } from './useWidth';

const M = { top: 14, right: 12, bottom: 30, left: 46 };
const Y_LO = 0.8;
const Y_HI = 220;
const Y_TICKS = [1, 3, 10, 30, 100];
const X_TICKS_H = [0, 6, 12, 18, 24];

function hoursLabel(t: number): string {
  const h = Math.floor(t / 3600);
  const m = Math.round((t % 3600) / 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')} min`;
}

export function ReplayChart({ policy = REPLAY_POLICY }: { policy?: UpPolicy } = {}) {
  const series = useMemo(() => replaySeries({ policy }), [policy]);
  const hourly = useMemo(() => series.filter((p) => p.t % 3600 === 0), [series]);
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useWidth(boxRef);
  const [hi, setHi] = useState<number | null>(null);

  const height = width < 520 ? 240 : 300;
  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const tMax = series.at(-1)!.t;
  const x = (t: number) => M.left + (t / tMax) * plotW;
  const y = (v: number) => M.top + (1 - (Math.log10(v) - Math.log10(Y_LO)) / (Math.log10(Y_HI) - Math.log10(Y_LO))) * plotH;

  const quotePath = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.quoteUsd).toFixed(1)}`).join('');
  const pumpedY = y(series[0]!.pumpedUsd);
  const realY = y(1.06);
  const end = series.at(-1)!;
  const point: ReplayPoint | undefined = hi === null ? undefined : series[hi];

  const pick = (clientX: number) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || plotW <= 0) return;
    const frac = Math.min(1, Math.max(0, (clientX - box.left - M.left) / plotW));
    setHi(Math.round(frac * (series.length - 1)));
  };
  const step = 12; // one hour of 5-minute samples
  const onKey = (e: React.KeyboardEvent) => {
    const last = series.length - 1;
    const cur = hi ?? 0;
    const next =
      e.key === 'ArrowRight' ? Math.min(last, cur + step) : e.key === 'ArrowLeft' ? Math.max(0, cur - step) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
    if (next !== null) {
      e.preventDefault();
      setHi(next);
    }
  };

  const tipLeft = point ? Math.max(0, Math.min(x(point.t) + 12, width - 232)) : 0;

  return (
    <div>
      <div className="legend">
        <span>
          <i className="swatch-line" style={{ background: 'var(--series-2)' }} />
          Price a pool reads from the pumped feed
        </span>
        <span>
          <i className="swatch-line" style={{ background: 'var(--series-1)' }} />
          Damper&rsquo;s quote, keeper poking hourly
        </span>
      </div>
      <div className="replay" ref={boxRef} onMouseLeave={() => setHi(null)}>
        {width > 0 && (
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            tabIndex={0}
            aria-label={`Line chart on a logarithmic price scale over 24 hours. The pumped feed stays at ${price(end.pumpedUsd)}; Damper's quote starts at $1.06 and reaches ${price(end.quoteUsd)} after 24 hours. Use the left and right arrow keys to step through the hours; the same values are in the table below.`}
            onKeyDown={onKey}
            onFocus={() => setHi((h) => h ?? 0)}
            onBlur={() => setHi(null)}
            onMouseMove={(e) => pick(e.clientX)}
          >
            {Y_TICKS.map((v) => (
              <g key={v}>
                <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} stroke="var(--grid)" />
                <text x={M.left - 8} y={y(v) + 4} textAnchor="end" fontSize={12} fill="var(--text-muted)" className="num">
                  ${v}
                </text>
              </g>
            ))}
            {X_TICKS_H.map((h) => (
              <text
                key={h}
                x={x(h * 3600)}
                y={height - 8}
                textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}
                fontSize={12}
                fill="var(--text-muted)"
              >
                {h === 0 ? 'pump' : `${h} h`}
              </text>
            ))}
            <line x1={M.left} x2={width - M.right} y1={M.top + plotH} y2={M.top + plotH} stroke="var(--axis)" />

            <line x1={M.left} x2={width - M.right} y1={realY} y2={realY} stroke="var(--text-muted)" strokeDasharray="3 4" />
            <text x={width - M.right} y={realY + 16} textAnchor="end" fontSize={12} fill="var(--text-muted)">
              real price $1.06
            </text>

            <line x1={M.left} x2={width - M.right} y1={pumpedY} y2={pumpedY} stroke="var(--series-2)" strokeWidth={2} strokeLinecap="round" />
            <text x={width - M.right} y={pumpedY - 8} textAnchor="end" fontSize={12.5} fill="var(--text-primary)" fontWeight={600}>
              {price(end.pumpedUsd)}: the pool lends out everything
            </text>

            <path d={quotePath} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <text x={width - M.right} y={y(end.quoteUsd) - 10} textAnchor="end" fontSize={12.5} fill="var(--text-primary)" fontWeight={600}>
              {price(end.quoteUsd)} after a day
            </text>

            {point && (
              <g>
                <line x1={x(point.t)} x2={x(point.t)} y1={M.top} y2={M.top + plotH} stroke="var(--axis)" />
                <circle cx={x(point.t)} cy={pumpedY} r={5} fill="var(--series-2)" stroke="var(--surface-1)" strokeWidth={2} />
                <circle cx={x(point.t)} cy={y(point.quoteUsd)} r={5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
              </g>
            )}
          </svg>
        )}
        {point && (
          <div className="tooltip" role="status" style={{ left: tipLeft, top: M.top + 8 }}>
            <strong>{point.t === 0 ? 'The moment of the pump' : `${hoursLabel(point.t)} into the pump`}</strong>
            <dl>
              <dt>Pumped feed</dt>
              <dd>{price(point.pumpedUsd)}</dd>
              <dt>Damper quotes</dt>
              <dd>{price(point.quoteUsd)}</dd>
              <dt>Borrowable without Damper</dt>
              <dd>{usd(borrowableUsd(point.pumpedUsd))}</dd>
              <dt>Borrowable with Damper</dt>
              <dd>{usd(borrowableUsd(point.quoteUsd))}</dd>
            </dl>
          </div>
        )}
      </div>
      <TableTwin>
        <table>
          <thead>
            <tr>
              <th>Into the pump</th>
              <th className="r">Pumped feed</th>
              <th className="r">Damper quotes</th>
              <th className="r">Borrowable with Damper</th>
            </tr>
          </thead>
          <tbody>
            {hourly.map((p) => (
              <tr key={p.t}>
                <td>{p.t === 0 ? 'At the pump' : hoursLabel(p.t)}</td>
                <td className="r">{price(p.pumpedUsd)}</td>
                <td className="r">{price(p.quoteUsd)}</td>
                <td className="r">{usd(borrowableUsd(p.quoteUsd))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableTwin>
    </div>
  );
}
