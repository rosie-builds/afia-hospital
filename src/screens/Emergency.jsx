import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context';
import { useRpc, rpc } from '../api';
import { Card, Badge, Btn, Table, Modal, Field, Input, Select, SearchBox, Empty, Tabs, Stat, TriageTag, Icon } from '../components/ui';
import PatientSelect from '../components/PatientSelect';
import { pick, fmtDate, sinceText } from '../i18n';

export default function Emergency() {
  const { t, lang, tick, refresh, notify, go } = useApp();
  const [tab, setTab] = useState('open');
  const [newOpen, setNewOpen] = useState(false);
  const [mode, setMode] = useState('walkin');
  const [form, setForm] = useState({ patientId: null, name_ar: '', name_en: '', gender: 'male', age: '', complaint_ar: '', complaint_en: '', triage: 3 });
  const [admitFor, setAdmitFor] = useState(null);
  const [admitForm, setAdmitForm] = useState({ bedId: '', doctorId: '', diagnosis_ar: '', diagnosis_en: '' });
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());

  const list = useRpc('er.list', { status: tab }, [tick, tab]);
  const patients = useRpc('patients.list', { limit: 400 }, [tick]);
  const beds = useRpc('beds.list', {}, [tick]);
  const doctors = useRpc('doctors.list', {}, [tick]);

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(i); }, []);

  const rows = list.data || [];
  const open = rows.filter((r) => r.status === 'waiting' || r.status === 'in_treatment');
  const waiting = rows.filter((r) => r.status === 'waiting').sort((a, b) => a.triage - b.triage || new Date(a.arrival_at) - new Date(b.arrival_at));
  const inTreatment = rows.filter((r) => r.status === 'in_treatment');
  const critical = open.filter((r) => r.triage <= 2).length;
  const avgWait = open.length ? Math.round(open.reduce((a, r) => a + (now - new Date(r.arrival_at).getTime()) / 60000, 0) / open.length) : 0;
  const freeBeds = useMemo(() => (beds.data || []).filter((b) => b.status !== 'occupied'), [beds.data]);
  const erDocs = (doctors.data || []).filter((d) => d.dept_en === 'Emergency' || d.dept_ar === 'الطوارئ');

  const create = async () => {
    if (mode === 'walkin' && !form.name_ar) return notify(t('common.name'), 'err');
    if (mode === 'existing' && !form.patientId) return notify(t('adm.selectPatient'), 'err');
    setBusy(true);
    try {
      await rpc('er.create', { ...form, patientId: mode === 'existing' ? form.patientId : null, age: Number(form.age) || null });
      notify(t('common.saved')); setNewOpen(false);
      setForm({ patientId: null, name_ar: '', name_en: '', gender: 'male', age: '', complaint_ar: '', complaint_en: '', triage: 3 });
      refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const update = async (id, patch) => {
    try { await rpc('er.update', { id, ...patch }); notify(t('common.saved')); refresh(); }
    catch (e) { notify(e.message, 'err'); }
  };

  const doAdmit = async () => {
    if (!admitForm.bedId) return notify(t('adm.selectBed'), 'err');
    setBusy(true);
    try {
      await rpc('er.admit', { id: admitFor.id, bedId: Number(admitForm.bedId), doctorId: Number(admitForm.doctorId) || admitFor.doctor_id, diagnosis_ar: admitForm.diagnosis_ar || admitFor.complaint_ar, diagnosis_en: admitForm.diagnosis_en || admitFor.complaint_en });
      notify(t('common.saved')); setAdmitFor(null); setAdmitForm({ bedId: '', doctorId: '', diagnosis_ar: '', diagnosis_en: '' }); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="kpi-grid">
        <Stat label={t('er.waiting')} value={waiting.length} accent="var(--amber)" icon="clock" />
        <Stat label={t('dash.erCritical')} value={critical} accent="var(--red)" icon="siren" hint={`${t('er.triage')} 1–2`} />
        <Stat label={t('er.inTreatment')} value={inTreatment.length} accent="var(--blue)" icon="stetho" />
        <Stat label={t('er.avgWait')} value={avgWait} small={t('common.minutes')} accent="var(--violet)" icon="clock" />
      </div>

      <div className="row between wrap" style={{ gap: 10 }}>
        <Tabs value={tab} onChange={setTab} items={[
          { value: 'open', label: t('er.open'), count: open.length },
          { value: 'all', label: t('common.all') },
          { value: 'discharged', label: t('er.discharge') },
          { value: 'admitted', label: t('er.admit') }
        ]} />
        <Btn variant="primary" icon="plus" onClick={() => setNewOpen(true)}>{t('er.newVisit')}</Btn>
      </div>

      {tab === 'open' ? (
        <div className="col" style={{ gap: 14 }}>
          <Card title={t('er.queue')} sub={`${waiting.length}`}>
            {waiting.length === 0 ? <Empty>{t('er.noWaiting')}</Empty> : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 10 }}>
                {waiting.map((v) => (
                  <div key={v.id} className="er-card" data-visit={v.id} style={{
                    border: '1px solid ' + (v.triage <= 2 ? 'rgba(255,95,109,.4)' : 'var(--line)'),
                    background: v.triage <= 2 ? 'rgba(255,95,109,.07)' : 'rgba(255,255,255,.02)',
                    borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8
                  }}>
                    <div className="row between">
                      <div className="row" style={{ gap: 8 }}>
                        <TriageTag level={v.triage} />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13.5 }}>{pick(lang, v, 'name')}</div>
                          <div className="tiny dim">{v.age} {t('common.years')} · {v.gender === 'female' ? t('common.female') : t('common.male')}</div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'end' }}>
                        <div className="num" style={{ fontSize: 15, color: v.triage <= 2 ? 'var(--red)' : 'var(--amber)' }}>{v.wait_min}</div>
                        <div className="tiny dim">{t('common.minutes')}</div>
                      </div>
                    </div>
                    <div className="tiny" style={{ color: 'var(--txt-2)' }}>{pick(lang, v, 'complaint')}</div>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <Select style={{ width: 128, fontSize: 11.5, padding: '5px 8px' }} value={v.doctor_id || ''} placeholder={t('er.assignDoctor')}
                        onChange={(e) => update(v.id, { doctorId: Number(e.target.value) || null })}
                        options={(erDocs.length ? erDocs : doctors.data || []).map((d) => ({ value: d.id, label: pick(lang, d, 'name') }))} />
                      <Btn size="sm" variant="blue" onClick={() => update(v.id, { status: 'in_treatment', room: `ER-${v.id % 6 + 1}` })}>{t('er.startTreatment')}</Btn>
                      <Btn size="sm" onClick={() => { setAdmitFor(v); setAdmitForm({ bedId: '', doctorId: '', diagnosis_ar: v.complaint_ar || '', diagnosis_en: v.complaint_en || '' }); }}>{t('er.admit')}</Btn>
                      <Btn size="sm" variant="ghost" onClick={() => update(v.id, { status: 'left' })}>{t('er.left')}</Btn>
                    </div>
                    <div className="row" style={{ gap: 4 }}>
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button key={lvl} className={'tri ' + (lvl === v.triage ? 'tri-' + lvl : '')}
                          style={{ cursor: 'pointer', border: '1px solid var(--line-2)', background: lvl === v.triage ? undefined : 'transparent', color: lvl === v.triage ? undefined : 'var(--txt-3)' }}
                          onClick={() => update(v.id, { triage: lvl })} title={t('er.level' + lvl)}>{lvl}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title={t('er.inTreatment')} sub={`${inTreatment.length}`} className="flush">
            <Table rowKey={(r) => r.id} columns={[
              { key: 'tr', label: t('er.triage'), render: (r) => <TriageTag level={r.triage} /> },
              { key: 'name', label: t('common.patient'), render: (r) => <div><div>{pick(lang, r, 'name')}</div><div className="tiny dim">{pick(lang, r, 'complaint')}</div></div> },
              { key: 'doc', label: t('common.doctor'), render: (r) => <span className="tiny">{pick(lang, r, 'doctor') || '—'}</span> },
              { key: 'room', label: t('er.room'), render: (r) => <span className="mono tiny">{r.room || '—'}</span> },
              { key: 'arr', label: t('er.arrival'), render: (r) => <span className="tiny dim">{fmtDate(r.arrival_at, lang)}</span> },
              { key: 'act', label: t('common.actions'), render: (r) => (
                <div className="row" style={{ gap: 6 }}>
                  <Btn size="sm" onClick={(e) => { e.stopPropagation(); setAdmitFor(r); setAdmitForm({ bedId: '', doctorId: '', diagnosis_ar: r.complaint_ar || '', diagnosis_en: r.complaint_en || '' }); }}>{t('er.admit')}</Btn>
                  <Btn size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); update(r.id, { status: 'discharged' }); }}>{t('er.discharge')}</Btn>
                </div>
              ) }
            ]} rows={inTreatment} empty={t('common.noData')} />
          </Card>
        </div>
      ) : (
        <Card className="flush">
          <Table rowKey={(r) => r.id} columns={[
            { key: 'tr', label: t('er.triage'), render: (r) => <TriageTag level={r.triage} /> },
            { key: 'name', label: t('common.patient'), render: (r) => <div><div>{pick(lang, r, 'name')}</div><div className="tiny dim">{pick(lang, r, 'complaint')}</div></div> },
            { key: 'arr', label: t('er.arrival'), render: (r) => <span className="tiny dim">{fmtDate(r.arrival_at, lang)}</span> },
            { key: 'st', label: t('common.status'), render: (r) => (
              <Badge tone={r.status === 'waiting' ? 'amber' : r.status === 'in_treatment' ? 'blue' : r.status === 'admitted' ? 'violet' : 'grey'}>
                {t(r.status === 'in_treatment' ? 'er.inTreatment' : r.status === 'waiting' ? 'er.waiting' : r.status === 'admitted' ? 'er.admit' : r.status === 'left' ? 'er.left' : 'er.discharge')}
              </Badge>
            ) },
            { key: 'doc', label: t('common.doctor'), render: (r) => <span className="tiny">{pick(lang, r, 'doctor') || '—'}</span> },
            { key: 'closed', label: t('common.date'), render: (r) => <span className="tiny dim">{r.closed_at ? fmtDate(r.closed_at, lang) : '—'}</span> }
          ]} rows={rows} empty={t('common.noData')} />
        </Card>
      )}

      <Modal open={newOpen} title={t('er.newVisit')} onClose={() => setNewOpen(false)}
        footer={<><Btn variant="ghost" onClick={() => setNewOpen(false)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" icon="check" disabled={busy} onClick={create}>{t('common.save')}</Btn></>}>
        <div className="col" style={{ gap: 11 }}>
          <Tabs value={mode} onChange={setMode} items={[{ value: 'walkin', label: t('er.walkIn') }, { value: 'existing', label: t('er.existingPatient') }]} />
          {mode === 'existing' ? (
            <Field label={t('adm.selectPatient')}>
              <PatientSelect value={form.patientId} onChange={(v) => setForm({ ...form, patientId: v })}
                patients={patients.data || []} lang={lang} placeholder={t('common.select')} searchPlaceholder={t('common.searchPlaceholder')} />
            </Field>
          ) : (
            <div className="form-grid">
              <Field label={t('common.name') + ' (AR)'}><Input value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} /></Field>
              <Field label={t('common.name') + ' (EN)'}><Input value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} /></Field>
              <Field label={t('common.gender')}>
                <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  options={[{ value: 'male', label: t('common.male') }, { value: 'female', label: t('common.female') }]} />
              </Field>
              <Field label={t('common.age')}><Input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} /></Field>
            </div>
          )}
          <div className="form-grid">
            <Field label={t('er.complaint') + ' (AR)'}><Input value={form.complaint_ar} onChange={(e) => setForm({ ...form, complaint_ar: e.target.value })} /></Field>
            <Field label={t('er.complaint') + ' (EN)'}><Input value={form.complaint_en} onChange={(e) => setForm({ ...form, complaint_en: e.target.value })} /></Field>
          </div>
          <Field label={t('er.triage')}>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {[1, 2, 3, 4, 5].map((lvl) => (
                <Btn key={lvl} size="sm" variant={form.triage === lvl ? 'primary' : ''} onClick={() => setForm({ ...form, triage: lvl })}>
                  {lvl} · {t('er.level' + lvl)}
                </Btn>
              ))}
            </div>
          </Field>
        </div>
      </Modal>

      <Modal open={!!admitFor} title={t('er.admit')} onClose={() => setAdmitFor(null)}
        footer={<><Btn variant="ghost" onClick={() => setAdmitFor(null)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" disabled={busy || !admitForm.bedId} onClick={doAdmit}>{t('er.admit')}</Btn></>}>
        {admitFor ? (
          <div className="col" style={{ gap: 11 }}>
            <div className="row between">
              <div>
                <div style={{ fontWeight: 600 }}>{pick(lang, admitFor, 'name')}</div>
                <div className="tiny dim">{pick(lang, admitFor, 'complaint')}</div>
              </div>
              <TriageTag level={admitFor.triage} />
            </div>
            <Field label={t('er.chooseBed')}>
              <Select value={admitForm.bedId} onChange={(e) => setAdmitForm({ ...admitForm, bedId: e.target.value })} placeholder={t('beds.selectBed')}
                options={freeBeds.map((b) => ({ value: b.id, label: `${b.code} · ${pick(lang, b, 'dept')} · ${t('beds.kind.' + b.kind)}` }))} />
            </Field>
            <Field label={t('adm.selectDoctor')}>
              <Select value={admitForm.doctorId} onChange={(e) => setAdmitForm({ ...admitForm, doctorId: e.target.value })} placeholder={t('common.select')}
                options={(doctors.data || []).map((d) => ({ value: d.id, label: `${pick(lang, d, 'name')} — ${pick(lang, d, 'specialty')}` }))} />
            </Field>
            <div className="form-grid">
              <Field label={t('adm.diagnosis') + ' (AR)'}><Input value={admitForm.diagnosis_ar} onChange={(e) => setAdmitForm({ ...admitForm, diagnosis_ar: e.target.value })} /></Field>
              <Field label={t('adm.diagnosis') + ' (EN)'}><Input value={admitForm.diagnosis_en} onChange={(e) => setAdmitForm({ ...admitForm, diagnosis_en: e.target.value })} /></Field>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
