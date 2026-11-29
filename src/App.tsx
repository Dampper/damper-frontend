import { lazy, Suspense, useEffect, useState } from 'react';
import { loadReport, type Loaded } from './data';
import { ago, dateTime } from './format';
import { href, useRoute } from './router';
import { useTheme } from './theme';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Hero } from './components/Hero';
import { GitHubIcon, Mark, ThemeIcon } from './components/icons';
import { MethodPage } from './components/MethodPage';
import { OracleStatusPage } from './components/OracleStatusPage';
import { PoolPage } from './components/PoolPage';
import { PoolsPage } from './components/PoolsPage';

/** The operator flow pulls in the Stellar SDK and a wallet library; nobody else should pay for them. */
const OperatorPage = lazy(() => import('./operator/OperatorPage'));

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Loaded };

const THEME_LABEL = { system: 'Theme: system', light: 'Theme: light', dark: 'Theme: dark' } as const;

export function App() {
  const route = useRoute();
  const [theme, cycleTheme] = useTheme();
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    const ctl = new AbortController();
    loadReport(ctl.signal).then(
      (data) => setState({ status: 'ready', data }),
      (e: Error) => {
        if (!ctl.signal.aborted) setState({ status: 'error', message: e.message });
      },
    );
    return () => ctl.abort();
  }, []);

  const current = route.page === 'method' || route.page === 'status' || route.page === 'operator' ? route.page : 'pools';

  return (
    <div className="shell">
      <header className="header">
        <div className="header-inner">
          <a className="brand" href={href.pools()}>
            <Mark />
            Damper
          </a>
          <nav className="nav" aria-label="Main">
            <a href={href.pools()} aria-current={current === 'pools' ? 'page' : undefined}>
              Pools
            </a>
            <a href={href.status()} aria-current={current === 'status' ? 'page' : undefined}>
              Oracle status
            </a>
            <a href={href.method()} aria-current={current === 'method' ? 'page' : undefined}>
              Method
            </a>
            <a href={href.operator()} aria-current={current === 'operator' ? 'page' : undefined}>
              Operator
            </a>
          </nav>
          <div className="header-actions">
            <a className="icon-btn lg" href="https://github.com/Dampper" aria-label="Damper on GitHub" title="Damper on GitHub">
              <GitHubIcon />
            </a>
            <button type="button" className="icon-btn lg" onClick={cycleTheme} aria-label={THEME_LABEL[theme]} title={THEME_LABEL[theme]}>
              <ThemeIcon theme={theme} />
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        <ErrorBoundary key={route.page === 'pool' ? `pool/${route.id}` : route.page}>
        {/* The hero needs no report, so it shows while the scan is still loading. */}
        {route.page === 'pools' && (
          <Hero onExplore={() => document.getElementById('pools')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
        )}
        {route.page === 'operator' ? (
          <Suspense
            fallback={
              <p className="state" role="status">
                Loading the operator tools…
              </p>
            }
          >
            <OperatorPage />
          </Suspense>
        ) : route.page === 'method' ? (
          <MethodPage />
        ) : route.page === 'status' ? (
          <OracleStatusPage />
        ) : state.status === 'loading' ? (
          <p className="state" role="status">
            Loading the latest scan…
          </p>
        ) : state.status === 'error' ? (
          <div className="state" role="alert">
            <p>The scan report could not be loaded.</p>
            <p className="muted">{state.message}</p>
          </div>
        ) : (
          <>
            {state.data.source === 'snapshot' && (
              <div className="banner" role="status">
                Showing the scan bundled with this build, from {dateTime(state.data.report.scannedAt)}. The live report could
                not be reached{state.data.liveError ? ` (${state.data.liveError})` : ''}.
              </div>
            )}
            {route.page === 'pool' ? (
              (() => {
                const pool = state.data.report.pools.find((p) => p.id === route.id);
                return pool ? (
                  <PoolPage pool={pool} />
                ) : (
                  <div className="state">
                    <p>No pool with that address in this scan.</p>
                    <p>
                      <a href={href.pools()}>Back to all pools</a>
                    </p>
                  </div>
                );
              })()
            ) : (
              <PoolsPage report={state.data.report} />
            )}
          </>
        )}
        </ErrorBoundary>
      </main>

      <footer className="footer">
        <div className="footer-grid">
          <div className="footer-about">
            <a className="brand" href={href.pools()}>
              <Mark />
              Damper
            </a>
            <p>A manipulation-resistant price oracle for Blend lending pools on Stellar, and the tools that watch it.</p>
          </div>
          <div>
            <h2>Dashboard</h2>
            <ul>
              <li>
                <a href={href.pools()}>Pool risk</a>
              </li>
              <li>
                <a href={href.status()}>Oracle status</a>
              </li>
              <li>
                <a href={href.method()}>Method and glossary</a>
              </li>
              <li>
                <a href={href.operator()}>Set up an oracle</a>
              </li>
            </ul>
          </div>
          <div>
            <h2>Source</h2>
            <ul>
              <li>
                <a href="https://github.com/Dampper/damper-contracts">damper-contracts</a>
              </li>
              <li>
                <a href="https://github.com/Dampper/damper-backend">damper-backend</a>
              </li>
              <li>
                <a href="https://github.com/Dampper/damper-frontend">damper-frontend</a>
              </li>
            </ul>
          </div>
          <div>
            <h2>Contribute</h2>
            <ul>
              <li>
                <a href="https://github.com/Dampper/.github/blob/main/CONTRIBUTING.md">Contributing guide</a>
              </li>
              <li>
                <a href="https://github.com/Dampper/damper-frontend/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22">Good first issues</a>
              </li>
              <li>
                <a href="https://github.com/Dampper/.github/blob/main/SECURITY.md">Report a vulnerability</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-base">
          {state.status === 'ready' && (
            <p>
              Scanned {ago(state.data.report.scannedAt)} ({dateTime(state.data.report.scannedAt)}), ledger{' '}
              <span className="num">{state.data.report.ledger.toLocaleString('en-US')}</span> ·{' '}
              {state.data.source === 'live' ? 'live report' : 'bundled snapshot'}
            </p>
          )}
          <p>Damper is unaudited and these figures are estimates from public data, not advice. Apache-2.0.</p>
        </div>
      </footer>
    </div>
  );
}
