import { useEffect, useMemo, useState } from 'react';
import { ReplayChart } from '../components/ReplayChart';
import { usd } from '../format';
import { POOL_LIQUIDITY_USD } from '../replay';
import { href } from '../router';
import {
  assetLabel,
  bounds,
  defaultAsset,
  defaultOracle,
  demoAsset,
  MAX_SOURCES,
  validate,
  type AssetInput,
  type OracleInput,
  type Role,
} from './config';
import { AssetIdField, errorMap, NumberField, TextField, type Errors } from './fields';
import { previewAsset } from './preview';
import { RunPanel } from './RunPanel';

const DRAFT_KEY = 'damper-operator-draft';

function loadDraft(): OracleInput {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (raw) {
      const d = JSON.parse(raw) as OracleInput;
      if (d && Array.isArray(d.assets)) return d;
    }
  } catch {
    /* storage blocked or a draft from an older shape: start fresh */
  }
  return defaultOracle();
}

const ROLE_HELP: Record<Role, string> = {
  collateral: 'Bounds rises, lets drops through so liquidations keep working.',
  debt: 'Bounds drops, lets rises through.',
  both: 'Bounds both directions.',
};

function AssetCard({
  a,
  i,
  errors,
  onChange,
  onRemove,
  canRemove,
}: {
  a: AssetInput;
  i: number;
  errors: Errors;
  onChange: (a: AssetInput) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const p = `assets.${i}`;
  const b = bounds(a.role);
  const setSource = (j: number, s: AssetInput['sources'][number]) => onChange({ ...a, sources: a.sources.map((x, k) => (k === j ? s : x)) });

  return (
    <fieldset className="card asset-form">
      <legend className="sr-only">Asset {i + 1}</legend>
      <div className="asset-form-head">
        <h3>Asset {i + 1}</h3>
        <div className="chips">
          <button type="button" className="ghost" onClick={() => onChange({ ...demoAsset(), role: a.role, gate: a.gate })}>
            Fill with the demo’s XLM feeds
          </button>
          {canRemove && (
            <button type="button" className="ghost" onClick={onRemove}>
              Remove
            </button>
          )}
        </div>
      </div>

      <div className="field-row">
        <AssetIdField
          label="Asset, as pools ask for it"
          value={a.asset}
          onChange={(asset) => onChange({ ...a, asset })}
          error={errors.get(`${p}.asset`)}
          hint="A Blend pool asks for its reserve’s token contract."
        />
        <div className="field">
          <label htmlFor={`role-${i}`}>How pools use it</label>
          <select id={`role-${i}`} className="input" value={a.role} onChange={(e) => onChange({ ...a, role: e.target.value as Role })}>
            <option value="collateral">Collateral</option>
            <option value="debt">Borrowed</option>
            <option value="both">Both</option>
          </select>
          <p className="field-hint">{ROLE_HELP[a.role]}</p>
        </div>
      </div>

      <h4>Upstream feeds</h4>
      <p className="muted small">
        SEP-40 oracles the median is taken from, each with its own name for the asset. Up to {MAX_SOURCES}; use feeds that read different markets, since a
        median cannot help when several feeds read the same thin one.
      </p>
      {errors.get(`${p}.sources`) && <p className="field-error">Feeds {errors.get(`${p}.sources`)}.</p>}
      <div className="sources">
        {a.sources.map((s, j) => (
          <div className="source-row" key={j}>
            <TextField
              label={`Feed ${j + 1} contract`}
              value={s.oracle}
              mono
              placeholder="C…"
              onChange={(oracle) => setSource(j, { ...s, oracle: oracle.trim() })}
              error={errors.get(`${p}.sources.${j}.oracle`)}
            />
            <AssetIdField label={`Feed ${j + 1} asset`} value={s.asset} onChange={(asset) => setSource(j, { ...s, asset })} error={errors.get(`${p}.sources.${j}.asset`)} />
            <button
              type="button"
              className="ghost remove"
              aria-label={`Remove feed ${j + 1}`}
              disabled={a.sources.length <= 1}
              onClick={() => onChange({ ...a, sources: a.sources.filter((_, k) => k !== j) })}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="ghost"
        disabled={a.sources.length >= MAX_SOURCES}
        onClick={() => onChange({ ...a, sources: [...a.sources, { oracle: '', asset: a.asset.kind === 'Stellar' ? { ...a.asset } : { kind: 'Stellar', address: '' } }] })}
      >
        Add a feed
      </button>

      <h4>Clamp</h4>
      <div className="field-row three">
        <NumberField
          label="Rises, per hour"
          unit="%"
          step={0.1}
          value={b.up ? a.upPctPerHour : Number.NaN}
          onChange={(v) => onChange({ ...a, upPctPerHour: v })}
          disabled={!b.up}
          error={b.up ? errors.get(`${p}.upPctPerHour`) : undefined}
          hint={b.up ? undefined : 'Unbounded for this role'}
        />
        <NumberField
          label="Drops, per hour"
          unit="%"
          step={0.1}
          value={b.down ? a.downPctPerHour : Number.NaN}
          onChange={(v) => onChange({ ...a, downPctPerHour: v })}
          disabled={!b.down}
          error={b.down ? errors.get(`${p}.downPctPerHour`) : undefined}
          hint={b.down ? undefined : 'Unbounded for this role'}
        />
        <NumberField
          label="Window"
          unit="h"
          value={a.windowHours}
          onChange={(v) => onChange({ ...a, windowHours: v })}
          error={errors.get(`${p}.windowHours`)}
          hint="The band stops widening after this long without a poke."
        />
      </div>

      <div className="gate-toggle">
        <input
          id={`gate-${i}`}
          type="checkbox"
          checked={!!a.gate}
          onChange={(e) => onChange({ ...a, gate: e.target.checked ? defaultAsset().gate : undefined })}
        />
        <label htmlFor={`gate-${i}`}>
          <strong>Cost gate</strong> · fall to a tight rate unless the keeper’s evidence says an attack would not pay
        </label>
      </div>
      {a.gate && (
        <div className="field-row four">
          {b.up && (
            <NumberField
              label="Tight rate, rises"
              unit="%/h"
              step={0.1}
              value={a.gate.tightUpPctPerHour}
              onChange={(v) => onChange({ ...a, gate: { ...a.gate!, tightUpPctPerHour: v } })}
              error={errors.get(`${p}.gate.tightUpPctPerHour`)}
            />
          )}
          {b.down && (
            <NumberField
              label="Tight rate, drops"
              unit="%/h"
              step={0.1}
              value={a.gate.tightDownPctPerHour}
              onChange={(v) => onChange({ ...a, gate: { ...a.gate!, tightDownPctPerHour: v } })}
              error={errors.get(`${p}.gate.tightDownPctPerHour`)}
            />
          )}
          <NumberField
            label="Cost must be at least"
            unit="×"
            step={0.5}
            value={a.gate.minCostRatio}
            onChange={(v) => onChange({ ...a, gate: { ...a.gate!, minCostRatio: v } })}
            error={errors.get(`${p}.gate.minCostRatio`)}
            hint="…what moving the price would unlock"
          />
          <NumberField
            label="Evidence counts for"
            unit="min"
            value={a.gate.maxEvidenceAgeMins}
            onChange={(v) => onChange({ ...a, gate: { ...a.gate!, maxEvidenceAgeMins: v } })}
            error={errors.get(`${p}.gate.maxEvidenceAgeMins`)}
          />
        </div>
      )}
    </fieldset>
  );
}

function Preview({ assets }: { assets: AssetInput[] }) {
  const previews = assets.map((a) => ({ a, p: previewAsset(a) }));
  const charted = previews.find((x) => x.p.bounded);
  return (
    <div className="stack-sm">
      <ul className="preview-list">
        {previews.map(({ a, p }, i) => (
          <li key={i} data-ok={p.stopsDrain}>
            <strong>{assetLabel(a.asset) || `Asset ${i + 1}`}</strong>{' '}
            {!p.bounded ? (
              <>
                leaves rises unbounded, so if it is ever collateral a pump like YieldBlox reaches the pool in full: all{' '}
                {usd(POOL_LIQUIDITY_USD)} could be borrowed.
              </>
            ) : (
              <>
                holds the pump to {usd(p.worstBorrowable)} borrowable over a day with the keeper poking hourly, against {usd(POOL_LIQUIDITY_USD)} without
                Damper.
                {p.tightWorstBorrowable !== undefined && <> With no fresh evidence the gate’s tight rate holds it to {usd(p.tightWorstBorrowable)}.</>}
                {!p.stopsDrain && <strong> That is the whole pool: this rate is too loose to stop the drain.</strong>}
              </>
            )}
          </li>
        ))}
      </ul>
      {charted && (
        <figure className="preview-figure">
          <figcaption className="muted small">
            {assetLabel(charted.a.asset) || 'The first bounded asset'} at {charted.p.policy!.upBpsPerHour / 100}%/h over a {charted.p.policy!.windowSecs / 3600} h
            window, run through the YieldBlox pump. Same model as the <a href={href.pools()}>home page</a>: the replay’s pool, not Blend.
          </figcaption>
          <ReplayChart policy={charted.p.policy} />
        </figure>
      )}
    </div>
  );
}

export function OperatorPage() {
  const [config, setConfig] = useState<OracleInput>(loadDraft);
  const problems = useMemo(() => validate(config), [config]);
  const errors = useMemo(() => errorMap(problems), [problems]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(config));
    } catch {
      /* storage blocked: the draft lasts for this visit */
    }
  }, [config]);

  const set = <K extends keyof OracleInput>(k: K, v: OracleInput[K]) => setConfig((c) => ({ ...c, [k]: v }));
  const setAsset = (i: number, a: AssetInput) => setConfig((c) => ({ ...c, assets: c.assets.map((x, k) => (k === i ? a : x)) }));

  return (
    <div className="stack operator">
      <header className="page-head">
        <p className="eyebrow">Operator · testnet</p>
        <h1>Set up a guarded oracle</h1>
        <p className="page-lede">
          Configure a Damper oracle for a pool: which feeds price each asset, how many must agree, and how fast the price may move. See what your
          policy would have done to the YieldBlox pump, then send it from your wallet or run the generated commands.
        </p>
      </header>

      <div className="banner" data-severity="warn" role="note">
        Damper is unaudited. This page only deploys to Stellar testnet. Do not point a pool holding real funds at an oracle made here.
      </div>

      <section className="card" aria-labelledby="op-oracle">
        <h2 id="op-oracle" className="step-title">
          <span className="step-badge">1</span> The oracle
        </h2>
        <div className="field-row">
          <TextField
            label="Admin"
            value={config.admin}
            mono
            placeholder="G…"
            onChange={(v) => set('admin', v.trim())}
            error={errors.get('admin')}
            hint="Signs every configuration call. Connect a wallet below to fill it in."
          />
          <TextField
            label="Keeper (optional)"
            value={config.keeper}
            mono
            placeholder="G…"
            onChange={(v) => set('keeper', v.trim())}
            error={errors.get('keeper')}
            hint="Pokes anchors and publishes evidence. Until set, the admin does."
          />
        </div>
        <div className="field-row four">
          <AssetIdField label="Base" value={config.base} onChange={(v) => set('base', v)} error={errors.get('base')} hint="What prices are quoted in." />
          <NumberField label="Decimals" value={config.decimals} onChange={(v) => set('decimals', v)} error={errors.get('decimals')} />
          <NumberField label="Resolution" unit="s" value={config.resolution} onChange={(v) => set('resolution', v)} error={errors.get('resolution')} />
          <NumberField
            label="Ignore feeds older than"
            unit="s"
            value={config.maxAge}
            onChange={(v) => set('maxAge', v)}
            error={errors.get('maxAge')}
          />
        </div>
        <div className="field-row four">
          <NumberField
            label="Quorum"
            value={config.minSources}
            onChange={(v) => set('minSources', v)}
            error={errors.get('minSources')}
            hint="Fresh feeds needed to quote at all."
          />
        </div>
      </section>

      <section aria-labelledby="op-assets" className="stack-sm">
        <h2 id="op-assets" className="step-title">
          <span className="step-badge">2</span> Assets
        </h2>
        {errors.get('assets') && <p className="field-error">Assets: {errors.get('assets')}.</p>}
        {config.assets.map((a, i) => (
          <AssetCard
            key={i}
            a={a}
            i={i}
            errors={errors}
            onChange={(next) => setAsset(i, next)}
            onRemove={() => setConfig((c) => ({ ...c, assets: c.assets.filter((_, k) => k !== i) }))}
            canRemove={config.assets.length > 1}
          />
        ))}
        <div>
          <button type="button" className="ghost" onClick={() => setConfig((c) => ({ ...c, assets: [...c.assets, defaultAsset()] }))}>
            Add an asset
          </button>
        </div>
      </section>

      <section className="card" aria-labelledby="op-preview">
        <h2 id="op-preview" className="step-title">
          <span className="step-badge">3</span> What it would have done
        </h2>
        <Preview assets={config.assets} />
      </section>

      <section className="card" aria-labelledby="op-run">
        <h2 id="op-run" className="step-title">
          <span className="step-badge">4</span> Run it
        </h2>
        <RunPanel config={config} problems={problems} onUseAdmin={(address) => set('admin', address)} />
      </section>

      <p className="muted small">
        <button type="button" className="linkish" onClick={() => setConfig(defaultOracle(config.admin))}>
          Start over
        </button>{' '}
        · Your draft is kept in this browser only.
      </p>
    </div>
  );
}

export default OperatorPage;
