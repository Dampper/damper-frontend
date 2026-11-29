import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OperatorPage } from '../src/operator/OperatorPage';
import { TESTNET_PASSPHRASE } from '../src/operator/wallet';

const ADMIN = 'GB5I3477E4BBHZZZUPLASIQL3Q24WXNNEHQOBTBQGBXXE7H67TY3KLWW';
const OTHER = 'GDBQ3WGETQFRFTTVTQTRLU6KJAMGW7M6XHUWNFA5LOLKI6NUL2VGXZ7J';

const freighter = vi.hoisted(() => ({ installed: true, address: '', passphrase: '' }));
vi.mock('@stellar/freighter-api', () => ({
  isConnected: async () => ({ isConnected: freighter.installed }),
  requestAccess: async () => ({ address: freighter.address }),
  getNetworkDetails: async () => ({ network: 'TESTNET', networkUrl: '', networkPassphrase: freighter.passphrase }),
  signTransaction: async () => ({ signedTxXdr: '', signerAddress: freighter.address }),
}));

beforeEach(() => {
  window.localStorage.clear();
  Object.assign(freighter, { installed: true, address: ADMIN, passphrase: TESTNET_PASSPHRASE });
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

function fillReady() {
  fireEvent.change(screen.getByLabelText('Admin'), { target: { value: ADMIN } });
  fireEvent.click(screen.getByRole('button', { name: /Fill with the demo/ }));
}

describe('operator page', () => {
  it('lists what is missing before anything can be sent', () => {
    render(<OperatorPage />);
    expect(screen.getByRole('heading', { name: 'Set up a guarded oracle' })).toBeTruthy();
    expect(screen.getByText(/Fix the \d+ problems marked above/)).toBeTruthy();
    expect(screen.getByText(/Admin must be an account/)).toBeTruthy();
  });

  it('generates the CLI commands once the configuration is complete', () => {
    render(<OperatorPage />);
    fillReady();
    expect(screen.queryByText(/Fix the/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stellar CLI commands' }));
    const code = screen.getByLabelText('Stellar CLI commands').textContent!;
    expect(code).toContain('stellar contract deploy --wasm-hash');
    expect(code).toContain(`--admin ${ADMIN}`);
    expect(code).toContain('seed_anchor');
  });

  it('warns that a borrowed-only policy does not bound a pump', () => {
    render(<OperatorPage />);
    fillReady();
    fireEvent.change(screen.getByLabelText('How pools use it'), { target: { value: 'debt' } });
    expect(screen.getByText(/leaves rises unbounded/)).toBeTruthy();
  });

  it('keeps the draft across a reload', () => {
    render(<OperatorPage />);
    fillReady();
    cleanup();
    render(<OperatorPage />);
    expect((screen.getByLabelText('Admin') as HTMLInputElement).value).toBe(ADMIN);
  });

  it('says so when Freighter is not installed', async () => {
    freighter.installed = false;
    render(<OperatorPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect Freighter' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/not installed/);
  });

  it('refuses a wallet on another network', async () => {
    freighter.passphrase = 'Public Global Stellar Network ; September 2015';
    render(<OperatorPage />);
    fillReady();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Freighter' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Switch Freighter to Testnet/);
    expect((screen.getByRole('button', { name: /Sign and send everything/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers to make the connected account the admin, and only then enables sending', async () => {
    freighter.address = OTHER;
    render(<OperatorPage />);
    fillReady();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Freighter' }));
    const adopt = await screen.findByRole('button', { name: /the admin$/ });
    expect((screen.getByRole('button', { name: /Sign and send everything/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(adopt);
    expect((screen.getByLabelText('Admin') as HTMLInputElement).value).toBe(OTHER);
    expect((screen.getByRole('button', { name: /Sign and send everything/ }) as HTMLButtonElement).disabled).toBe(false);
  });
});
