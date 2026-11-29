import { useId, type ReactNode } from 'react';
import type { AssetId, Problem } from './config';

export type Errors = Map<string, string>;

export function errorMap(problems: Problem[]): Errors {
  const m = new Map<string, string>();
  for (const p of problems) if (!m.has(p.field)) m.set(p.field, p.message);
  return m;
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field" data-invalid={error ? true : undefined}>
      <label htmlFor={id}>{label}</label>
      {children(id, describedBy)}
      {hint && (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field-error" id={errId}>
          {label} {error}.
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  placeholder,
  mono = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: ReactNode;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, describedBy) => (
        <input
          id={id}
          className={mono ? 'input mono' : 'input'}
          value={value}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  error,
  hint,
  step = 1,
  unit,
  disabled = false,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  error?: string;
  hint?: ReactNode;
  step?: number;
  unit?: string;
  disabled?: boolean;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, describedBy) => (
        <div className="input-unit">
          <input
            id={id}
            className="input num"
            type="number"
            inputMode="decimal"
            step={step}
            disabled={disabled}
            value={Number.isNaN(value) ? '' : value}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
          />
          {unit && <span aria-hidden="true">{unit}</span>}
        </div>
      )}
    </Field>
  );
}

/** A SEP-40 asset: a Stellar contract address, or an off-chain symbol such as USD. */
export function AssetIdField({ label, value, onChange, error, hint }: { label: string; value: AssetId; onChange: (v: AssetId) => void; error?: string; hint?: ReactNode }) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, describedBy) => (
        <div className="asset-input">
          <select
            aria-label={`${label}: kind`}
            className="input"
            value={value.kind}
            onChange={(e) => onChange(e.target.value === 'Stellar' ? { kind: 'Stellar', address: '' } : { kind: 'Other', symbol: '' })}
          >
            <option value="Stellar">Contract</option>
            <option value="Other">Symbol</option>
          </select>
          <input
            id={id}
            className="input mono"
            spellCheck={false}
            autoComplete="off"
            placeholder={value.kind === 'Stellar' ? 'C…' : 'USD'}
            value={value.kind === 'Stellar' ? value.address : value.symbol}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            onChange={(e) => onChange(value.kind === 'Stellar' ? { kind: 'Stellar', address: e.target.value.trim() } : { kind: 'Other', symbol: e.target.value.trim() })}
          />
        </div>
      )}
    </Field>
  );
}
