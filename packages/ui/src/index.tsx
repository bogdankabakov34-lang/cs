import React from 'react';

export type ButtonVariant = 'default' | 'primary' | 'danger' | 'ghost';

export function Button({ children, onClick, variant = 'default', disabled, title, className = '', type = 'button', 'aria-label': ariaLabel }: {
  children: React.ReactNode; onClick?: () => void; variant?: ButtonVariant; disabled?: boolean; title?: string;
  className?: string; type?: 'button' | 'submit'; 'aria-label'?: string;
}) {
  return (
    <button type={type} title={title} aria-label={ariaLabel} disabled={disabled} onClick={onClick}
      className={`mcp-btn mcp-btn-${variant} ${className}`}>{children}</button>
  );
}

export function IconButton({ children, onClick, title, active, disabled }: {
  children: React.ReactNode; onClick?: () => void; title: string; active?: boolean; disabled?: boolean;
}) {
  return (
    <button type="button" title={title} aria-label={title} aria-pressed={!!active} disabled={disabled} onClick={onClick}
      className={`mcp-icon-btn ${active ? 'is-active' : ''}`}>{children}</button>
  );
}

export function Panel({ title, children, className = '', actions }: {
  title: string; children: React.ReactNode; className?: string; actions?: React.ReactNode;
}) {
  return (
    <section className={`mcp-panel ${className}`}>
      <header className="mcp-panel-header">
        <span>{title}</span>
        {actions && <span className="flex items-center gap-1">{actions}</span>}
      </header>
      <div className="mcp-panel-body">{children}</div>
    </section>
  );
}

export function Slider({ label, value, min, max, step = 0.01, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void;
}) {
  return (
    <label className="mcp-field-row">
      <span className="mcp-label">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} className="mcp-range" aria-label={label} />
      <span className="mcp-value">{value.toFixed(2)}</span>
    </label>
  );
}

export function NumberField({ label, value, onChange, step = 0.1, min, max, suffix }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string;
}) {
  return (
    <label className="mcp-field-row">
      <span className="mcp-label">{label}</span>
      <input type="number" className="mcp-input" value={Number.isFinite(value) ? Number(value.toFixed(3)) : 0} step={step} min={min} max={max}
        onChange={e => onChange(Number(e.target.value))} aria-label={label} />
      {suffix && <span className="mcp-value">{suffix}</span>}
    </label>
  );
}

export function Vec3Fields({ label, value, onChange, step = 0.1 }: {
  label: string; value: { x: number; y: number; z: number }; onChange: (v: { x: number; y: number; z: number }) => void; step?: number;
}) {
  return (
    <div className="mcp-vec">
      <span className="mcp-label">{label}</span>
      <div className="mcp-vec-inputs">
        {(['x', 'y', 'z'] as const).map(ax => (
          <label key={ax} className="mcp-vec-cell">
            <span>{ax.toUpperCase()}</span>
            <input type="number" step={step} value={Number(value[ax].toFixed(3))}
              onChange={e => onChange({ ...value, [ax]: Number(e.target.value) })} aria-label={`${label} ${ax}`} />
          </label>
        ))}
      </div>
    </div>
  );
}

export function TextField({ label, value, onChange, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <label className="mcp-block">
      <span className="mcp-label">{label}</span>
      <input className="mcp-input w-full" value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} aria-label={label} />
    </label>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void;
}) {
  return (
    <label className="mcp-block">
      <span className="mcp-label">{label}</span>
      <select className="mcp-input w-full" value={value} onChange={e => onChange(e.target.value as T)} aria-label={label}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mcp-switch-row">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} aria-label={label} />
      <span>{label}</span>
    </label>
  );
}

export function Modal({ open, title, children, onClose, footer, wide }: {
  open: boolean; title: string; children: React.ReactNode; onClose: () => void; footer?: React.ReactNode; wide?: boolean;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="mcp-overlay" onClick={onClose} role="presentation">
      <div className={`mcp-modal ${wide ? 'mcp-modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <div className="mcp-modal-head">
          <h2>{title}</h2>
          <IconButton title="Закрыть" onClick={onClose}>✕</IconButton>
        </div>
        <div className="mcp-modal-body">{children}</div>
        {footer && <div className="mcp-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Toast({ message, tone = 'info' }: { message: string | null; tone?: 'info' | 'error' | 'success' }) {
  if (!message) return null;
  return <div className={`mcp-toast mcp-toast-${tone}`} role="status">{message}</div>;
}

export function EmptyState({ text, hint, action }: { text: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="mcp-empty">
      <p>{text}</p>
      {hint && <p className="mcp-empty-hint">{hint}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'ok' | 'warn' | 'danger' }) {
  return <span className={`mcp-badge mcp-badge-${tone}`}>{children}</span>;
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  return (
    <div className="mcp-progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="mcp-progress-fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      {label && <span className="mcp-progress-label">{label}</span>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return <div className="mcp-spinner-row"><span className="mcp-spinner" />{label && <span>{label}</span>}</div>;
}
