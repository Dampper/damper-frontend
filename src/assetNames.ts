/** Stellar Asset Contracts the status report names only by address. */
const KNOWN: Record<string, string> = {
  CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC: 'XLM', // native, testnet
  CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA: 'XLM', // native, mainnet
  CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75: 'USDC', // Circle, mainnet
};

/** `Stellar:C…` or a bare contract id, as its asset symbol when known. */
export function assetName(asset: string): string | undefined {
  return KNOWN[asset.replace(/^Stellar:/, '')];
}
