import { useState } from 'react';
import { shortId } from '../format';
import { CopyIcon, ExternalIcon } from './icons';

const EXPLORER = 'https://stellar.expert/explorer/public/contract/';

/** A contract or account id: shortened, copyable, and linked to the explorer. */
export function CopyId({ id, explorer = EXPLORER }: { id: string; explorer?: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="idpill">
      <span className="mono" title={id}>
        {shortId(id)}
      </span>
      <button
        type="button"
        className="icon-btn"
        aria-label={done ? 'Copied' : 'Copy'}
        title={done ? 'Copied' : 'Copy the full address'}
        onClick={() => {
          navigator.clipboard?.writeText(id).then(
            () => {
              setDone(true);
              setTimeout(() => setDone(false), 1500);
            },
            () => undefined,
          );
        }}
      >
        {done ? <span className="copied">Copied</span> : <CopyIcon />}
      </button>
      <a className="icon-btn" href={`${explorer}${id}`} target="_blank" rel="noreferrer noopener" aria-label="Explorer" title="Open in Stellar Expert">
        <ExternalIcon />
      </a>
    </span>
  );
}
