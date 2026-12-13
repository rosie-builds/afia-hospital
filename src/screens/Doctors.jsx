import React, { useEffect, useState } from 'react';
import { useApp } from '../context';
import { useRpc, rpc } from '../api';
import { Card, Badge, Btn, Table, Modal, Field, Input, Select, Empty, Tabs, Icon } from '../components/ui';
import { pick, fmtWeekday, fmtDay } from '../i18n';

const SHIFTS = ['morning', 'evening', 'night', 'off'];

export default function Doctors() {
  const { t, lang, tick, refresh, notify } = useApp();
  const [tab, setTab] = useState('list');
  const [start, setStart] = useState(null);
  const [cell, setCell] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ name_ar: '', name_en: '', specialty_ar: '', specialty_en: '', department_id: '', phone: '' });
  const [busy, setBusy] = useState(false);

  const list = useRpc('doctors.list', {}, [tick]);
  const depts = useRpc('dashboard.occupancy', {}, [tick]);
  const rota = useRpc('rota.week', { start }, [tick, start]);

  useEffect(() => { if (rota.data && !start) setStart(rota.data.start); }, [rota.data, start]);

  const shiftWeek = (delta) => {
    const d = new Date((start || rota.data.start) + 'T00:00:00');
    d.setDate(d.getDate() + delta * 7);
    const p = (n) => String(n).padStart(2, '0');
    setStart(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`);
  };

  const setShift = async (code) => {
    setBusy(true);
    try {
      await rpc('rota.set', { doctorId: cell.doctorId, date: cell.date, code });
      notify(t('common.saved')); setCell(null); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const createDoctor = async () => {
    if (!form.name_ar) return notify(t('common.name'), 'err');
    setBusy(true);
    try {
      await rpc('doctors.create', { ...form, department_id: Number(form.department_id) || null });
      notify(t('common.saved')); setNewOpen(false); setForm({ name_ar: '', name_en: '', specialty_ar: '', specialty_en: '', department_id: '', phone: '' }); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const rows = list.data || [];
  const shiftsToday = rows.reduce((acc, d) => { acc[d.today_shift || 'off'] = (acc[d.today_shift || 'off'] || 0) + 1; return acc; }, {});

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between wrap" style={{ gap: 10 }}>
        <Tabs value={tab} onChange={setTab} items={[{ value: 'list', label: t('doc.list'), count: rows.length }, { value: 'rota', label: t('doc.rota') }]} />
        <div className="row" style={{ gap: 8 }}>
          {SHIFTS.slice(0, 3).map((s) => <Badge key={s} tone={s === 'morning' ? 'amber' : s === 'evening' ? 'blue' : 'violet'}>{t('doc.shift.' + s)}: {shiftsToday[s] || 0}</Badge>)}
          <Btn variant="primary" icon="plus" onClick={() => setNewOpen(true)}>{t('doc.newDoctor')}</Btn>
        </div>
      </div>

      {tab === 'list' ? (
        <Card className="flush">
          <Table rowKey={(r) => r.id} columns={[
            { key: 'name', label: t('common.name'), render: (r) => <div><div style={{ fontWeight: 500 }}>{pick(lang, r, 'name')}</div><div className="tiny dim mono">{r.code}</div></div> },
            { key: 'spec', label: t('doc.specialty'), render: (r) => <span className="tiny">{pick(lang, r, 'specialty')}</span> },
            { key: 'dept', label: t('common.department'), render: (r) => <Badge>{pick(lang, r, 'dept')}</Badge> },
            { key: 'shift', label: t('doc.todayShift'), render: (r) => <span className={'badge shift-' + (r.today_shift || 'off')}>{t('doc.shift.' + (r.today_shift || 'off'))}</span> },
            { key: 'adm', label: t('doc.activeAdmissions'), align: 'right', render: (r) => <span className="num">{r.active_admissions}</span> },
            { key: 'ord', label: t('doc.openOrders'), align: 'right', render: (r) => <span className="num" style={{ color: r.open_orders > 12 ? 'var(--amber)' : undefined }}>{r.open_orders}</span> },
            { key: 'phone', label: t('common.phone'), render: (r) => <span className="mono tiny">{r.phone || '—'}</span> }
          ]} rows={rows} empty={t('common.noData')} />
        </Card>
      ) : (
        <Card title={t('doc.rota')} sub={t('doc.rotaHint')}
          actions={<div className="row" style={{ gap: 6 }}>
            <Btn size="sm" icon="chevron" onClick={() => shiftWeek(-1)} style={{ transform: 'scaleX(-1)' }} />
            <span className="mono tiny">{rota.data ? `${fmtDay(rota.data.start, lang)} — ${fmtDay(rota.data.days[6], lang)}` : ''}</span>
            <Btn size="sm" icon="chevron" onClick={() => shiftWeek(1)} />
          </div>}>
          {!rota.data ? <Empty>{t('common.loading')}</Empty> : (
            <div className="table-wrap" style={{ maxHeight: '62vh' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ minWidth: 190 }}>{t('common.doctor')}</th>
                    {rota.data.days.map((d) => (
                      <th key={d} className="right" style={{ minWidth: 92 }}>
                        <div>{fmtWeekday(d, lang)}</div>
                        <div className="mono" style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>{fmtDay(d, lang)}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rota.data.rows.map((r) => (
                    <tr key={r.doctor.id}>
                      <td>
                        <div style={{ fontWeight: 500 }}>{pick(lang, r.doctor, 'name')}</div>
                        <div className="tiny dim">{pick(lang, r.doctor, 'specialty')}</div>
                      </td>
                      {rota.data.days.map((d) => {
                        const code = r.shifts[d] || 'off';
                        return (
                          <td key={d} className="rota-cell" onClick={() => setCell({ doctorId: r.doctor.id, date: d, code, name: pick(lang, r.doctor, 'name') })}>
                            <span className={'badge shift-' + code}>{t('doc.shift.' + code)}</span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Modal open={!!cell} title={cell ? `${cell.name} · ${cell.date}` : ''} onClose={() => setCell(null)}>
        <div className="col" style={{ gap: 9 }}>
          <div className="tiny dim">{t('doc.rotaHint')}</div>
          <div className="row wrap" style={{ gap: 8 }}>
            {SHIFTS.map((s) => (
              <Btn key={s} variant={cell && cell.code === s ? 'primary' : ''} disabled={busy} onClick={() => setShift(s)}>
                {t('doc.shift.' + s)}
              </Btn>
            ))}
          </div>
        </div>
      </Modal>

      <Modal open={newOpen} title={t('doc.newDoctor')} onClose={() => setNewOpen(false)}
        footer={<><Btn variant="ghost" onClick={() => setNewOpen(false)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" icon="check" disabled={busy} onClick={createDoctor}>{t('common.save')}</Btn></>}>
        <div className="form-grid">
          <Field label={t('common.name') + ' (AR)'}><Input value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} /></Field>
          <Field label={t('common.name') + ' (EN)'}><Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} /></Field>
          <Field label={t('doc.specialty') + ' (AR)'}><Input value={form.specialty_ar} onChange={(e) => setForm({ ...form, specialty_ar: e.target.value })} /></Field>
          <Field label={t('doc.specialty') + ' (EN)'}><Input value={form.specialty_en} onChange={(e) => setForm({ ...form, specialty_en: e.target.value })} /></Field>
          <Field label={t('common.department')}>
            <Select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} placeholder={t('common.select')}
              options={(depts.data || []).map((d) => ({ value: d.id, label: pick(lang, d, 'name') }))} />
          </Field>
          <Field label={t('common.phone')}><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
