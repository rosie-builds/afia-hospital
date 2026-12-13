import React, { useMemo, useState } from 'react';
import { useApp } from '../context';
import { useRpc, rpc } from '../api';
import { Card, Badge, Btn, Table, Modal, Field, Input, Select, Textarea, SearchBox, Empty, Tabs } from '../components/ui';
import PatientSelect from '../components/PatientSelect';
import { pick, fmtDate, sinceText } from '../i18n';

export default function Admissions() {
  const { t, lang, tick, refresh, notify, go } = useApp();
  const [status, setStatus] = useState('active');
  const [q, setQ] = useState('');
  const [admitOpen, setAdmitOpen] = useState(false);
  const [dischargeFor, setDischargeFor] = useState(null);
  const [transferFor, setTransferFor] = useState(null);
  const [summary, setSummary] = useState('');
  const [targetBed, setTargetBed] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ patientId: null, bedId: '', doctorId: '', type: 'elective', diagnosis_ar: '', diagnosis_en: '' });

  const list = useRpc('admissions.list', { status, q }, [tick, status, q]);
  const patients = useRpc('patients.list', { limit: 400 }, [tick]);
  const beds = useRpc('beds.list', {}, [tick]);
  const doctors = useRpc('doctors.list', {}, [tick]);

  const freeBeds = useMemo(() => (beds.data || []).filter((b) => b.status !== 'occupied'), [beds.data]);
  const freeBedsForTransfer = useMemo(() => freeBeds.filter((b) => b.id !== (transferFor && transferFor.bed_id)), [freeBeds, transferFor]);
  const rows = list.data || [];

  const doAdmit = async () => {
    if (!form.patientId || !form.bedId) return notify(t('adm.selectBed'), 'err');
    setBusy(true);
    try {
      await rpc('admissions.admit', { patientId: form.patientId, bedId: Number(form.bedId), doctorId: Number(form.doctorId) || null, type: form.type, diagnosis_ar: form.diagnosis_ar, diagnosis_en: form.diagnosis_en });
      notify(t('common.saved')); setAdmitOpen(false);
      setForm({ patientId: null, bedId: '', doctorId: '', type: 'elective', diagnosis_ar: '', diagnosis_en: '' });
      refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const doDischarge = async () => {
    setBusy(true);
    try {
      await rpc('admissions.discharge', { admissionId: dischargeFor.id, summary });
      notify(t('common.saved')); setDischargeFor(null); setSummary(''); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const doTransfer = async () => {
    if (!targetBed) return notify(t('adm.selectBed'), 'err');
    setBusy(true);
    try {
      await rpc('admissions.transfer', { admissionId: transferFor.id, toBedId: Number(targetBed), reason });
      notify(t('common.saved')); setTransferFor(null); setTargetBed(''); setReason(''); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between wrap" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 10 }}>
          <Tabs value={status} onChange={setStatus} items={[
            { value: 'active', label: t('adm.active'), count: status === 'active' ? rows.length : undefined },
            { value: 'discharged', label: t('adm.discharged') },
            { value: 'all', label: t('common.all') }
          ]} />
          <SearchBox value={q} onChange={setQ} placeholder={t('common.searchPlaceholder')} />
        </div>
        <Btn variant="primary" icon="plus" onClick={() => setAdmitOpen(true)}>{t('adm.admit')}</Btn>
      </div>

      <Card className="flush">
        {list.error ? <Empty>{list.error}</Empty> : (
          <Table
            rowKey={(r) => r.id}
            columns={[
              { key: 'p', label: t('common.patient'), render: (r) => (
                <div>
                  <div style={{ fontWeight: 500 }}>{pick(lang, r, 'first')} {pick(lang, r, 'last')}</div>
                  <div className="tiny dim mono">{r.mrn} · {r.age} {t('common.years')}</div>
                </div>
              ) },
              { key: 'bed', label: t('common.bed'), render: (r) => <div><span className="mono tiny">{r.bed_code || '—'}</span><div className="tiny dim">{pick(lang, r, 'dept')}</div></div> },
              { key: 'doc', label: t('adm.attending'), render: (r) => <span className="tiny">{pick(lang, r, 'doctor') || '—'}</span> },
              { key: 'in', label: t('adm.admitDate'), render: (r) => <span className="tiny">{fmtDate(r.admitted_at, lang, false)}</span> },
              { key: 'los', label: t('adm.los'), render: (r) => <span className="num tiny">{r.los_days} {t('common.days')}</span> },
              { key: 'dx', label: t('adm.diagnosis'), render: (r) => <span className="tiny">{pick(lang, r, 'diagnosis') || '—'}</span> },
              { key: 'orders', label: t('adm.openOrders'), render: (r) => r.open_orders ? <Badge tone="violet">{r.open_orders}</Badge> : <span className="dim tiny">0</span> },
              { key: 'act', label: t('common.actions'), render: (r) => r.status === 'active' ? (
                <div className="row" style={{ gap: 6 }}>
                  <Btn size="sm" variant="blue" onClick={(e) => { e.stopPropagation(); setTransferFor(r); }}>{t('adm.transfer')}</Btn>
                  <Btn size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); setDischargeFor(r); setSummary(''); }}>{t('adm.dischargeAction')}</Btn>
                </div>
              ) : <span className="tiny dim">{r.discharged_at ? fmtDate(r.discharged_at, lang, false) : ''}</span> }
            ]}
            rows={rows}
            empty={t('common.noData')}
          />
        )}
      </Card>

      <Modal open={admitOpen} title={t('adm.newAdmission')} onClose={() => setAdmitOpen(false)}
        footer={<><Btn variant="ghost" onClick={() => setAdmitOpen(false)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" icon="check" disabled={busy} onClick={doAdmit}>{t('adm.admit')}</Btn></>}>
        <div className="col" style={{ gap: 11 }}>
          <Field label={t('adm.selectPatient')}>
            <PatientSelect value={form.patientId} onChange={(v) => setForm({ ...form, patientId: v })}
              patients={patients.data || []} lang={lang} placeholder={t('common.select')} searchPlaceholder={t('common.searchPlaceholder')} />
          </Field>
          <div className="form-grid">
            <Field label={t('adm.selectBed')}>
              <Select value={form.bedId} onChange={(e) => setForm({ ...form, bedId: e.target.value })} placeholder={t('beds.selectBed')}
                options={freeBeds.map((b) => ({ value: b.id, label: `${b.code} · ${pick(lang, b, 'dept')} · ${t('beds.kind.' + b.kind)}` }))} />
            </Field>
            <Field label={t('adm.selectDoctor')}>
              <Select value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value })} placeholder={t('common.select')}
                options={(doctors.data || []).map((d) => ({ value: d.id, label: `${pick(lang, d, 'name')} — ${pick(lang, d, 'specialty')}` }))} />
            </Field>
            <Field label={t('adm.type')}>
              <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}
                options={['elective', 'er', 'transfer'].map((x) => ({ value: x, label: t('adm.type.' + x) }))} />
            </Field>
            <Field label={t('adm.diagnosis') + ' (AR)'}><Input value={form.diagnosis_ar} onChange={(e) => setForm({ ...form, diagnosis_ar: e.target.value })} /></Field>
            <Field label={t('adm.diagnosis') + ' (EN)'} className="span2"><Input value={form.diagnosis_en} onChange={(e) => setForm({ ...form, diagnosis_en: e.target.value })} /></Field>
          </div>
        </div>
      </Modal>

      <Modal open={!!dischargeFor} title={t('adm.dischargeAction')} onClose={() => setDischargeFor(null)}
        footer={<><Btn variant="ghost" onClick={() => setDischargeFor(null)}>{t('common.cancel')}</Btn>
          <Btn variant="danger" disabled={busy} onClick={doDischarge}>{t('adm.confirmDischarge')}</Btn></>}>
        {dischargeFor ? (
          <div className="col" style={{ gap: 10 }}>
            <div className="row between">
              <div>
                <div style={{ fontWeight: 600 }}>{pick(lang, dischargeFor, 'first')} {pick(lang, dischargeFor, 'last')}</div>
                <div className="tiny dim mono">{dischargeFor.mrn} · {dischargeFor.bed_code}</div>
              </div>
              <Badge tone="blue">{sinceText(dischargeFor.admitted_at, t, lang)}</Badge>
            </div>
            <div className="tiny dim">{t('adm.dischargeHint')}</div>
            <Field label={t('adm.summary')}>
              <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} placeholder={t('adm.summaryPlaceholder')} />
            </Field>
          </div>
        ) : null}
      </Modal>

      <Modal open={!!transferFor} title={t('adm.transfer')} onClose={() => setTransferFor(null)}
        footer={<><Btn variant="ghost" onClick={() => setTransferFor(null)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" disabled={busy || !targetBed} onClick={doTransfer}>{t('adm.transfer')}</Btn></>}>
        <div className="col" style={{ gap: 11 }}>
          <Field label={t('adm.transferTo')}>
            <Select value={targetBed} onChange={(e) => setTargetBed(e.target.value)} placeholder={t('beds.selectBed')}
              options={freeBedsForTransfer.map((b) => ({ value: b.id, label: `${b.code} · ${pick(lang, b, 'dept')} · ${t('beds.kind.' + b.kind)}` }))} />
          </Field>
          <Field label={t('adm.reason')}><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </div>
      </Modal>
    </div>
  );
}
