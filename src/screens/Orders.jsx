import React, { useMemo, useState } from 'react';
import { useApp } from '../context';
import { useRpc, rpc } from '../api';
import { Card, Badge, Btn, Table, Modal, Field, Input, Select, Textarea, SearchBox, Empty, Tabs } from '../components/ui';
import PatientSelect from '../components/PatientSelect';
import { pick, fmtDate, sinceText } from '../i18n';

const KINDS = ['medication', 'lab', 'imaging', 'procedure', 'nursing'];
const PRIORITIES = ['routine', 'urgent', 'stat'];

export default function Orders() {
  const { t, lang, tick, refresh, notify } = useApp();
  const [tab, setTab] = useState('orders');
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('open');
  const [q, setQ] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [mode, setMode] = useState('admission');
  const [form, setForm] = useState({ admissionId: '', patientId: null, doctorId: '', kind: 'medication', title_ar: '', title_en: '', priority: 'routine', dose: '', route: '', frequency: '', notes: '' });
  const [openOrder, setOpenOrder] = useState(null);
  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [vitalsFor, setVitalsFor] = useState('');
  const [vitals, setVitals] = useState({ temp: '', hr: '', rr: '', sys: '', dia: '', spo2: '', pain: '' });
  const [busy, setBusy] = useState(false);

  const orders = useRpc('orders.list', { kind, status, q }, [tick, kind, status, q]);
  const tasks = useRpc('nursing.tasks', {}, [tick]);
  const admissions = useRpc('admissions.list', { status: 'active' }, [tick]);
  const patients = useRpc('patients.list', { limit: 400 }, [tick]);
  const doctors = useRpc('doctors.list', {}, [tick]);

  const admissionOptions = useMemo(() => (admissions.data || []).map((a) => ({
    value: a.id, label: `${a.bed_code || '—'} · ${pick(lang, a, 'first')} ${pick(lang, a, 'last')} · ${a.mrn}`
  })), [admissions.data, lang]);

  const create = async () => {
    if (!form.title_ar) return notify(t('ord.orderTitle'), 'err');
    if (mode === 'admission' && !form.admissionId) return notify(t('ord.selectAdmission'), 'err');
    if (mode === 'outpatient' && !form.patientId) return notify(t('adm.selectPatient'), 'err');
    setBusy(true);
    try {
      const adm = mode === 'admission' ? (admissions.data || []).find((a) => String(a.id) === String(form.admissionId)) : null;
      await rpc('orders.create', {
        patientId: mode === 'admission' ? adm.patient_id : form.patientId,
        admissionId: adm ? adm.id : null,
        doctorId: Number(form.doctorId) || null,
        kind: form.kind, title_ar: form.title_ar, title_en: form.title_en || form.title_ar,
        priority: form.priority, dose: form.dose, route: form.route, frequency: form.frequency, notes: form.notes
      });
      notify(t('common.saved')); setNewOpen(false);
      setForm({ admissionId: '', patientId: null, doctorId: '', kind: 'medication', title_ar: '', title_en: '', priority: 'routine', dose: '', route: '', frequency: '', notes: '' });
      refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const setOrderStatus = async (id, st) => {
    try { await rpc('orders.setStatus', { id, status: st }); notify(t('common.saved')); setOpenOrder(null); refresh(); }
    catch (e) { notify(e.message, 'err'); }
  };

  const give = async (orderId, dose) => {
    try { await rpc('nursing.give', { orderId, dose }); notify(t('common.saved')); refresh(); }
    catch (e) { notify(e.message, 'err'); }
  };

  const saveVitals = async () => {
    const adm = (admissions.data || []).find((a) => String(a.id) === String(vitalsFor));
    if (!adm) return notify(t('ord.selectAdmission'), 'err');
    setBusy(true);
    try {
      await rpc('vitals.record', {
        patientId: adm.patient_id, admissionId: adm.id,
        temp: Number(vitals.temp) || null, hr: Number(vitals.hr) || null, rr: Number(vitals.rr) || null,
        sys: Number(vitals.sys) || null, dia: Number(vitals.dia) || null, spo2: Number(vitals.spo2) || null,
        pain: vitals.pain === '' ? null : Number(vitals.pain)
      });
      notify(t('common.saved')); setVitalsOpen(false); setVitals({ temp: '', hr: '', rr: '', sys: '', dia: '', spo2: '', pain: '' }); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const rows = orders.data || [];
  const taskRows = tasks.data || [];

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between wrap" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <Tabs value={tab} onChange={setTab} items={[
            { value: 'orders', label: t('ord.orderList'), count: rows.length },
            { value: 'nursing', label: t('ord.nursingTasks'), count: taskRows.length }
          ]} />
          {tab === 'orders' ? (
            <>
              <Select style={{ width: 140 }} value={kind} onChange={(e) => setKind(e.target.value)}
                options={[{ value: '', label: t('common.all') }, ...KINDS.map((k) => ({ value: k, label: t('ord.kind.' + k) }))]} />
              <Tabs value={status} onChange={setStatus} items={[
                { value: 'open', label: t('ord.open') }, { value: 'completed', label: t('ord.completed') }, { value: 'all', label: t('common.all') }
              ]} />
              <SearchBox value={q} onChange={setQ} placeholder={t('common.searchPlaceholder')} />
            </>
          ) : null}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Btn icon="heart" onClick={() => setVitalsOpen(true)}>{t('ord.recordVitals')}</Btn>
          <Btn variant="primary" icon="plus" onClick={() => setNewOpen(true)}>{t('ord.newOrder')}</Btn>
        </div>
      </div>

      {tab === 'orders' ? (
        <Card className="flush">
          <Table rowKey={(r) => r.id} onRowClick={(r) => setOpenOrder(r)} columns={[
            { key: 'kind', label: t('ord.orderTitle'), render: (r) => <Badge tone="violet">{t('ord.kind.' + r.kind)}</Badge> },
            { key: 'title', label: '', render: (r) => <div><div>{pick(lang, r, 'title')}</div><div className="tiny dim">{r.dose ? `${r.dose} · ${r.route || ''} · ${r.frequency || ''}` : ''}</div></div> },
            { key: 'p', label: t('common.patient'), render: (r) => <div><div className="tiny">{pick(lang, r, 'first')} {pick(lang, r, 'last')}</div><div className="tiny dim mono">{r.bed_code || r.mrn}</div></div> },
            { key: 'pr', label: t('common.priority'), render: (r) => <Badge tone={r.priority === 'stat' ? 'red' : r.priority === 'urgent' ? 'amber' : 'grey'}>{t('ord.priority.' + r.priority)}</Badge> },
            { key: 'st', label: t('common.status'), render: (r) => <Badge tone={r.status === 'completed' ? 'mint' : r.status === 'cancelled' ? 'grey' : r.status === 'active' ? 'blue' : 'amber'}>{t('ord.' + (r.status === 'active' ? 'open' : r.status))}</Badge> },
            { key: 'doc', label: t('common.doctor'), render: (r) => <span className="tiny">{pick(lang, r, 'doctor') || '—'}</span> },
            { key: 'at', label: t('ord.created'), render: (r) => <span className="tiny dim">{fmtDate(r.created_at, lang)}</span> },
            { key: 'last', label: t('ord.lastGiven'), render: (r) => <span className="tiny dim">{r.last_given ? sinceText(r.last_given, t, lang) : '—'}</span> }
          ]} rows={rows} empty={t('common.noData')} />
        </Card>
      ) : (
        <Card title={t('ord.nursingTasks')} sub={`${taskRows.filter((r) => r.overdue).length} ${t('ord.overdue')}`} className="flush">
          <Table rowKey={(r) => r.id} columns={[
            { key: 'bed', label: t('common.bed'), render: (r) => <span className="mono tiny">{r.bed_code}</span> },
            { key: 'p', label: t('common.patient'), render: (r) => <div><div>{pick(lang, r, 'first')} {pick(lang, r, 'last')}</div><div className="tiny dim">{pick(lang, r, 'dept')}</div></div> },
            { key: 'o', label: t('ord.orderTitle'), render: (r) => <div><div className="tiny">{pick(lang, r, 'title')}</div><div className="tiny dim">{r.dose} {r.frequency ? '· ' + r.frequency : ''}</div></div> },
            { key: 'pr', label: t('common.priority'), render: (r) => <Badge tone={r.priority === 'stat' ? 'red' : r.priority === 'urgent' ? 'amber' : 'grey'}>{t('ord.priority.' + r.priority)}</Badge> },
            { key: 'due', label: t('ord.due'), render: (r) => <span className="tiny" style={{ color: r.overdue ? 'var(--red)' : 'var(--txt-2)' }}>{r.overdue ? t('ord.overdue') : sinceText(r.last_given || r.created_at, t, lang)}</span> },
            { key: 'given', label: t('ord.given'), render: (r) => <span className="num tiny">{r.given_count}</span> },
            { key: 'act', label: '', render: (r) => <Btn size="sm" variant="primary" onClick={(e) => { e.stopPropagation(); give(r.id, r.dose); }}>{t('ord.give')}</Btn> }
          ]} rows={taskRows} empty={t('common.noData')} />
        </Card>
      )}

      <Modal open={!!openOrder} title={openOrder ? pick(lang, openOrder, 'title') : ''} onClose={() => setOpenOrder(null)}
        footer={openOrder ? <>
          {openOrder.status !== 'completed' ? <Btn variant="primary" icon="check" onClick={() => setOrderStatus(openOrder.id, 'completed')}>{t('ord.markCompleted')}</Btn> : null}
          {openOrder.status !== 'cancelled' ? <Btn variant="danger" onClick={() => setOrderStatus(openOrder.id, 'cancelled')}>{t('ord.cancel')}</Btn> : null}
          {openOrder.kind === 'medication' && openOrder.status !== 'completed' ? <Btn icon="pill" onClick={() => { give(openOrder.id, openOrder.dose); setOpenOrder(null); }}>{t('ord.give')}</Btn> : null}
        </> : null}>
        {openOrder ? (
          <div className="col" style={{ gap: 12 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <Badge tone="violet">{t('ord.kind.' + openOrder.kind)}</Badge>
              <Badge tone={openOrder.priority === 'stat' ? 'red' : openOrder.priority === 'urgent' ? 'amber' : 'grey'}>{t('ord.priority.' + openOrder.priority)}</Badge>
              <Badge tone={openOrder.status === 'completed' ? 'mint' : 'blue'}>{t('ord.' + (openOrder.status === 'active' ? 'open' : openOrder.status))}</Badge>
            </div>
            <dl className="kv">
              <dt>{t('common.patient')}</dt><dd>{pick(lang, openOrder, 'first')} {pick(lang, openOrder, 'last')} <span className="mono tiny dim">{openOrder.mrn}</span></dd>
              <dt>{t('common.bed')}</dt><dd className="mono">{openOrder.bed_code || '—'}</dd>
              <dt>{t('common.doctor')}</dt><dd>{pick(lang, openOrder, 'doctor') || '—'}</dd>
              <dt>{t('ord.dose')}</dt><dd>{openOrder.dose || '—'}</dd>
              <dt>{t('ord.route')}</dt><dd>{openOrder.route || '—'}</dd>
              <dt>{t('ord.frequency')}</dt><dd>{openOrder.frequency || '—'}</dd>
              <dt>{t('ord.created')}</dt><dd>{fmtDate(openOrder.created_at, lang)}</dd>
              <dt>{t('ord.lastGiven')}</dt><dd>{openOrder.last_given ? fmtDate(openOrder.last_given, lang) : '—'}</dd>
            </dl>
          </div>
        ) : null}
      </Modal>

      <Modal open={newOpen} title={t('ord.newOrder')} onClose={() => setNewOpen(false)} wide
        footer={<><Btn variant="ghost" onClick={() => setNewOpen(false)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" icon="check" disabled={busy} onClick={create}>{t('common.save')}</Btn></>}>
        <div className="col" style={{ gap: 11 }}>
          <Tabs value={mode} onChange={setMode} items={[{ value: 'admission', label: t('ord.selectAdmission') }, { value: 'outpatient', label: t('patients.outpatient') }]} />
          {mode === 'admission' ? (
            <Field label={t('ord.selectAdmission')}>
              <Select value={form.admissionId} onChange={(e) => setForm({ ...form, admissionId: e.target.value })} placeholder={t('common.select')} options={admissionOptions} />
            </Field>
          ) : (
            <Field label={t('adm.selectPatient')}>
              <PatientSelect value={form.patientId} onChange={(v) => setForm({ ...form, patientId: v })}
                patients={patients.data || []} lang={lang} placeholder={t('common.select')} searchPlaceholder={t('common.searchPlaceholder')} />
            </Field>
          )}
          <div className="form-grid">
            <Field label={t('ord.orderTitle') + ' (AR)'}><Input value={form.title_ar} onChange={(e) => setForm({ ...form, title_ar: e.target.value })} /></Field>
            <Field label={t('ord.orderTitle') + ' (EN)'}><Input value={form.title_en} onChange={(e) => setForm({ ...form, title_en: e.target.value })} /></Field>
            <Field label={t('ord.kind.medication')}>
              <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} options={KINDS.map((k) => ({ value: k, label: t('ord.kind.' + k) }))} />
            </Field>
            <Field label={t('common.priority')}>
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} options={PRIORITIES.map((p) => ({ value: p, label: t('ord.priority.' + p) }))} />
            </Field>
            <Field label={t('adm.selectDoctor')}>
              <Select value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value })} placeholder={t('common.select')}
                options={(doctors.data || []).map((d) => ({ value: d.id, label: `${pick(lang, d, 'name')} — ${pick(lang, d, 'specialty')}` }))} />
            </Field>
            <Field label={t('ord.dose')}><Input value={form.dose} onChange={(e) => setForm({ ...form, dose: e.target.value })} /></Field>
            <Field label={t('ord.route')}><Input value={form.route} onChange={(e) => setForm({ ...form, route: e.target.value })} placeholder="IV / PO / SC" /></Field>
            <Field label={t('ord.frequency')}><Input value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} /></Field>
            <Field label={t('common.notes')} className="span2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        </div>
      </Modal>

      <Modal open={vitalsOpen} title={t('ord.recordVitals')} onClose={() => setVitalsOpen(false)}
        footer={<><Btn variant="ghost" onClick={() => setVitalsOpen(false)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" icon="check" disabled={busy} onClick={saveVitals}>{t('common.save')}</Btn></>}>
        <div className="col" style={{ gap: 11 }}>
          <Field label={t('ord.selectAdmission')}>
            <Select value={vitalsFor} onChange={(e) => setVitalsFor(e.target.value)} placeholder={t('common.select')} options={admissionOptions} />
          </Field>
          <div className="form-grid">
            <Field label={t('ord.temp')}><Input type="number" step="0.1" value={vitals.temp} onChange={(e) => setVitals({ ...vitals, temp: e.target.value })} /></Field>
            <Field label={t('ord.hr')}><Input type="number" value={vitals.hr} onChange={(e) => setVitals({ ...vitals, hr: e.target.value })} /></Field>
            <Field label={t('ord.rr')}><Input type="number" value={vitals.rr} onChange={(e) => setVitals({ ...vitals, rr: e.target.value })} /></Field>
            <Field label={t('ord.spo2')}><Input type="number" value={vitals.spo2} onChange={(e) => setVitals({ ...vitals, spo2: e.target.value })} /></Field>
            <Field label={t('ord.bp') + ' (sys)'}><Input type="number" value={vitals.sys} onChange={(e) => setVitals({ ...vitals, sys: e.target.value })} /></Field>
            <Field label={t('ord.bp') + ' (dia)'}><Input type="number" value={vitals.dia} onChange={(e) => setVitals({ ...vitals, dia: e.target.value })} /></Field>
            <Field label={t('ord.pain')}><Input type="number" min="0" max="10" value={vitals.pain} onChange={(e) => setVitals({ ...vitals, pain: e.target.value })} /></Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
