/** What the operator flow needs from a wallet. Freighter is the one adapter today. */
export interface Wallet {
  name: string;
  address: string;
  /** The passphrase of the network the wallet is set to. */
  networkPassphrase: string;
  signTransaction(xdr: string, networkPassphrase: string): Promise<string>;
}

export const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015';

export class WalletError extends Error {}

function check<T extends { error?: { message?: string } | string }>(r: T, doing: string): T {
  if (r.error) {
    const msg = typeof r.error === 'string' ? r.error : (r.error.message ?? 'unknown error');
    throw new WalletError(`Freighter could not ${doing}: ${msg}`);
  }
  return r;
}

/** Asks Freighter for access. Loaded on demand so the public pages never ship a wallet library. */
export async function connectFreighter(): Promise<Wallet> {
  const api = await import('@stellar/freighter-api');
  const { isConnected } = await api.isConnected();
  if (!isConnected) {
    throw new WalletError('Freighter is not installed in this browser. Install it from freighter.app, or run the CLI commands instead.');
  }
  const { address } = check(await api.requestAccess(), 'share an address');
  if (!address) throw new WalletError('Freighter did not share an address.');
  const net = check(await api.getNetworkDetails(), 'say which network it is on');
  return {
    name: 'Freighter',
    address,
    networkPassphrase: net.networkPassphrase,
    async signTransaction(xdr, networkPassphrase) {
      const r = check(await api.signTransaction(xdr, { networkPassphrase, address }), 'sign the transaction');
      return r.signedTxXdr;
    },
  };
}
