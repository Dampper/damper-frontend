/**
 * The operator setup flow's model: what a new guarded oracle needs, the checks the contract
 * itself makes (damper-contracts `lib.rs`), and the exact calls and `stellar` CLI commands
 * that configure it. No Stellar SDK here, so it stays cheap to load and test.
 */

import { assetName } from '../assetNames';

/** Contract `UNBOUNDED` (`u32::MAX`): no clamp in that direction. */
export const UNBOUNDED = 4_294_967_295;
export const MAX_SOURCES = 7;
export const MAX_DECIMALS = 18;
export const MAX_WINDOW_SECS = 7 * 24 * 3600;
export const MIN_POKE_SECS = 300;

/** The guarded-oracle wasm installed on testnet: the build behind the demo oracle. */
export const TESTNET_WASM_HASH = 'd3867c0fb70548bb3b7e0df3536a1cf100a63a002d333343e7bd287d413a5770';

/** SEP-40 `Asset`: a Stellar contract address, or an off-chain symbol. */
export type AssetId = { kind: 'Stellar'; address: string } | { kind: 'Other'; symbol: string };

export interface SourceInput {
  oracle: string;
  asset: AssetId;
}

export type Role = 'collateral' | 'debt' | 'both';

export interface AssetInput {
  asset: AssetId;
  sources: SourceInput[];
  role: Role;
  /** Percent per hour; ignored for a direction the role leaves unbounded. */
  upPctPerHour: number;
  downPctPerHour: number;
  windowHours: number;
  gate: GateInput | undefined;
}

export interface GateInput {
  tightUpPctPerHour: number;
  tightDownPctPerHour: number;
  /** Moving the price must cost at least this many times what it would unlock. */
  minCostRatio: number;
  maxEvidenceAgeMins: number;
}

export interface OracleInput {
  admin: string;
  base: AssetId;
  decimals: number;
  resolution: number;
  maxAge: number;
  minSources: number;
  keeper: string;
  assets: AssetInput[];
}

export interface Policy {
  up_bps_per_hour: number;
  down_bps_per_hour: number;
  window_secs: number;
}

export interface Gate {
  max_evidence_age: number;
  min_cost_ratio_bps: number;
  tight_down_bps_per_hour: number;
  tight_up_bps_per_hour: number;
}

export function bounds(role: Role): { up: boolean; down: boolean } {
  return { up: role !== 'debt', down: role !== 'collateral' };
}

const bps = (pct: number) => Math.round(pct * 100);

export function policyOf(a: AssetInput): Policy {
  const b = bounds(a.role);
  return {
    up_bps_per_hour: b.up ? bps(a.upPctPerHour) : UNBOUNDED,
    down_bps_per_hour: b.down ? bps(a.downPctPerHour) : UNBOUNDED,
    window_secs: Math.round(a.windowHours * 3600),
  };
}

/** The gate never bounds a direction the policy leaves free, so it mirrors the role. */
export function gateOf(a: AssetInput): Gate | undefined {
  if (!a.gate) return undefined;
  const b = bounds(a.role);
  return {
    max_evidence_age: Math.round(a.gate.maxEvidenceAgeMins * 60),
    min_cost_ratio_bps: Math.round(a.gate.minCostRatio * 10_000),
    tight_down_bps_per_hour: b.down ? bps(a.gate.tightDownPctPerHour) : UNBOUNDED,
    tight_up_bps_per_hour: b.up ? bps(a.gate.tightUpPctPerHour) : UNBOUNDED,
  };
}

// ------------------------------------------------------------------ validation

const ACCOUNT = /^G[A-Z2-7]{55}$/;
const CONTRACT = /^C[A-Z2-7]{55}$/;
/** Soroban `Symbol`: up to 32 characters from [a-zA-Z0-9_]. */
const SYMBOL = /^[A-Za-z0-9_]{1,32}$/;

export const isAccount = (s: string) => ACCOUNT.test(s.trim());
export const isContract = (s: string) => CONTRACT.test(s.trim());

function assetProblem(a: AssetId): string | undefined {
  if (a.kind === 'Stellar') return isContract(a.address) ? undefined : 'must be a contract address (C…, 56 characters)';
  return SYMBOL.test(a.symbol) ? undefined : 'must be a symbol of 1–32 letters, digits or underscores';
}

const int = (n: number) => Number.isFinite(n) && Number.isInteger(n);

export interface Problem {
  /** Dotted path of the field, e.g. `assets.0.sources.1.oracle`. */
  field: string;
  message: string;
}

/** Everything the contract would reject, plus addresses that cannot be right. Empty means ready. */
export function validate(c: OracleInput): Problem[] {
  const out: Problem[] = [];
  const add = (field: string, message: string) => out.push({ field, message });

  if (!isAccount(c.admin) && !isContract(c.admin)) add('admin', 'must be an account (G…) or contract (C…) address');
  const baseProblem = assetProblem(c.base);
  if (baseProblem) add('base', baseProblem);
  if (!int(c.decimals) || c.decimals < 0 || c.decimals > MAX_DECIMALS) add('decimals', `must be a whole number from 0 to ${MAX_DECIMALS}`);
  if (!int(c.resolution) || c.resolution <= 0) add('resolution', 'must be a whole number of seconds above 0');
  if (!int(c.maxAge) || c.maxAge <= 0) add('maxAge', 'must be a whole number of seconds above 0');
  if (!int(c.minSources) || c.minSources < 1 || c.minSources > MAX_SOURCES) add('minSources', `must be from 1 to ${MAX_SOURCES}`);
  if (c.keeper.trim() !== '' && !isAccount(c.keeper) && !isContract(c.keeper)) add('keeper', 'must be an account (G…) or contract (C…) address, or empty');
  if (c.assets.length === 0) add('assets', 'add at least one asset');

  const seen = new Set<string>();
  c.assets.forEach((a, i) => {
    const p = `assets.${i}`;
    const ap = assetProblem(a.asset);
    if (ap) add(`${p}.asset`, ap);
    const key = assetKey(a.asset);
    if (seen.has(key)) add(`${p}.asset`, 'is listed twice');
    seen.add(key);

    if (a.sources.length === 0) add(`${p}.sources`, 'needs at least one upstream feed');
    if (a.sources.length > MAX_SOURCES) add(`${p}.sources`, `can have at most ${MAX_SOURCES} feeds`);
    if (int(c.minSources) && a.sources.length < c.minSources) add(`${p}.sources`, `needs at least ${c.minSources} feeds to reach the quorum`);
    a.sources.forEach((s, j) => {
      if (!isContract(s.oracle)) add(`${p}.sources.${j}.oracle`, 'must be the upstream oracle’s contract address (C…)');
      const sp = assetProblem(s.asset);
      if (sp) add(`${p}.sources.${j}.asset`, sp);
    });

    const pol = policyOf(a);
    const b = bounds(a.role);
    if (b.up && !(a.upPctPerHour > 0)) add(`${p}.upPctPerHour`, 'must be above 0');
    if (b.down && !(a.downPctPerHour > 0)) add(`${p}.downPctPerHour`, 'must be above 0');
    if (b.up && pol.up_bps_per_hour >= UNBOUNDED) add(`${p}.upPctPerHour`, 'is too large');
    if (b.down && pol.down_bps_per_hour >= UNBOUNDED) add(`${p}.downPctPerHour`, 'is too large');
    if (!(pol.window_secs > 0) || pol.window_secs > MAX_WINDOW_SECS) add(`${p}.windowHours`, 'must be above 0 and at most 168 hours');

    const g = gateOf(a);
    if (a.gate && g) {
      if (!(g.min_cost_ratio_bps > 0)) add(`${p}.gate.minCostRatio`, 'must be above 0');
      if (!(g.max_evidence_age > 0) || g.max_evidence_age > MAX_WINDOW_SECS) add(`${p}.gate.maxEvidenceAgeMins`, 'must be above 0 and at most 7 days');
      if (b.up && !(a.gate.tightUpPctPerHour > 0)) add(`${p}.gate.tightUpPctPerHour`, 'must be above 0');
      if (b.down && !(a.gate.tightDownPctPerHour > 0)) add(`${p}.gate.tightDownPctPerHour`, 'must be above 0');
      if (b.up && g.tight_up_bps_per_hour > pol.up_bps_per_hour) add(`${p}.gate.tightUpPctPerHour`, 'is looser than the policy, so it would never apply');
      if (b.down && g.tight_down_bps_per_hour > pol.down_bps_per_hour) add(`${p}.gate.tightDownPctPerHour`, 'is looser than the policy, so it would never apply');
    }
  });
  return out;
}

export function assetKey(a: AssetId): string {
  return a.kind === 'Stellar' ? `Stellar:${a.address.trim()}` : `Other:${a.symbol.trim()}`;
}

// ------------------------------------------------------------------ the calls

/** One admin call, in the contract's own argument names and JSON shapes. */
export type Call =
  | { method: 'set_sources'; asset: AssetId; feeds: SourceInput[] }
  | { method: 'set_policy'; asset: AssetId; policy: Policy }
  | { method: 'set_gate'; asset: AssetId; gate: Gate }
  | { method: 'seed_anchor'; asset: AssetId }
  | { method: 'set_keeper'; keeper: string };

/**
 * The order matters: `set_policy` before `seed_anchor` (an asset with a policy and no anchor
 * quotes nothing, so seeding last closes that gap), and the keeper last, once there is
 * something to keep.
 */
export function plan(c: OracleInput): Call[] {
  const calls: Call[] = [];
  for (const a of c.assets) {
    calls.push({ method: 'set_sources', asset: a.asset, feeds: a.sources });
    calls.push({ method: 'set_policy', asset: a.asset, policy: policyOf(a) });
    const g = gateOf(a);
    if (g) calls.push({ method: 'set_gate', asset: a.asset, gate: g });
    calls.push({ method: 'seed_anchor', asset: a.asset });
  }
  if (c.keeper.trim() !== '') calls.push({ method: 'set_keeper', keeper: c.keeper.trim() });
  return calls;
}

export function callLabel(call: Call): string {
  const who = 'asset' in call ? ` ${assetLabel(call.asset)}` : '';
  return `${call.method}${who}`;
}

export function assetLabel(a: AssetId): string {
  if (a.kind === 'Other') return a.symbol;
  return assetName(a.address) ?? (a.address ? `${a.address.slice(0, 5)}…${a.address.slice(-4)}` : '');
}

// ------------------------------------------------------------------ CLI

/** The asset as the `stellar` CLI's JSON argument. */
function assetJson(a: AssetId): string {
  return a.kind === 'Stellar' ? JSON.stringify({ Stellar: a.address.trim() }) : JSON.stringify({ Other: a.symbol.trim() });
}

/** Struct fields in the order the CLI prints them: alphabetical, as Soroban stores them. */
function structJson(o: object): string {
  const sorted = Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  return JSON.stringify(sorted);
}

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export function callArgs(call: Call): string[] {
  switch (call.method) {
    case 'set_sources':
      return ['--asset', q(assetJson(call.asset)), '--feeds', q(JSON.stringify(call.feeds.map((f) => [f.oracle.trim(), JSON.parse(assetJson(f.asset))])))];
    case 'set_policy':
      return ['--asset', q(assetJson(call.asset)), '--policy', q(structJson(call.policy))];
    case 'set_gate':
      return ['--asset', q(assetJson(call.asset)), '--gate', q(structJson(call.gate))];
    case 'seed_anchor':
      return ['--asset', q(assetJson(call.asset))];
    case 'set_keeper':
      return ['--keeper', call.keeper];
  }
}

export interface CliOptions {
  /** A `stellar keys` identity or secret for the admin. */
  source: string;
  network: 'testnet';
  wasmHash: string;
  /** Configure this oracle instead of deploying one. */
  oracleId?: string;
}

/** The shell commands, in order. The first deploys unless `oracleId` is given. */
export function cliCommands(c: OracleInput, o: CliOptions): string[] {
  const id = o.oracleId?.trim() || '$ORACLE';
  const head = `--source ${o.source} --network ${o.network}`;
  const out: string[] = [];
  if (!o.oracleId?.trim()) {
    out.push(
      [
        `ORACLE=$(stellar contract deploy --wasm-hash ${o.wasmHash} ${head} --`,
        `--admin ${c.admin.trim()}`,
        `--base ${q(assetJson(c.base))}`,
        `--decimals ${c.decimals}`,
        `--resolution ${c.resolution}`,
        `--max_age ${c.maxAge}`,
        `--min_sources ${c.minSources})`,
      ].join(' \\\n  '),
    );
  }
  for (const call of plan(c)) {
    out.push([`stellar contract invoke --id ${id} ${head} --`, `${call.method} ${callArgs(call).join(' ')}`].join(' \\\n  '));
  }
  return out;
}

// ------------------------------------------------------------------ defaults

/** The demo oracle's own mock feeds: admin-settable, for testnet demos only. */
export const DEMO_MOCK_FEEDS = [
  'CBEQGH2Y7YQWP3P4UYTQVTEBJ6TE7EB4LA73XUOXJZLME2MGSLCYGJTP',
  'CABBBBRPUJLOQZLHBU5UUYNHXMZDURIY6I3Q44QYZSAHY6LOTEPD7QUE',
  'CCOW6QR5MUQ5TYK6PAJZDOWCXROLNXWEIUGGTZ42SQL47L7ESSPDZSFB',
];
export const TESTNET_XLM_SAC = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';

export function defaultAsset(): AssetInput {
  return {
    asset: { kind: 'Stellar', address: '' },
    sources: [
      { oracle: '', asset: { kind: 'Stellar', address: '' } },
      { oracle: '', asset: { kind: 'Stellar', address: '' } },
    ],
    role: 'collateral',
    upPctPerHour: 15,
    downPctPerHour: 15,
    windowHours: 24,
    gate: { tightUpPctPerHour: 1.5, tightDownPctPerHour: 1.5, minCostRatio: 10, maxEvidenceAgeMins: 60 },
  };
}

/** The testnet demo's setup: XLM from the three mock feeds, the fitted rates of contracts ADR 0005. */
export function demoAsset(): AssetInput {
  const xlm: AssetId = { kind: 'Stellar', address: TESTNET_XLM_SAC };
  return { ...defaultAsset(), asset: xlm, sources: DEMO_MOCK_FEEDS.map((oracle) => ({ oracle, asset: xlm })) };
}

export function defaultOracle(admin = ''): OracleInput {
  return {
    admin,
    base: { kind: 'Other', symbol: 'USD' },
    decimals: 7,
    resolution: 300,
    maxAge: 3600,
    minSources: 2,
    keeper: '',
    assets: [defaultAsset()],
  };
}
