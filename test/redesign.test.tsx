import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { clampBand } from '../src/components/ClampGauge';
import { Hero } from '../src/components/Hero';
import { OracleStatusPage } from '../src/components/OracleStatusPage';
import { mapDots } from '../src/components/RiskMap';
import { plotRows } from '../src/derive';
import { duration } from '../src/format';
import { UNBOUNDED } from '../src/oracleDerive';
import { parseReport } from '../src/report';

const report = parseReport(JSON.parse(readFileSync('public/data/latest.json', 'utf8')));
const statusJson = JSON.parse(readFileSync('public/data/oracle-status.json', 'utf8'));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('clampBand', () => {
  const rate = { upBpsPerHour: 1500, downBpsPerHour: UNBOUNDED, windowSecs: 86_400 };

  it('widens the ceiling at the policy rate and leaves an unbounded direction open', () => {
    const band = clampBand(1.06, rate, 3600);
    expect(band.hi).toBeCloseTo(1.06 * 1.15, 10);
    expect(band.lo).toBeUndefined();
  });

  it('stops widening at the window', () => {
    expect(clampBand(1.06, rate, 30 * 86_400).hi).toBeCloseTo(clampBand(1.06, rate, 86_400).hi!, 10);
  });

  it('never puts the floor below zero', () => {
    const band = clampBand(1, { upBpsPerHour: UNBOUNDED, downBpsPerHour: 50_000, windowSecs: 86_400 }, 86_400);
    expect(band.hi).toBeUndefined();
    expect(band.lo).toBe(0);
  });
});

describe('mapDots', () => {
  it('has one mark per plottable reserve side, from every pool', () => {
    const expected = report.pools.flatMap((p) => [...plotRows(p, 'collateral'), ...plotRows(p, 'debt')].filter((r) => r.plottable));
    const dots = mapDots(report);
    expect(dots).toHaveLength(expected.length);
    expect(dots.length).toBeGreaterThan(0);
    expect(dots.every((d) => d.side.costUsd! > 0 && d.side.exposureUsd > 0)).toBe(true);
    expect(new Set(dots.map((d) => d.key)).size).toBe(dots.length);
  });
});

describe('Hero', () => {
  it('states the incident and the replay figures the chart is built from', () => {
    render(<Hero onExplore={() => undefined} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/bad price/);
    expect(screen.getByText('$10.2M')).toBeTruthy();
    expect(screen.getByText('$1.0644')).toBeTruthy();
    expect(screen.getByText('$350k')).toBeTruthy();
  });
});

describe('home page', () => {
  it('shows the hero while the scan report is still loading', () => {
    window.location.hash = '';
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/bad price/);
    expect(screen.getByText(/Loading the latest scan/)).toBeTruthy();
  });
});

describe('duration', () => {
  it('reads as a length of time', () => {
    expect(duration(45)).toBe('45 s');
    expect(duration(18 * 60)).toBe('18 min');
    expect(duration(5 * 3600)).toBe('5 h');
    expect(duration(5 * 86_400)).toBe('5 days');
  });
});

describe('evidence verdicts on the status page', () => {
  function serve(status: unknown) {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(status), { status: 200 })));
  }

  it('keeps the policy rate while evidence is fresh and clears the bar', async () => {
    serve(statusJson);
    render(<OracleStatusPage />);
    await screen.findByRole('heading', { name: 'Oracle status' });
    expect(screen.getAllByText('uneconomic: policy rate')).toHaveLength(2);
    expect(screen.getByText(/Clamp holding the price back/)).toBeTruthy();
  });

  it('says the tight rate applies once the evidence is older than the gate allows', async () => {
    const asset = statusJson.assets[0];
    const stale = { ...statusJson, at: asset.evidence.timestamp + asset.gate.maxEvidenceAge + 1 };
    serve(stale);
    render(<OracleStatusPage />);
    await screen.findByRole('heading', { name: 'Oracle status' });
    expect(screen.getAllByText('stale: tight rate')).toHaveLength(2);
    expect(screen.queryByText('uneconomic: policy rate')).toBeNull();
  });

  it('names a known asset instead of showing only its contract', async () => {
    serve(statusJson);
    render(<OracleStatusPage />);
    expect(await screen.findByRole('heading', { name: 'XLM' })).toBeTruthy();
  });
});
