/**
 * Builds, simulates, has the wallet sign, and submits the operator's calls. Imports the
 * Stellar SDK, so only the operator page loads it.
 */
import {
  Address,
  BASE_FEE,
  Contract,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
  type Transaction,
} from '@stellar/stellar-sdk';
import type { AssetId, Call, Gate, OracleInput, Policy } from './config';
import { TESTNET_PASSPHRASE, type Wallet } from './wallet';

export const TESTNET_RPC = 'https://soroban-testnet.stellar.org';

// ------------------------------------------------------------------ ScVal

export function assetScVal(a: AssetId): xdr.ScVal {
  return a.kind === 'Stellar'
    ? xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Stellar'), new Address(a.address.trim()).toScVal()])
    : xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Other'), xdr.ScVal.scvSymbol(a.symbol.trim())]);
}

const u32 = (n: number) => nativeToScVal(n, { type: 'u32' });
const u64 = (n: number) => nativeToScVal(BigInt(n), { type: 'u64' });

/** A `#[contracttype]` struct: a map keyed by field name, sorted, as Soroban requires. */
function struct(fields: Record<string, xdr.ScVal>): xdr.ScVal {
  return xdr.ScVal.scvMap(
    Object.keys(fields)
      .sort()
      .map((k) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: fields[k]! })),
  );
}

export function policyScVal(p: Policy): xdr.ScVal {
  return struct({ down_bps_per_hour: u32(p.down_bps_per_hour), up_bps_per_hour: u32(p.up_bps_per_hour), window_secs: u64(p.window_secs) });
}

export function gateScVal(g: Gate): xdr.ScVal {
  return struct({
    max_evidence_age: u64(g.max_evidence_age),
    min_cost_ratio_bps: u32(g.min_cost_ratio_bps),
    tight_down_bps_per_hour: u32(g.tight_down_bps_per_hour),
    tight_up_bps_per_hour: u32(g.tight_up_bps_per_hour),
  });
}

export function callScArgs(call: Call): xdr.ScVal[] {
  switch (call.method) {
    case 'set_sources':
      return [
        assetScVal(call.asset),
        xdr.ScVal.scvVec(call.feeds.map((f) => xdr.ScVal.scvVec([new Address(f.oracle.trim()).toScVal(), assetScVal(f.asset)]))),
      ];
    case 'set_policy':
      return [assetScVal(call.asset), policyScVal(call.policy)];
    case 'set_gate':
      return [assetScVal(call.asset), gateScVal(call.gate)];
    case 'seed_anchor':
      return [assetScVal(call.asset)];
    case 'set_keeper':
      return [new Address(call.keeper).toScVal()];
  }
}

export function constructorScArgs(c: OracleInput): xdr.ScVal[] {
  return [new Address(c.admin.trim()).toScVal(), assetScVal(c.base), u32(c.decimals), u32(c.resolution), u64(c.maxAge), u32(c.minSources)];
}

// ------------------------------------------------------------------ errors

const ORACLE_ERRORS: Record<number, string> = {
  1: 'the configuration is invalid (InvalidConfig)',
  2: 'too many sources (TooManySources)',
  3: 'no sources given (NoSources)',
  4: 'an upstream feed reports decimals out of range (DecimalsOutOfRange)',
  5: 'the policy is invalid (InvalidPolicy)',
  6: 'too few upstream feeds have a fresh price, so there is nothing to seed the anchor from (NoPrice)',
  7: 'the asset has no policy (NoPolicy)',
  8: 'the gate is invalid (InvalidGate)',
  9: 'the evidence is invalid (InvalidEvidence)',
};

/** Turns `Error(Contract, #6)` and friends into something a person can act on. */
export function explain(raw: string): string {
  const m = /Error\(Contract, #(\d+)\)/.exec(raw);
  if (m && ORACLE_ERRORS[Number(m[1])]) return `The oracle refused: ${ORACLE_ERRORS[Number(m[1])]}.`;
  if (/Error\(Auth, InvalidAction\)|require_auth|not authorized/i.test(raw)) return 'The connected account is not this oracle’s admin.';
  if (/MissingValue|non-existent contract|Error\(Storage, MissingValue\)/i.test(raw)) return 'A contract address does not exist on this network.';
  const firstLine = raw.split('\n')[0] ?? raw;
  return firstLine.length > 240 ? `${firstLine.slice(0, 240)}…` : firstLine;
}

// ------------------------------------------------------------------ submit

export interface Sent {
  hash: string;
  returnValue: unknown;
}

export interface ChainDeps {
  server: Pick<rpc.Server, 'getAccount' | 'simulateTransaction' | 'sendTransaction' | 'pollTransaction'>;
  passphrase: string;
}

export function testnet(): ChainDeps {
  return { server: new rpc.Server(TESTNET_RPC), passphrase: TESTNET_PASSPHRASE };
}

/** Refuses anything but testnet: the oracle is unaudited. */
export function assertTestnet(wallet: Wallet, deps: ChainDeps): void {
  if (deps.passphrase !== TESTNET_PASSPHRASE) throw new Error('This page only sends transactions on testnet.');
  if (wallet.networkPassphrase !== TESTNET_PASSPHRASE) {
    throw new Error(`${wallet.name} is set to another network. Switch it to Testnet and connect again.`);
  }
}

async function submit(wallet: Wallet, deps: ChainDeps, op: xdr.Operation): Promise<Sent> {
  assertTestnet(wallet, deps);
  const account = await deps.server.getAccount(wallet.address);
  const built = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: deps.passphrase }).addOperation(op).setTimeout(180).build();

  const sim = await deps.server.simulateTransaction(built);
  if (rpc.Api.isSimulationError(sim)) throw new Error(explain(sim.error));
  const prepared = rpc.assembleTransaction(built, sim).build();

  const signed = TransactionBuilder.fromXDR(await wallet.signTransaction(prepared.toXDR(), deps.passphrase), deps.passphrase) as Transaction;
  const sent = await deps.server.sendTransaction(signed);
  if (sent.status === 'ERROR') throw new Error(`The network rejected the transaction${sent.errorResult ? ` (${sent.errorResult.toXDR('base64')})` : ''}.`);
  const final = await deps.server.pollTransaction(sent.hash, { attempts: 40 });
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction ${sent.hash} ended ${final.status}.`);
  return { hash: sent.hash, returnValue: final.returnValue ? scValToNative(final.returnValue) : undefined };
}

/** Deploys a contract from an installed wasm, with constructor arguments. Resolves to its address. */
export async function deployContract(wallet: Wallet, deps: ChainDeps, wasmHash: string, constructorArgs: xdr.ScVal[]): Promise<Sent & { contractId: string }> {
  const salt = new Uint8Array(32);
  crypto.getRandomValues(salt);
  const op = Operation.createCustomContract({ address: new Address(wallet.address), wasmHash: hexBytes(wasmHash), salt, constructorArgs });
  const sent = await submit(wallet, deps, op);
  const contractId = String(sent.returnValue);
  if (!contractId.startsWith('C')) throw new Error('The deploy returned no contract address.');
  return { ...sent, contractId };
}

export function deployOracle(wallet: Wallet, deps: ChainDeps, c: OracleInput, wasmHash: string) {
  return deployContract(wallet, deps, wasmHash, constructorScArgs(c));
}

export function callContract(wallet: Wallet, deps: ChainDeps, contractId: string, method: string, args: xdr.ScVal[]): Promise<Sent> {
  return submit(wallet, deps, new Contract(contractId).call(method, ...args));
}

export function invoke(wallet: Wallet, deps: ChainDeps, oracleId: string, call: Call): Promise<Sent> {
  return callContract(wallet, deps, oracleId, call.method, callScArgs(call));
}

function hexBytes(hex: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('The wasm hash must be 64 hexadecimal characters.');
  return Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16)));
}
