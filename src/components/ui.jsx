import React, { createContext, useContext, useState, useEffect, useRef } from 'react';

/* ------------------------------------------------------------------ icons */
const P = {
  pulse: 'M2 12h4l2-5 3 10 2.5-7 1.5 2h7',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  bed: 'M3 18v-7h18v7M3 18v2M21 18v2M3 11V7M7 11V8h6v3',
  users: 'M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M17 11a3 3 0 1 0 0-6M21 20v-1a4 4 0 0 0-3-3.8',
  door: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7M14 3l4 2v16l-4-2M14 3v18M17 12h.01',
  siren: 'M6 20v-6a6 6 0 1 1 12 0v6M4 20h16M12 4V2M5 7 3.6 5.6M19 7l1.4-1.4M12 10v4M10 12h4',
  stetho: 'M6 3v5a4 4 0 0 0 8 0V3M10 17a4 4 0 0 0 8 0v-3M18 11a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  clipboard: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.3-4.3',
  print: 'M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z',
  download: 'M12 3v12M7 11l5 5 5-5M5 21h14',
  check: 'M20 6 9 17l-5-5',
  x: 'M18 6 6 18M6 6l12 12',
  chevron: 'M9 18l6-6-6-6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2',
  heart: 'M12 20s-7-4.6-7-9.3A4 4 0 0 1 12 8a4 4 0 0 1 7 2.7C19 15.4 12 20 12 20z',
  pill: 'M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7zM8 8l8 8',
  flask: 'M9 3h6M10 3v6L4.5 18A2 2 0 0 0 6 21h12a2 2 0 0 0 1.5-3L14 9V3M7.5 14h9',
  scan: 'M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3M4 12h16',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  refresh: 'M21 12a9 9 0 1 1-3-6.7M21 4v5h-5',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  alert: 'M12 9v5M12 17h.01M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8h.01',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18',
  db: 'M12 8c4.4 0 8-1.1 8-2.5S16.4 3 12 3 4 4.1 4 5.5 7.6 8 12 8M4 5.5v13C4 19.9 7.6 21 12 21s8-1.1 8-2.5v-13M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5',
  building: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M14 9h4a2 2 0 0 1 2 2v10M3 21h18M8 7h2M8 11h2M8 15h2'
};

export function Icon({ name, size = 17, stroke = 1.7, className = '', style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden="true">
      <path d={P[name] || P.info} />
    </svg>
  );
}

/* ------------------------------------------------------------------ toasts */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }) {
  const [items, setItems] = useState([]);
  const notify = (msg, tone = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setItems((xs) => [...xs, { id, msg, tone }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3200);
  };
  return (
    <ToastCtx.Provider value={notify}>
      {children}
      <div className="toast-wrap">
        {items.map((i) => <div key={i.id} className={'toast' + (i.tone === 'err' ? ' err' : '')}>{i.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

/* ------------------------------------------------------------------ atoms */
export function Btn({ variant = '', size = '', icon, children, ...rest }) {
  return (
    <button className={`btn ${variant} ${size}`} {...rest}>
      {icon ? <Icon name={icon} size={size === 'sm' ? 13 : 15} /> : null}
      {children}
    </button>
  );
}

export function Badge({ tone = '', children, className = '' }) {
  return <span className={`badge ${tone} ${className}`}>{children}</span>;
}

export function Stat({ label, value, hint, accent = 'var(--mint)', icon, small }) {
  return (
    <div className="stat" style={{ '--accent': accent }}>
      <div className="stat-label">{icon ? <Icon name={icon} size={13} /> : null}{label}</div>
      <div className="stat-value">{value}{small ? <small>{small}</small> : null}</div>
      {hint ? <div className="stat-hint">{hint}</div> : null}
    </div>
  );
}

export function Card({ title, sub, actions, children, className = '', bodyStyle }) {
  return (
    <section className={'card ' + className}>
      {(title || actions) ? (
        <header className="card-head">
          <div>
            {title ? <div className="card-title">{title}</div> : null}
            {sub ? <div className="card-sub">{sub}</div> : null}
          </div>
          {actions ? <div className="row" style={{ gap: 8 }}>{actions}</div> : null}
        </header>
      ) : null}
      <div style={bodyStyle}>{children}</div>
    </section>
  );
}

export function Table({ columns, rows, onRowClick, empty = '—', rowKey, selectedKey }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>{columns.map((c) => <th key={c.key} className={c.align === 'right' ? 'right' : ''} style={{ width: c.width }}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {(!rows || rows.length === 0) ? (
            <tr><td colSpan={columns.length}><div className="empty">{empty}</div></td></tr>
          ) : rows.map((r, i) => {
            const k = rowKey ? rowKey(r) : i;
            return (
              <tr key={k} className={(onRowClick ? 'click ' : '') + (selectedKey != null && selectedKey === k ? 'sel' : '')}
                onClick={onRowClick ? () => onRowClick(r) : undefined}>
                {columns.map((c) => (
                  <td key={c.key} className={c.align === 'right' ? 'right' : ''}>
                    {c.render ? c.render(r) : (r[c.key] == null ? '—' : r[c.key])}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({ open, title, onClose, children, footer, wide }) {
  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (e.key === 'Escape') onClose && onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn ghost sm icon" onClick={onClose} aria-label="close"><Icon name="x" size={15} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Sheet({ open, title, onClose, children, footer }) {
  if (!open) return null;
  return (
    <div className="overlay" style={{ padding: 0, justifyContent: 'flex-start', background: 'rgba(3,7,10,.55)' }}
      onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn ghost sm icon" onClick={onClose} aria-label="close"><Icon name="x" size={15} /></button>
        </div>
        <div className="modal-body grow">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Field({ label, children, className = '' }) {
  return <div className={'field ' + className}>{label ? <label>{label}</label> : null}{children}</div>;
}

export function Input(props) { return <input className="input" {...props} />; }
export function Textarea(props) { return <textarea className="textarea" {...props} />; }
export function Select({ options, placeholder, ...rest }) {
  return (
    <select className="select" {...rest}>
      {placeholder ? <option value="">{placeholder}</option> : null}
      {(options || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Tabs({ items, value, onChange }) {
  return (
    <div className="tabs">
      {items.map((i) => (
        <button key={i.value} className={'tab' + (i.value === value ? ' active' : '')} onClick={() => onChange(i.value)}>
          {i.label}{i.count != null ? ` · ${i.count}` : ''}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="search-box grow" style={{ maxWidth: 380 }}>
      <Icon name="search" size={15} />
      <input className="input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function Empty({ children }) { return <div className="empty">{children}</div>; }

/* ------------------------------------------------------------------ charts */
export function FlowChart({ data, labels }) {
  const w = 660, h = 180, padX = 30, padY = 22;
  const max = Math.max(3, ...data.map((d) => Math.max(d.admissions, d.discharges)));
  const x = (i) => padX + (i * (w - padX * 2)) / Math.max(1, data.length - 1);
  const y = (v) => h - padY - (v / max) * (h - padY * 2);
  const line = (key) => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(' ');
  const area = `${line('admissions')} L${x(data.length - 1)},${h - padY} L${x(0)},${h - padY} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label="flow">
      <defs>
        <linearGradient id="gAdm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2ee6a8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#2ee6a8" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((f) => (
        <line key={f} x1={padX} x2={w - padX} y1={padY + f * (h - padY * 2)} y2={padY + f * (h - padY * 2)} stroke="#1b2836" strokeDasharray="3 4" />
      ))}
      <path d={area} fill="url(#gAdm)" />
      <path d={line('admissions')} fill="none" stroke="#2ee6a8" strokeWidth="2" strokeLinecap="round" />
      <path d={line('discharges')} fill="none" stroke="#5b8cff" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
      {data.map((d, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(d.admissions)} r="3" fill="#2ee6a8" />
          <circle cx={x(i)} cy={y(d.discharges)} r="2.6" fill="#5b8cff" />
          <text x={x(i)} y={h - 6} fontSize="10" fill="#6b8093" textAnchor="middle">{labels[i]}</text>
        </g>
      ))}
    </svg>
  );
}

export function BarList({ items, valueKey = 'value', labelKey = 'label', max, suffix = '' }) {
  const top = max || Math.max(1, ...items.map((i) => i[valueKey]));
  return (
    <div className="col" style={{ gap: 9 }}>
      {items.map((i, idx) => (
        <div key={idx} className="triage-row" style={{ gridTemplateColumns: '112px 1fr 54px' }}>
          <div className="nowrap" style={{ overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--txt-2)' }}>{i[labelKey]}</div>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.round((i[valueKey] / top) * 100)}%`, background: i.color || 'var(--mint)' }} /></div>
          <div className="num" style={{ textAlign: 'end', color: 'var(--txt-2)' }}>{i.display != null ? i.display : i[valueKey]}{suffix}</div>
        </div>
      ))}
    </div>
  );
}

export function Donut({ pct, size = 92, stroke = 9, color = 'var(--mint)', label, sub }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeDasharray={`${(c * Math.min(100, pct)) / 100} ${c}`} strokeLinecap="round" />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <div>
          <div className="num" style={{ fontSize: 18, fontWeight: 600 }}>{label != null ? label : `${pct}%`}</div>
          {sub ? <div className="tiny dim">{sub}</div> : null}
        </div>
      </div>
    </div>
  );
}

export function Sparkline({ values, color = 'var(--mint)', height = 34 }) {
  const w = 120, max = Math.max(1, ...values), min = Math.min(...values);
  const pts = values.map((v, i) => `${(i * w) / Math.max(1, values.length - 1)},${height - ((v - min) / Math.max(1, max - min)) * (height - 4) - 2}`);
  return <svg width={w} height={height}><polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="1.6" /></svg>;
}

/* ------------------------------------------------------------------ domain bits */
export const bedTone = { available: 'mint', occupied: 'blue', cleaning: 'amber', reserved: 'violet', maintenance: 'grey' };
export const triageTone = { 1: 'tri-1', 2: 'tri-2', 3: 'tri-3', 4: 'tri-4', 5: 'tri-5' };

export function TriageTag({ level, title }) {
  return <span className={'tri ' + (triageTone[level] || 'tri-3')} title={title}>{level}</span>;
}
