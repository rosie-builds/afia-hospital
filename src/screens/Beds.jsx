import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context';
import { useRpc, rpc } from '../api';
import { Card, Badge, Btn, Sheet, Modal, Field, Select, Textarea, Input, Empty, Icon, bedTone, useToast } from '../components/ui';
import PatientSelect from '../components/PatientSelect';
import { pick, fmtDate, sinceText } from '../i18n';

const STATUSES = ['available', 'cleaning', 'reserved', 'maintenance'];

export default function Beds() {
  const { t, lang, tick, refresh, notify, nav, go } = useApp();
  const board = useRpc('beds.board', {}, [tick]);
  const patients = useRpc('patients.list', { limit: 400 }, [tick]);
  const doctors = useRpc('doctors.list', {}, [tick]);
  const [bed, setBed] = useState(null);
  const [wall, setWall] = useState(false);
  const [dischargeOpen, setDischargeOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [summary, setSummary] = useState('');
  const [targetBed, setTargetBed] = useState('');
  const [reason, setReason] = useState('');
  const [form, setForm] = useState({ patientId: null, doctorId: '', type: 'elective', diagnosis_ar: '', diagnosis_en: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (nav && nav.screen === 'beds') setBed(null);
  }, [nav]);

  useEffect(() => {
    if (!wall) return;
    const i = setInterval(refresh, 30000);
    return () => clearInterval(i);
  }, [wall, refresh]);

  const depts = board.data || [];
  const availableBeds = useMemo(() => {
    const out = [];
    depts.forEach((d) => d.beds.forEach((b) => {
      if (b.status !== 'occupied' && b.id !== (bed && bed.id)) out.push({ ...b, deptName: pick(lang, d.dept, 'name'), accent: d.dept.accent });
    }));
    return out;
  }, [depts, bed, lang]);

  const openBed = (b, dept) => {
    setBed({ ...b, dept });
    setForm({ patientId: null, doctorId: '', type: 'elective', diagnosis_ar: '', diagnosis_en: '' });
  };

  const doAdmit = async () => {
    if (!form.patientId) return notify(t('adm.selectPatient'), 'err');
    setBusy(true);
    try {
      await rpc('admissions.admit', { patientId: form.patientId, bedId: bed.id, doctorId: Number(form.doctorId) || null, type: form.type, diagnosis_ar: form.diagnosis_ar, diagnosis_en: form.diagnosis_en });
      notify(t('common.saved'));
      setBed(null); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const doStatus = async (status) => {
    try {
      await rpc('beds.setStatus', { bedId: bed.id, status });
      notify(t('common.saved')); setBed(null); refresh();
    } catch (e) { notify(e.message, 'err'); }
  };

  const doDischarge = async () => {
    setBusy(true);
    try {
      await rpc('admissions.discharge', { admissionId: bed.admission.id, summary });
      notify(t('common.saved')); setDischargeOpen(false); setBed(null); setSummary(''); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const doTransfer = async () => {
    if (!targetBed) return notify(t('adm.selectBed'), 'err');
    setBusy(true);
    try {
      await rpc('admissions.transfer', { admissionId: bed.admission.id, toBedId: Number(targetBed), reason });
      notify(t('common.saved')); setTransferOpen(false); setBed(null); setTargetBed(''); setReason(''); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const totalBeds = depts.reduce((a, d) => a + d.beds.length, 0);
  const occupied = depts.reduce((a, d) => a + d.beds.filter((b) => b.status === 'occupied').length, 0);

  if (board.error) return <Empty>{board.error}</Empty>;
  if (!board.data) return <Empty>{t('common.loading')}</Empty>;

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between wrap" style={{ gap: 10 }}>
        <div className="legend">
          {['available', 'occupied', 'cleaning', 'reserved', 'maintenance'].map((s) => (
            <span key={s}>
              <span className="dot" style={{ background: { available: 'var(--mint)', occupied: 'var(--blue)', cleaning: 'var(--amber)', reserved: 'var(--violet)', maintenance: '#5b7086' }[s] }} />
              {t('beds.status.' + s)}
            </span>
          ))}
        </div>
        <div className="row" style={{ gap: 9 }}>
          <span className="badge mint"><span className="num">{occupied}/{totalBeds}</span></span>
          <Btn size="sm" icon="scan" onClick={() => setWall(true)}>{t('beds.occupancyScreen')}</Btn>
        </div>
      </div>

      {depts.map((d) => {
        const occ = d.beds.filter((b) => b.status === 'occupied').length;
        const pct = d.beds.length ? Math.round((occ / d.beds.length) * 100) : 0;
        return (
          <div className="dept-block" key={d.dept.id}>
            <div className="dept-head">
              <span className="dept-bar" style={{ background: d.dept.accent }} />
              <div className="grow">
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{pick(lang, d.dept, 'name')}</div>
                <div className="tiny dim">{t('beds.floor')} {d.dept.floor} · {d.dept.phone} · {d.beds.length} {t('dash.beds')}</div>
              </div>
              <div className="row" style={{ gap: 9, width: 190 }}>
                <div className="bar-track grow"><div className="bar-fill" style={{ width: `${pct}%`, background: d.dept.accent }} /></div>
                <span className="num tiny" style={{ width: 52, textAlign: 'end' }}>{occ}/{d.beds.length}</span>
              </div>
            </div>
            <div className="beds-grid">
              {d.beds.length === 0 ? <Empty>{t('beds.noBeds')}</Empty> : d.beds.map((b) => (
                <button key={b.id} className={'bed ' + b.status} onClick={() => openBed(b, d.dept)}>
                  <div className="row between">
                    <span className="bed-code">{b.code}</span>
                    <span className="dot" style={{ background: { available: 'var(--mint)', occupied: 'var(--blue)', cleaning: 'var(--amber)', reserved: 'var(--violet)', maintenance: '#5b7086' }[b.status] }} />
                  </div>
                  <div className="bed-who">
                    {b.admission ? pick(lang, b.admission, 'name') : t('beds.status.' + b.status)}
                  </div>
                  <div className="bed-meta">
                    {b.admission ? `${t('beds.since')} ${sinceText(b.admission.admitted_at, t, lang)}` : t('beds.kind.' + b.kind)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        );
      })}

      <Sheet open={!!bed} title={bed ? `${bed.code} · ${pick(lang, bed.dept, 'name')}` : ''} onClose={() => setBed(null)}
        footer={bed && bed.status === 'occupied'
          ? <>
            <Btn variant="danger" icon="door" onClick={() => setDischargeOpen(true)}>{t('beds.dischargePatient')}</Btn>
            <Btn variant="blue" icon="arrowRight" onClick={() => setTransferOpen(true)}>{t('beds.transferBed')}</Btn>
          </>
          : null}>
        {bed ? (
          <div className="col" style={{ gap: 14 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <Badge tone={bedTone[bed.status]}>{t('beds.status.' + bed.status)}</Badge>
              <Badge>{t('beds.kind.' + bed.kind)}</Badge>
              <Badge className="grey">{pick(lang, bed.dept, 'name')}</Badge>
            </div>

            {bed.admission ? (
              <Card title={t('patients.file')} bodyStyle={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="row between">
                  <div>
                    <div style={{ fontWeight: 600 }}>{pick(lang, bed.admission, 'name')}</div>
                    <div className="tiny dim mono">{bed.admission.mrn}</div>
                  </div>
                  <Btn size="sm" variant="ghost" icon="arrowRight" onClick={() => { setBed(null); go('patients', { mrn: bed.admission.mrn }); }}>{t('patients.file')}</Btn>
                </div>
                <dl className="kv">
                  <dt>{t('adm.attending')}</dt><dd>{pick(lang, bed.admission, 'doctor') || '—'}</dd>
                  <dt>{t('adm.admitDate')}</dt><dd>{fmtDate(bed.admission.admitted_at, lang)}</dd>
                  <dt>{t('adm.los')}</dt><dd>{sinceText(bed.admission.admitted_at, t, lang)}</dd>
                  <dt>{t('adm.type')}</dt><dd>{t('adm.type.' + bed.admission.type)}</dd>
                </dl>
              </Card>
            ) : (
              <Card title={t('beds.admitPatient')} bodyStyle={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                <Field label={t('adm.selectPatient')}>
                  <PatientSelect value={form.patientId} onChange={(v) => setForm({ ...form, patientId: v })}
                    patients={patients.data || []} lang={lang} placeholder={t('common.select')} searchPlaceholder={t('common.searchPlaceholder')} />
                </Field>
                <div className="form-grid">
                  <Field label={t('adm.selectDoctor')}>
                    <Select value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value })}
                      options={(doctors.data || []).map((d) => ({ value: d.id, label: `${pick(lang, d, 'name')} — ${pick(lang, d, 'specialty')}` }))} placeholder={t('common.select')} />
                  </Field>
                  <Field label={t('adm.type')}>
                    <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}
                      options={['elective', 'er', 'transfer'].map((x) => ({ value: x, label: t('adm.type.' + x) }))} />
                  </Field>
                  <Field label={t('adm.diagnosis') + ' (AR)'}>
                    <Input value={form.diagnosis_ar} onChange={(e) => setForm({ ...form, diagnosis_ar: e.target.value })} />
                  </Field>
                  <Field label={t('adm.diagnosis') + ' (EN)'}>
                    <Input value={form.diagnosis_en} onChange={(e) => setForm({ ...form, diagnosis_en: e.target.value })} />
                  </Field>
                </div>
                <Btn variant="primary" icon="check" disabled={busy || !form.patientId} onClick={doAdmit}>{t('beds.admitPatient')}</Btn>
              </Card>
            )}

            <Card title={t('beds.setStatus')} bodyStyle={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {STATUSES.map((s) => (
                <Btn key={s} size="sm" variant={bed.status === s ? 'primary' : ''} disabled={bed.status === s || bed.status === 'occupied'} onClick={() => doStatus(s)}>
                  {t('beds.status.' + s)}
                </Btn>
              ))}
            </Card>
          </div>
        ) : null}
      </Sheet>

      <Modal open={dischargeOpen} title={t('beds.dischargePatient')} onClose={() => setDischargeOpen(false)}
        footer={<><Btn variant="ghost" onClick={() => setDischargeOpen(false)}>{t('common.cancel')}</Btn>
          <Btn variant="danger" disabled={busy} onClick={doDischarge}>{t('adm.confirmDischarge')}</Btn></>}>
        <div className="col" style={{ gap: 10 }}>
          <div className="tiny dim">{t('adm.dischargeHint')}</div>
          <Field label={t('adm.summary')}>
            <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} placeholder={t('adm.summaryPlaceholder')} />
          </Field>
        </div>
      </Modal>

      <Modal open={transferOpen} title={t('beds.transferBed')} onClose={() => setTransferOpen(false)}
        footer={<><Btn variant="ghost" onClick={() => setTransferOpen(false)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" disabled={busy || !targetBed} onClick={doTransfer}>{t('adm.transfer')}</Btn></>}>
        <div className="col" style={{ gap: 11 }}>
          <Field label={t('adm.transferTo')}>
            <Select value={targetBed} onChange={(e) => setTargetBed(e.target.value)} placeholder={t('beds.selectBed')}
              options={availableBeds.map((b) => ({ value: b.id, label: `${b.code} · ${b.deptName} · ${t('beds.kind.' + b.kind)}` }))} />
          </Field>
          <Field label={t('adm.reason')}>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
      </Modal>

      {wall ? (
        <div style={{ position: 'fixed', inset: 0, background: '#050a0e', zIndex: 70, padding: 22, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
          <div className="row between" style={{ marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{t('beds.occupancyScreen')}</div>
              <div className="dim tiny">{new Date().toLocaleTimeString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })} · {t('common.refresh')} 30s</div>
            </div>
            <div className="row" style={{ gap: 10 }}>
              <Badge tone="mint"><span className="num">{occupied}/{totalBeds}</span></Badge>
              <Btn icon="x" onClick={() => setWall(false)}>{t('common.close')}</Btn>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 18, flex: 1, gridAutoRows: 'minmax(190px, 1fr)', alignContent: 'start' }}>
            {depts.map((d) => {
              const occ = d.beds.filter((b) => b.status === 'occupied').length;
              const pct = d.beds.length ? Math.round((occ / d.beds.length) * 100) : 0;
              return (
                <div key={d.dept.id} className="card" style={{ borderColor: 'var(--line-2)', padding: '18px 20px' }}>
                  <div className="row between" style={{ marginBottom: 12 }}>
                    <div style={{ fontWeight: 600, color: d.dept.accent, fontSize: 20 }}>{pick(lang, d.dept, 'name')}</div>
                    <div className="num" style={{ fontSize: 24, fontWeight: 600 }}>{occ}<span className="dim" style={{ fontSize: 14 }}>/{d.beds.length}</span></div>
                  </div>
                  <div className="bar-track" style={{ marginBottom: 14, height: 9 }}><div className="bar-fill" style={{ width: `${pct}%`, background: d.dept.accent }} /></div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 8 }}>
                    {d.beds.map((b) => (
                      <div key={b.id} title={b.admission ? pick(lang, b.admission, 'name') : t('beds.status.' + b.status)}
                        style={{
                          padding: '9px 4px', borderRadius: 8, textAlign: 'center', fontSize: 12.5, fontFamily: 'var(--mono)',
                          border: '1px solid ' + ({ available: 'rgba(46,230,168,.35)', occupied: 'rgba(91,140,255,.4)', cleaning: 'rgba(247,185,85,.35)', reserved: 'rgba(167,139,250,.35)', maintenance: '#2a3a4a' }[b.status]),
                          background: { available: 'rgba(46,230,168,.09)', occupied: 'rgba(91,140,255,.13)', cleaning: 'rgba(247,185,85,.1)', reserved: 'rgba(167,139,250,.1)', maintenance: 'transparent' }[b.status],
                          color: { available: '#8df7cd', occupied: '#b3c8ff', cleaning: '#ffd9a0', reserved: '#cdbcff', maintenance: '#5b7086' }[b.status]
                        }}>{b.code}</div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="row between" style={{ marginTop: 18, fontSize: 12.5 }}>
            <div className="legend">
              {['available', 'occupied', 'cleaning', 'reserved', 'maintenance'].map((s2) => (
                <span key={s2}><span className="dot" style={{ background: { available: 'var(--mint)', occupied: 'var(--blue)', cleaning: 'var(--amber)', reserved: 'var(--violet)', maintenance: '#5b7086' }[s2] }} />{t('beds.status.' + s2)}</span>
              ))}
            </div>
            <div className="dim">{t('beds.occupancyScreen')} · <span className="num">{Math.round((occupied / (totalBeds || 1)) * 100)}%</span></div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
