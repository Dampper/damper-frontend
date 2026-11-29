import { useMemo, useState } from 'react';
import { CopyIcon, ExternalIcon } from '../components/icons';
import { shortId } from '../format';
import { callLabel, cliCommands, isContract, plan, TESTNET_WASM_HASH, type Call, type OracleInput, type Problem } from './config';
import { TESTNET_PASSPHRASE, type Wallet } from './wallet';

type StepState = { state: 'idle' | 'pending' | 'done' | 'error'; hash?: string; error?: string };

const EXPERT = 'https://stellar.expert/explorer/testnet';

const CALL_NOTE: Record<Call['method'], string> = {
  set_sources: 'Stores the upstream feeds and reads each one’s decimals.',
  set_policy: 'Sets the clamp. The asset quotes nothing until its anchor is seeded.',
  set_gate: 'Ties the clamp rate to the keeper’s market evidence.',
  seed_anchor: 'Sets the anchor to the current median. Run it while the market is calm: it is the one moment the clamp trusts the feeds outright.',
  set_keeper: 'Hands poking and evidence over to the keeper address.',
};

export function stepKey(call: Call | 'deploy', i: number): string {
  return call === 'deploy' ? 'deploy' : `${i}:${JSON.stringify(call)}`;
}

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="ghost"
      onClick={() =>
        navigator.clipboard?.writeText(text).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          },
          () => undefined,
        )
      }
    >
      <CopyIcon /> {done ? 'Copied' : 'Copy all'}
    </button>
  );
}

export function RunPanel({ config, problems, onUseAdmin }: { config: OracleInput; problems: Problem[]; onUseAdmin: (address: string) => void }) {
  const [tab, setTab] = useState<'wallet' | 'cli'>('wallet');
  const [source, setSource] = useState('admin');
  const [existing, setExisting] = useState('');
  const [wallet, setWallet] = useState<Wallet | undefined>();
  const [connectError, setConnectError] = useState<string | undefined>();
  const [connecting, setConnecting] = useState(false);
  const [deployed, setDeployed] = useState<string | undefined>();
  const [steps, setSteps] = useState<Record<string, StepState>>({});
  const [running, setRunning] = useState(false);

  const ready = problems.length === 0;
  const calls = useMemo(() => plan(config), [config]);
  const oracleId = existing.trim() || deployed;
  const commands = useMemo(
    () => (ready ? cliCommands(config, { source: source.trim() || 'admin', network: 'testnet', wasmHash: TESTNET_WASM_HASH, oracleId: existing.trim() || undefined }) : []),
    [config, ready, source, existing],
  );

  const onTestnet = wallet?.networkPassphrase === TESTNET_PASSPHRASE;
  const isAdmin = !!wallet && wallet.address === config.admin.trim();
  const existingBad = existing.trim() !== '' && !isContract(existing);

  const connect = async () => {
    setConnecting(true);
    setConnectError(undefined);
    try {
      const { connectFreighter } = await import('./wallet');
      setWallet(await connectFreighter());
    } catch (e) {
      setConnectError((e as Error).message);
    } finally {
      setConnecting(false);
    }
  };

  const set = (key: string, s: StepState) => setSteps((prev) => ({ ...prev, [key]: s }));

  /** Sends one step. Resolves to the oracle id to use next, or undefined when it failed. */
  const runStep = async (key: string, call: Call | 'deploy', id: string | undefined): Promise<string | undefined> => {
    if (!wallet) return undefined;
    set(key, { state: 'pending' });
    try {
      const chain = await import('./chain');
      const deps = chain.testnet();
      if (call === 'deploy') {
        const d = await chain.deployOracle(wallet, deps, config, TESTNET_WASM_HASH);
        setDeployed(d.contractId);
        set(key, { state: 'done', hash: d.hash });
        return d.contractId;
      }
      const s = await chain.invoke(wallet, deps, id!, call);
      set(key, { state: 'done', hash: s.hash });
      return id;
    } catch (e) {
      set(key, { state: 'error', error: (e as Error).message });
      return undefined;
    }
  };

  const allSteps: { key: string; call: Call | 'deploy'; label: string; note: string }[] = [
    ...(existing.trim()
      ? []
      : [{ key: 'deploy', call: 'deploy' as const, label: 'Deploy the oracle', note: 'Creates a new guarded oracle from the build the testnet demo runs, with your admin, base and quorum. The wallet pays the fee.' }]),
    ...calls.map((c, i) => ({ key: stepKey(c, i), call: c, label: callLabel(c), note: CALL_NOTE[c.method] })),
  ];
  const nextIndex = allSteps.findIndex((s) => steps[s.key]?.state !== 'done');
  const canSend = ready && !!wallet && onTestnet && isAdmin && !existingBad && !running;

  const runAll = async () => {
    setRunning(true);
    let id = oracleId;
    for (let i = Math.max(0, nextIndex); i < allSteps.length; i++) {
      const s = allSteps[i]!;
      if (s.call !== 'deploy' && !id) break;
      const next = await runStep(s.key, s.call, id);
      if (!next) break;
      id = next;
    }
    setRunning(false);
  };

  return (
    <div className="run">
      <div className="segmented" role="group" aria-label="How to run it">
        <button type="button" aria-pressed={tab === 'wallet'} onClick={() => setTab('wallet')}>
          Send with a wallet
        </button>
        <button type="button" aria-pressed={tab === 'cli'} onClick={() => setTab('cli')}>
          Stellar CLI commands
        </button>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="existing-oracle">Configure an existing oracle instead (optional)</label>
          <input
            id="existing-oracle"
            className="input mono"
            placeholder="C… leave empty to deploy a new one"
            value={existing}
            spellCheck={false}
            aria-invalid={existingBad || undefined}
            onChange={(e) => setExisting(e.target.value.trim())}
          />
          {existingBad && <p className="field-error">That is not a contract address.</p>}
        </div>
      </div>

      {!ready && (
        <div className="banner" role="status">
          Fix {problems.length === 1 ? 'the problem' : `the ${problems.length} problems`} marked above first:{' '}
          {problems
            .slice(0, 3)
            .map((p) => p.message)
            .join('; ')}
          {problems.length > 3 ? '; …' : ''}.
        </div>
      )}

      {tab === 'cli' ? (
        <div className="stack-sm">
          <div className="field-row">
            <div className="field">
              <label htmlFor="cli-source">Admin key, as a stellar CLI identity or secret</label>
              <input id="cli-source" className="input mono" value={source} spellCheck={false} onChange={(e) => setSource(e.target.value)} />
              <p className="field-hint">Create one with <code>stellar keys generate admin --network testnet --fund</code>. Its address must be the admin above.</p>
            </div>
          </div>
          {ready && (
            <>
              <div className="code-head">
                <span>{commands.length} commands, run in order</span>
                <Copy text={commands.join('\n\n')} />
              </div>
              <pre className="code" tabIndex={0} aria-label="Stellar CLI commands">
                {commands.join('\n\n')}
              </pre>
            </>
          )}
        </div>
      ) : (
        <div className="stack-sm">
          <div className="wallet-bar">
            {wallet ? (
              <>
                <span className="wallet-who">
                  <span className="status-dot" data-ok={onTestnet} aria-hidden="true" />
                  {wallet.name} · <span className="mono">{shortId(wallet.address)}</span> · {onTestnet ? 'Testnet' : 'not on Testnet'}
                </span>
                <button type="button" className="ghost" onClick={connect} disabled={connecting}>
                  Reconnect
                </button>
              </>
            ) : (
              <button type="button" className="button primary" onClick={connect} disabled={connecting}>
                {connecting ? 'Connecting…' : 'Connect Freighter'}
              </button>
            )}
          </div>
          {connectError && (
            <p className="field-error" role="alert">
              {connectError}
            </p>
          )}
          {wallet && !onTestnet && (
            <p className="field-error" role="alert">
              Switch Freighter to Testnet and reconnect. This page never sends to mainnet: the oracle is unaudited.
            </p>
          )}
          {wallet && onTestnet && !isAdmin && (
            <div className="banner" role="status">
              The admin is {config.admin.trim() ? <span className="mono">{shortId(config.admin.trim())}</span> : 'not set'}, but Freighter is signing as{' '}
              <span className="mono">{shortId(wallet.address)}</span>. Only the admin can configure the oracle.{' '}
              <button type="button" className="linkish" onClick={() => onUseAdmin(wallet.address)}>
                Make {shortId(wallet.address)} the admin
              </button>
            </div>
          )}

          <ol className="steps">
            {allSteps.map((s, i) => {
              const st = steps[s.key] ?? { state: 'idle' };
              const isNext = i === nextIndex;
              return (
                <li key={s.key} data-state={st.state}>
                  <div className="step-main">
                    <span className="step-n" aria-hidden="true">
                      {st.state === 'done' ? '✓' : i + 1}
                    </span>
                    <div>
                      <strong className="mono">{s.label}</strong>
                      <p className="muted">{s.note}</p>
                      {st.state === 'error' && (
                        <p className="field-error" role="alert">
                          {st.error}
                        </p>
                      )}
                      {st.hash && (
                        <a className="tx" href={`${EXPERT}/tx/${st.hash}`} target="_blank" rel="noreferrer noopener">
                          {shortId(st.hash)} <ExternalIcon />
                        </a>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ghost"
                    disabled={!canSend || !isNext || st.state === 'pending' || (s.call !== 'deploy' && !oracleId)}
                    onClick={async () => {
                      setRunning(true);
                      await runStep(s.key, s.call, oracleId);
                      setRunning(false);
                    }}
                  >
                    {st.state === 'pending' ? 'Sending…' : st.state === 'error' ? 'Retry' : st.state === 'done' ? 'Sent' : 'Sign and send'}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="run-foot" aria-live="polite">
            <button type="button" className="button primary" disabled={!canSend || nextIndex === -1} onClick={runAll}>
              {running ? 'Sending…' : nextIndex === -1 ? 'All done' : nextIndex <= 0 ? 'Sign and send everything' : 'Send the rest'}
            </button>
            {oracleId && (
              <span>
                Oracle{' '}
                <a className="mono" href={`${EXPERT}/contract/${oracleId}`} target="_blank" rel="noreferrer noopener">
                  {shortId(oracleId)}
                </a>
                {nextIndex === -1 && ' is configured. Point a keeper at it, then a Blend pool can use it as its oracle.'}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
