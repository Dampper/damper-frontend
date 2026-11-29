import { useEffect, useState } from 'react';
import { assetName } from '../assetNames';
import { ago, dateTime, duration, multiple, price, usd } from '../format';
import { costRatioLabel, fixedToNumber, isStatusStale, isTightened, rateSummary, worstSeverity } from '../oracleDerive';
import { loadStatus, type LoadedStatus } from '../statusData';
import type { AssetStatus, OracleStatus } from '../types';
import { AlertList } from './AlertList';
import { ClampGauge, clampBand } from './ClampGauge';
import { CopyId } from './CopyId';
import { GlossaryTerm } from './GlossaryTerm';
import { SeverityIcon } from './icons';

type State = { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'ready'; data: LoadedStatus };

function explorerFor(network: string): string {
  return `https://stellar.expert/explorer/${network === 'testnet' ? 'testnet' : 'public'}/contract/`;
}

function toIso(unixSecs: number): string {
  return new Date(unixSecs * 1000).toISOString();
}

function EvidenceRow({
  label,
  cost,
  exposure,
  minRatio,
  fresh,
}: {
  label: string;
  cost: number | undefined;
  exposure: number | undefined;
  minRatio: number;
  fresh: boolean;
}) {
  const r = cost !== undefined && exposure !== undefined && exposure > 0 ? cost / exposure : undefined;
  const passes = r !== undefined && r >= minRatio;
  return (
    <tr>
      <td>{label}</td>
      <td className="r">{usd(cost)}</td>
      <td className="r">{usd(exposure)}</td>
      <td className="r">{multiple(r)}</td>
      <td>
        <span className="verdict" data-ok={fresh && passes}>
          {!fresh ? 'stale: tight rate' : passes ? 'uneconomic: policy rate' : 'cheap enough: tight rate'}
        </span>
      </td>
    </tr>
  );
}

function AssetCard({ asset, network, at }: { asset: AssetStatus; network: string; at: number }) {
  const explorer = explorerFor(network);
  const decimals = asset.decimals;
  const id = asset.asset.replace(/^Stellar:/, '');
  const name = assetName(asset.asset);
  const anchor = fixedToNumber(asset.anchor?.price, decimals);
  const raw = fixedToNumber(asset.raw, decimals);
  const quote = fixedToNumber(asset.quote, decimals);
  const tight = isTightened(asset);
  const evidenceFresh = !!asset.evidence && !!asset.gate && at - asset.evidence.timestamp <= asset.gate.maxEvidenceAge;
  const rate = asset.effectivePolicy ?? asset.policy;
  const band = anchor !== undefined && rate && asset.anchor ? clampBand(anchor, rate, at - asset.anchor.timestamp) : undefined;
  const worst = asset.alerts.reduce<AssetStatus['alerts'][number]['severity'] | undefined>(
    (w, a) => (w === 'critical' || a.severity === 'critical' ? 'critical' : w === 'warn' || a.severity === 'warn' ? 'warn' : a.severity),
    undefined,
  );

  return (
    <article className="card asset-card">
      <header className="asset-head">
        <div>
          <h2>{name ?? 'Asset'}</h2>
          <CopyId id={id} explorer={explorer} />
        </div>
        <div className="chips">
          {tight && (
            <span className="chip" data-severity="warn">
              on the tight rate
            </span>
          )}
          <span className="chip" data-severity={worst ?? 'ok'}>
            {worst === 'critical' ? 'needs attention' : worst === 'warn' ? 'warning' : 'healthy'}
          </span>
        </div>
      </header>

      <div className="kpis three">
        <div className="kpi">
          <div className="label">
            <GlossaryTerm term="raw">Raw median</GlossaryTerm>
          </div>
          <div className="value num">{price(raw)}</div>
          <div className="sub">upstream feeds, before any clamp</div>
        </div>
        <div className="kpi kpi-accent">
          <div className="label">
            <GlossaryTerm term="quote">Quote</GlossaryTerm>
          </div>
          <div className="value num">{price(quote)}</div>
          <div className="sub">what a pool reads from lastprice</div>
        </div>
        <div className="kpi">
          <div className="label">
            <GlossaryTerm term="anchor">Anchor</GlossaryTerm>
          </div>
          <div className="value num">{price(anchor)}</div>
          <div className="sub">{asset.anchor ? `moved ${duration(at - asset.anchor.timestamp)} before this pass` : 'not seeded'}</div>
        </div>
      </div>

      {anchor !== undefined && band && <ClampGauge anchor={anchor} raw={raw} quote={quote} band={band} />}

      <dl className="rates">
        <div>
          <dt>
            <GlossaryTerm term="policy-rate">Policy</GlossaryTerm>
          </dt>
          <dd>{rateSummary(asset.policy)}</dd>
        </div>
        <div>
          <dt>
            <GlossaryTerm term="clamp">In force now</GlossaryTerm>
          </dt>
          <dd>{rateSummary(asset.effectivePolicy)}</dd>
        </div>
        {asset.gate && (
          <div>
            <dt>
              <GlossaryTerm term="tight-rate">Tight rate</GlossaryTerm>
            </dt>
            <dd>
              {rateSummary({
                upBpsPerHour: asset.gate.tightUpBpsPerHour,
                downBpsPerHour: asset.gate.tightDownBpsPerHour,
                windowSecs: asset.policy?.windowSecs ?? 0,
              })}
            </dd>
          </div>
        )}
        {asset.policy && (
          <div>
            <dt>Window</dt>
            <dd>{Math.round(asset.policy.windowSecs / 3600)} h</dd>
          </div>
        )}
      </dl>

      {asset.gate && (
        <section className="subsection">
          <h3>
            <GlossaryTerm term="cost-gate">Cost gate</GlossaryTerm>
          </h3>
          <p className="muted">
            A direction keeps its policy rate only while fresh evidence says moving the price costs at least{' '}
            {costRatioLabel(asset.gate.minCostRatioBps)} what it would unlock. Evidence older than{' '}
            {Math.round(asset.gate.maxEvidenceAge / 60)} min counts as missing.{' '}
            {asset.evidence
              ? `Last published ${duration(at - asset.evidence.timestamp)} before this pass.`
              : 'No evidence has been published yet, so the tight rate applies.'}
          </p>
          {asset.evidence && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>
                      <GlossaryTerm term="evidence">Evidence</GlossaryTerm>
                    </th>
                    <th className="r">Cost to move 10×</th>
                    <th className="r">Would unlock</th>
                    <th className="r">Cost ÷ unlock</th>
                    <th>Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  <EvidenceRow
                    label="Push up"
                    cost={fixedToNumber(asset.evidence.upCost, decimals)}
                    exposure={fixedToNumber(asset.evidence.upExposure, decimals)}
                    minRatio={asset.gate.minCostRatioBps / 10_000}
                    fresh={evidenceFresh}
                  />
                  <EvidenceRow
                    label="Push down"
                    cost={fixedToNumber(asset.evidence.downCost, decimals)}
                    exposure={fixedToNumber(asset.evidence.downExposure, decimals)}
                    minRatio={asset.gate.minCostRatioBps / 10_000}
                    fresh={evidenceFresh}
                  />
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="subsection">
        <h3>Alerts from the last pass</h3>
        <AlertList alerts={asset.alerts} />
      </section>
    </article>
  );
}

function Loaded({ status }: { status: OracleStatus }) {
  if (status.assets.length === 0) {
    return (
      <div className="state">
        <p>This oracle serves no assets yet, or the last keeper pass could not read it.</p>
      </div>
    );
  }
  return (
    <>
      {status.assets.map((a) => (
        <AssetCard key={a.asset} asset={a} network={status.network} at={status.at} />
      ))}
    </>
  );
}

export function OracleStatusPage() {
  const [state, setState] = useState<State>({ phase: 'loading' });

  useEffect(() => {
    const ctl = new AbortController();
    loadStatus(ctl.signal).then(
      (data) => setState({ phase: 'ready', data }),
      (e: Error) => {
        if (!ctl.signal.aborted) setState({ phase: 'error', message: e.message });
      },
    );
    return () => ctl.abort();
  }, []);

  if (state.phase === 'loading') {
    return (
      <p className="state" role="status">
        Loading the oracle's status…
      </p>
    );
  }
  if (state.phase === 'error') {
    return (
      <div className="state" role="alert">
        <p>The oracle's status report could not be loaded.</p>
        <p className="muted">{state.message}</p>
      </div>
    );
  }

  const { status, source, liveError } = state.data;
  const now = Math.floor(Date.now() / 1000);
  const worst = worstSeverity(status);

  return (
    <div className="stack">
      <header className="page-head">
        <p className="eyebrow">Keeper report · {status.network}</p>
        <h1>Oracle status</h1>
        <p className="page-lede">
          What the keeper saw on its last pass: each asset&rsquo;s raw price before any clamp, the quote a pool actually
          reads, the anchor and the band the clamp allows around it, and the rate in force right now.
        </p>
        <div className="page-meta">
          <span>
            Oracle <CopyId id={status.oracle} explorer={explorerFor(status.network)} />
          </span>
          <span>
            Last pass {ago(toIso(status.at))} · {dateTime(toIso(status.at))} · {source === 'live' ? 'live report' : 'bundled snapshot'}
          </span>
          <span className="health" data-severity={worst ?? 'ok'}>
            {worst ? <SeverityIcon severity={worst} /> : null}
            {worst === 'critical' ? 'Critical alerts raised' : worst === 'warn' ? 'Warnings raised' : 'No alerts'}
          </span>
        </div>
      </header>

      {source === 'snapshot' && (
        <div className="banner" role="status">
          Showing the status bundled with this build, from {dateTime(toIso(status.at))}. The live report could not be
          reached{liveError ? ` (${liveError})` : ''}.
        </div>
      )}

      {isStatusStale(status, now) && (
        <div className="banner" data-severity="warn" role="alert">
          This report is {ago(toIso(status.at))}. The keeper may have stopped running; nothing below is more recent than
          that.
        </div>
      )}

      <Loaded status={status} />
    </div>
  );
}
