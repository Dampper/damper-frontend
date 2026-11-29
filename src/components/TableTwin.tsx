import { useState, type ReactNode } from 'react';

/** A chart's table view behind a disclosure. The table mounts only once opened. */
export function TableTwin({ summary = 'Show as a table', children }: { summary?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="table-view" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{summary}</summary>
      {open && <div className="table-wrap">{children}</div>}
    </details>
  );
}
