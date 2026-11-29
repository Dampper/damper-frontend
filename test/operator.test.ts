import { Keypair, scValToNative } from '@stellar/stellar-sdk';
import { describe, expect, it, vi } from 'vitest';
import { assertTestnet, assetScVal, callScArgs, constructorScArgs, deployOracle, explain, gateScVal, policyScVal, type ChainDeps } from '../src/operator/chain';
import {
  cliCommands,
  defaultAsset,
  defaultOracle,
  demoAsset,
  gateOf,
  plan,
  policyOf,
  TESTNET_WASM_HASH,
  TESTNET_XLM_SAC,
  UNBOUNDED,
  validate,
  type OracleInput,
} from '../src/operator/config';
import { previewAsset } from '../src/operator/preview';
import { POOL_LIQUIDITY_USD } from '../src/replay';
import { TESTNET_PASSPHRASE, type Wallet } from '../src/operator/wallet';

const ADMIN = 'GB5I3477E4BBHZZZUPLASIQL3Q24WXNNEHQOBTBQGBXXE7H67TY3KLWW';
const FEEDS = ['CBZSLHVAYIBRYRHDINYNVOO7BYYJWTIKUPCQ23WVG7AW2UQEFELBFFW3', 'CBKG3JPCR2Y3KI7POLHLFSJAKU6257XEWD3R3RWDYIG5SBMPGQXGPQLP'];
const xlm = { kind: 'Stellar' as const, address: TESTNET_XLM_SAC };

function ready(): OracleInput {
  const c = defaultOracle(ADMIN);
  c.keeper = ADMIN;
  c.assets = [{ ...defaultAsset(), asset: xlm, sources: FEEDS.map((oracle) => ({ oracle, asset: xlm })) }];
  return c;
}
const fields = (c: OracleInput) => validate(c).map((p) => p.field);

describe('validate mirrors the contract', () => {
  it('accepts a complete configuration', () => {
    expect(validate(ready())).toEqual([]);
  });

  it('rejects what the constructor rejects', () => {
    expect(fields({ ...ready(), decimals: 19 })).toContain('decimals');
    expect(fields({ ...ready(), resolution: 0 })).toContain('resolution');
    expect(fields({ ...ready(), maxAge: 0 })).toContain('maxAge');
    expect(fields({ ...ready(), minSources: 0 })).toContain('minSources');
    expect(fields({ ...ready(), minSources: 8 })).toContain('minSources');
    expect(fields({ ...ready(), admin: 'nope' })).toContain('admin');
    expect(fields({ ...ready(), base: { kind: 'Other', symbol: 'has space' } })).toContain('base');
  });

  it('rejects what set_sources rejects: fewer feeds than the quorum, or more than seven', () => {
    const c = ready();
    c.minSources = 3;
    expect(fields(c)).toContain('assets.0.sources');
    const many = ready();
    many.assets[0]!.sources = Array.from({ length: 8 }, () => ({ oracle: FEEDS[0]!, asset: xlm }));
    expect(fields(many)).toContain('assets.0.sources');
  });

  it('rejects what set_policy and set_gate reject', () => {
    const c = ready();
    c.assets[0]!.windowHours = 169;
    c.assets[0]!.gate!.minCostRatio = 0;
    c.assets[0]!.gate!.maxEvidenceAgeMins = 0;
    expect(fields(c)).toEqual(expect.arrayContaining(['assets.0.windowHours', 'assets.0.gate.minCostRatio', 'assets.0.gate.maxEvidenceAgeMins']));
  });

  it('flags a duplicate asset and a tight rate looser than the policy', () => {
    const c = ready();
    c.assets.push(c.assets[0]!);
    c.assets[0]!.gate!.tightUpPctPerHour = 20;
    expect(fields(c)).toEqual(expect.arrayContaining(['assets.1.asset', 'assets.0.gate.tightUpPctPerHour']));
  });
});

describe('policy and gate follow the role', () => {
  it('leaves the free direction UNBOUNDED, in the policy and the gate alike', () => {
    const a = defaultAsset();
    expect(policyOf({ ...a, role: 'collateral' })).toEqual({ up_bps_per_hour: 1500, down_bps_per_hour: UNBOUNDED, window_secs: 86_400 });
    expect(policyOf({ ...a, role: 'debt' })).toEqual({ up_bps_per_hour: UNBOUNDED, down_bps_per_hour: 1500, window_secs: 86_400 });
    expect(gateOf({ ...a, role: 'debt' })).toEqual({ max_evidence_age: 3600, min_cost_ratio_bps: 100_000, tight_down_bps_per_hour: 150, tight_up_bps_per_hour: UNBOUNDED });
    expect(gateOf({ ...a, gate: undefined })).toBeUndefined();
  });
});

describe('plan', () => {
  it('sets sources and policy before seeding, gates in between, and the keeper last', () => {
    expect(plan(ready()).map((c) => c.method)).toEqual(['set_sources', 'set_policy', 'set_gate', 'seed_anchor', 'set_keeper']);
    expect(plan({ ...ready(), keeper: '' }).map((c) => c.method)).not.toContain('set_keeper');
  });
});

describe('cliCommands', () => {
  // These exact commands were run verbatim against testnet and configured a working oracle.
  it('deploys from the installed wasm, then configures it, in the CLI’s own argument shapes', () => {
    const cmds = cliCommands(ready(), { source: 'admin', network: 'testnet', wasmHash: TESTNET_WASM_HASH });
    expect(cmds).toHaveLength(6);
    expect(cmds[0]).toBe(
      [
        `ORACLE=$(stellar contract deploy --wasm-hash ${TESTNET_WASM_HASH} --source admin --network testnet --`,
        `--admin ${ADMIN}`,
        `--base '{"Other":"USD"}'`,
        '--decimals 7',
        '--resolution 300',
        '--max_age 3600',
        '--min_sources 2)',
      ].join(' \\\n  '),
    );
    expect(cmds[1]).toContain(`set_sources --asset '{"Stellar":"${TESTNET_XLM_SAC}"}' --feeds '[["${FEEDS[0]}",{"Stellar":"${TESTNET_XLM_SAC}"}],["${FEEDS[1]}",{"Stellar":"${TESTNET_XLM_SAC}"}]]'`);
    expect(cmds[2]).toContain(`--policy '{"down_bps_per_hour":4294967295,"up_bps_per_hour":1500,"window_secs":86400}'`);
    expect(cmds[3]).toContain(`--gate '{"max_evidence_age":3600,"min_cost_ratio_bps":100000,"tight_down_bps_per_hour":4294967295,"tight_up_bps_per_hour":150}'`);
    expect(cmds[5]).toContain(`set_keeper --keeper ${ADMIN}`);
    expect(cmds.slice(1).every((c) => c.startsWith('stellar contract invoke --id $ORACLE '))).toBe(true);
  });

  it('configures an existing oracle without deploying', () => {
    const cmds = cliCommands(ready(), { source: 'admin', network: 'testnet', wasmHash: TESTNET_WASM_HASH, oracleId: FEEDS[0] });
    expect(cmds).toHaveLength(5);
    expect(cmds.every((c) => c.startsWith(`stellar contract invoke --id ${FEEDS[0]} `))).toBe(true);
  });

  it('quotes a symbol safely for the shell', () => {
    const c = ready();
    c.base = { kind: 'Other', symbol: 'USD' };
    expect(cliCommands(c, { source: 'admin', network: 'testnet', wasmHash: TESTNET_WASM_HASH })[0]).toContain(`--base '{"Other":"USD"}'`);
  });
});

describe('ScVal encoding', () => {
  it('encodes structs as maps with sorted keys and the contract’s integer widths', () => {
    // scValToNative keeps the map's entry order, so key order shows the encoding is sorted;
    // a bigint marks a u64, a number a u32.
    const p = policyScVal(policyOf(defaultAsset()));
    expect(Object.keys(scValToNative(p))).toEqual(['down_bps_per_hour', 'up_bps_per_hour', 'window_secs']);
    expect(scValToNative(p)).toEqual({ down_bps_per_hour: UNBOUNDED, up_bps_per_hour: 1500, window_secs: 86_400n });
    const g = gateScVal(gateOf(defaultAsset())!);
    expect(Object.keys(scValToNative(g))).toEqual(['max_evidence_age', 'min_cost_ratio_bps', 'tight_down_bps_per_hour', 'tight_up_bps_per_hour']);
    expect(scValToNative(g)).toEqual({ max_evidence_age: 3600n, min_cost_ratio_bps: 100_000, tight_down_bps_per_hour: UNBOUNDED, tight_up_bps_per_hour: 150 });
  });

  it('encodes SEP-40 assets and feed tuples the way the contract decodes them', () => {
    expect(scValToNative(assetScVal(xlm))).toEqual(['Stellar', TESTNET_XLM_SAC]);
    expect(scValToNative(assetScVal({ kind: 'Other', symbol: 'USD' }))).toEqual(['Other', 'USD']);
    const [asset, feeds] = callScArgs(plan(ready())[0]!);
    expect(scValToNative(asset!)).toEqual(['Stellar', TESTNET_XLM_SAC]);
    expect(scValToNative(feeds!)).toEqual(FEEDS.map((f) => [f, ['Stellar', TESTNET_XLM_SAC]]));
  });

  it('passes constructor arguments in order with u64 for max_age', () => {
    const args = constructorScArgs(ready());
    expect(args.map((a) => (a as unknown as { type: string }).type)).toEqual(['scvAddress', 'scvVec', 'scvU32', 'scvU32', 'scvU64', 'scvU32']);
  });
});

describe('errors and network guard', () => {
  it('explains contract errors in words', () => {
    expect(explain('HostError: Error(Contract, #6)\n...')).toMatch(/nothing to seed the anchor/);
    expect(explain('Error(Auth, InvalidAction)')).toMatch(/not this oracle’s admin/);
  });

  const wallet = (passphrase: string): Wallet => ({
    name: 'Test',
    address: Keypair.random().publicKey(),
    networkPassphrase: passphrase,
    signTransaction: vi.fn(),
  });
  const server = { getAccount: vi.fn(), simulateTransaction: vi.fn(), sendTransaction: vi.fn(), pollTransaction: vi.fn() };

  it('never builds a transaction for a wallet on another network', async () => {
    const deps: ChainDeps = { server: server as never, passphrase: TESTNET_PASSPHRASE };
    await expect(deployOracle(wallet('Public Global Stellar Network ; September 2015'), deps, ready(), TESTNET_WASM_HASH)).rejects.toThrow(/Switch it to Testnet/);
    expect(server.getAccount).not.toHaveBeenCalled();
    expect(() => assertTestnet(wallet(TESTNET_PASSPHRASE), { server: server as never, passphrase: 'other' })).toThrow(/only sends transactions on testnet/);
  });
});

describe('previewAsset', () => {
  it('reproduces the replay for the replay’s own 5%/h policy', () => {
    const p = previewAsset({ ...demoAsset(), upPctPerHour: 5, gate: undefined });
    expect(p.bounded).toBe(true);
    expect(p.worstBorrowable).toBeGreaterThan(340_000);
    expect(p.worstBorrowable).toBeLessThan(400_000);
    expect(p.stopsDrain).toBe(true);
  });

  it('shows the gate’s tight rate holding a pump to less', () => {
    const p = previewAsset(demoAsset());
    expect(p.tightWorstBorrowable).toBeLessThan(p.worstBorrowable);
  });

  it('says a borrowed-only policy does not bound a pump, and a reckless rate does not stop the drain', () => {
    expect(previewAsset({ ...demoAsset(), role: 'debt' })).toMatchObject({ bounded: false, stopsDrain: false });
    const loose = previewAsset({ ...demoAsset(), upPctPerHour: 2000, gate: undefined });
    expect(loose.worstBorrowable).toBe(POOL_LIQUIDITY_USD);
    expect(loose.stopsDrain).toBe(false);
  });
});
