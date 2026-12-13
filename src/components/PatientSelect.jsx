import React, { useState } from 'react';
import { pick } from '../i18n';

export default function PatientSelect({ value, onChange, patients, placeholder, lang, searchPlaceholder }) {
  const [q, setQ] = useState('');
  const list = (patients || []).filter((p) => {
    if (!q) return true;
    const hay = `${p.mrn} ${p.first_ar} ${p.last_ar} ${p.first_en} ${p.last_en} ${p.phone || ''}`.toLowerCase();
    return hay.includes(q.toLowerCase());
  }).slice(0, 60);
  return (
    <div className="col" style={{ gap: 6 }}>
      <input className="input" value={q} placeholder={searchPlaceholder} onChange={(e) => setQ(e.target.value)} />
      <select className="select" value={value || ''} onChange={(e) => onChange(Number(e.target.value) || null)}>
        <option value="">{placeholder}</option>
        {list.map((p) => (
          <option key={p.id} value={p.id}>
            {p.mrn} — {pick(lang, p, 'first')} {pick(lang, p, 'last')}
          </option>
        ))}
      </select>
    </div>
  );
}
