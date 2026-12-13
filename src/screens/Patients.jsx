import React, { useEffect, useState } from 'react';
import { useApp } from '../context';
import { useRpc, rpc } from '../api';
import { Card, Badge, Btn, Table, Sheet, Modal, Field, Input, Select, SearchBox, Empty, Tabs } from '../components/ui';
import { pick, fmtDate, fmtMoney, sinceText } from '../i18n';

const emptyForm = { first_ar: '', last_ar: '', first_en: '', last_en: '', gender: 'male', birth_date: '', phone: '', national_id: '', blood_type: '', insurer_id: '', policy_no: '', allergies: '', address: '' };

export default function Patients() {
  const { t, lang, tick, refresh, notify, nav } = useApp();
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const [tab, setTab] = useState('overview');
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);

  const list = useRpc('patients.list', { q }, [tick, q]);
  const insurers = useRpc('insurers.list', {}, [tick]);
  const detail = useRpc('patients.get', { id: openId }, [tick, openId]);

  useEffect(() => {
    if (nav && nav.mrn && list.data) {
      const found = list.data.find((p) => p.mrn === nav.mrn);
      if (found) { setOpenId(found.id); setTab('overview'); }
    }
  }, [nav, list.data]);

  const rows = list.data || [];
  const p = detail.data && detail.data.patient;

  const create = async () => {
    if (!form.first_ar || !form.last_ar) return notify(t('common.name'), 'err');
    setBusy(true);
    try {
      const r = await rpc('patients.create', { ...form, insurer_id: Number(form.insurer_id) || null });
      notify(t('common.saved'));
      setNewOpen(false); setForm(emptyForm); refresh(); setOpenId(r.id); setTab('overview');
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between wrap" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 10 }}>
          <SearchBox value={q} onChange={setQ} placeholder={t('common.searchPlaceholder')} />
          <span className="badge">{rows.length} {t('patients.count')}</span>
        </div>
        <Btn variant="primary" icon="plus" onClick={() => { setForm(emptyForm); setNewOpen(true); }}>{t('patients.new')}</Btn>
      </div>

      <Card className="flush">
        <Table
          rowKey={(r) => r.id}
          onRowClick={(r) => { setOpenId(r.id); setTab('overview'); }}
          columns={[
            { key: 'mrn', label: t('common.mrn'), render: (r) => <span className="mono tiny">{r.mrn}</span> },
            { key: 'name', label: t('common.name'), render: (r) => (
              <div>
                <div style={{ fontWeight: 500 }}>{pick(lang, r, 'first')} {pick(lang, r, 'last')}</div>
                <div className="tiny dim">{r.gender === 'female' ? t('common.female') : t('common.male')} · {r.age} {t('common.years')}</div>
              </div>
            ) },
            { key: 'phone', label: t('common.phone'), render: (r) => <span className="mono tiny">{r.phone || '—'}</span> },
            { key: 'ins', label: t('patients.insurance'), render: (r) => r.insurer_ar ? <Badge tone="violet">{pick(lang, r, 'insurer')}</Badge> : <span className="dim tiny">{t('patients.noInsurance')}</span> },
            { key: 'status', label: t('common.status'), render: (r) => r.active_admission ? <Badge tone="blue">{t('patients.activeAdmission')}</Badge> : <Badge className="grey">{t('patients.outpatient')}</Badge> },
            { key: 'last', label: t('patients.lastActivity'), render: (r) => <span className="tiny dim">{r.last_activity ? sinceText(r.last_activity, t, lang) : '—'}</span> }
          ]}
          rows={rows}
          empty={t('common.noResults')}
        />
      </Card>

      <Sheet open={!!openId} title={p ? `${pick(lang, p, 'first')} ${pick(lang, p, 'last')}` : t('patients.file')} onClose={() => setOpenId(null)}>
        {detail.error ? <Empty>{detail.error}</Empty> : !p ? <Empty>{t('common.loading')}</Empty> : (
          <div className="col" style={{ gap: 13 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <Badge tone="mint" className="mono">{p.mrn}</Badge>
              <Badge>{p.gender === 'female' ? t('common.female') : t('common.male')}</Badge>
              <Badge>{p.age} {t('common.years')}</Badge>
              {p.blood_type ? <Badge tone="red">{p.blood_type}</Badge> : null}
              {detail.data.admissions.some((a) => a.status === 'active') ? <Badge tone="blue">{t('patients.activeAdmission')}</Badge> : null}
            </div>

            <Tabs value={tab} onChange={setTab} items={[
              { value: 'overview', label: t('patients.demographics') },
              { value: 'admissions', label: t('patients.admissions'), count: detail.data.admissions.length },
              { value: 'orders', label: t('patients.orders'), count: detail.data.orders.length },
              { value: 'invoices', label: t('patients.invoices'), count: detail.data.invoices.length },
              { value: 'vitals', label: t('patients.vitals'), count: detail.data.vitals.length }
            ]} />

            {tab === 'overview' ? (
              <div className="col" style={{ gap: 12 }}>
                <Card title={t('patients.contact')}>
                  <dl className="kv">
                    <dt>{t('common.phone')}</dt><dd className="mono">{p.phone || '—'}</dd>
                    <dt>{t('patients.nationalId')}</dt><dd className="mono">{p.national_id || '—'}</dd>
                    <dt>{t('patients.address')}</dt><dd>{p.address || '—'}</dd>
                    <dt>{t('patients.allergies')}</dt><dd style={{ color: p.allergies ? 'var(--red)' : undefined }}>{p.allergies || '—'}</dd>
                  </dl>
                </Card>
                <Card title={t('patients.insurance')}>
                  <dl className="kv">
                    <dt>{t('patients.insurance')}</dt><dd>{p.insurer_ar ? pick(lang, p, 'insurer') : t('patients.noInsurance')}</dd>
                    <dt>{t('patients.policy')}</dt><dd className="mono">{p.policy_no || '—'}</dd>
                    <dt>{t('bil.coverage')}</dt><dd className="num">{p.coverage ? `${p.coverage}%` : '—'}</dd>
                  </dl>
                </Card>
              </div>
            ) : null}

            {tab === 'admissions' ? (
              <Table rowKey={(r) => r.id} columns={[
                { key: 'bed', label: t('common.bed'), render: (r) => <span className="mono tiny">{r.bed_code || '—'}</span> },
                { key: 'dept', label: t('common.department'), render: (r) => pick(lang, r, 'dept') },
                { key: 'in', label: t('adm.admitDate'), render: (r) => <span className="tiny">{fmtDate(r.admitted_at, lang, false)}</span> },
                { key: 'out', label: t('adm.dischargeDate'), render: (r) => <span className="tiny">{r.discharged_at ? fmtDate(r.discharged_at, lang, false) : '—'}</span> },
                { key: 'st', label: t('common.status'), render: (r) => r.status === 'active' ? <Badge tone="blue">{t('adm.active')}</Badge> : <Badge className="grey">{t('adm.discharged')}</Badge> }
              ]} rows={detail.data.admissions} empty={t('common.noData')} />
            ) : null}

            {tab === 'orders' ? (
              <Table rowKey={(r) => r.id} columns={[
                { key: 'kind', label: t('ord.orderTitle'), render: (r) => <Badge tone="violet">{t('ord.kind.' + r.kind)}</Badge> },
                { key: 'title', label: '', render: (r) => <div><div className="tiny">{pick(lang, r, 'title')}</div><div className="tiny dim">{pick(lang, r, 'doctor')}</div></div> },
                { key: 'pr', label: t('common.priority'), render: (r) => <Badge tone={r.priority === 'stat' ? 'red' : r.priority === 'urgent' ? 'amber' : 'grey'}>{t('ord.priority.' + r.priority)}</Badge> },
                { key: 'st', label: t('common.status'), render: (r) => <span className="tiny dim">{t('ord.' + (r.status === 'active' ? 'open' : r.status))}</span> }
              ]} rows={detail.data.orders} empty={t('common.noData')} />
            ) : null}

            {tab === 'invoices' ? (
              <Table rowKey={(r) => r.id} columns={[
                { key: 'number', label: t('bil.number'), render: (r) => <span className="mono tiny">{r.number}</span> },
                { key: 'issued', label: t('bil.issued'), render: (r) => <span className="tiny">{fmtDate(r.issued_at, lang, false)}</span> },
                { key: 'total', label: t('bil.total'), align: 'right', render: (r) => <span className="num">{fmtMoney(r.total)}</span> },
                { key: 'bal', label: t('bil.balance'), align: 'right', render: (r) => <span className="num" style={{ color: r.balance > 0 ? 'var(--amber)' : 'var(--mint)' }}>{fmtMoney(r.balance)}</span> },
                { key: 'st', label: t('common.status'), render: (r) => <Badge tone={r.status === 'paid' ? 'mint' : r.status === 'partial' ? 'amber' : 'red'}>{t('bil.status.' + r.status)}</Badge> }
              ]} rows={detail.data.invoices} empty={t('common.noData')} />
            ) : null}

            {tab === 'vitals' ? (
              <Table rowKey={(r) => r.id} columns={[
                { key: 'at', label: t('common.date'), render: (r) => <span className="tiny">{fmtDate(r.recorded_at, lang)}</span> },
                { key: 'temp', label: t('ord.temp'), render: (r) => <span className="num tiny">{r.temp}°</span> },
                { key: 'hr', label: t('ord.hr'), render: (r) => <span className="num tiny">{r.hr}</span> },
                { key: 'bp', label: t('ord.bp'), render: (r) => <span className="num tiny">{r.sys}/{r.dia}</span> },
                { key: 'spo2', label: t('ord.spo2'), render: (r) => <span className="num tiny">{r.spo2}%</span> },
                { key: 'by', label: t('ord.givenBy'), render: (r) => <span className="tiny dim">{r.recorded_by}</span> }
              ]} rows={detail.data.vitals} empty={t('common.noData')} />
            ) : null}
          </div>
        )}
      </Sheet>

      <Modal open={newOpen} title={t('patients.new')} onClose={() => setNewOpen(false)} wide
        footer={<><Btn variant="ghost" onClick={() => setNewOpen(false)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" icon="check" disabled={busy} onClick={create}>{t('common.save')}</Btn></>}>
        <div className="form-grid">
          <Field label={t('common.name') + ' (AR)'}><Input value={form.first_ar} onChange={(e) => setForm({ ...form, first_ar: e.target.value })} /></Field>
          <Field label={(lang === 'ar' ? 'اسم العائلة' : 'Family name') + ' (AR)'}><Input value={form.last_ar} onChange={(e) => setForm({ ...form, last_ar: e.target.value })} /></Field>
          <Field label={t('common.name') + ' (EN)'}><Input value={form.first_en} onChange={(e) => setForm({ ...form, first_en: e.target.value })} /></Field>
          <Field label={(lang === 'ar' ? 'اسم العائلة' : 'Family name') + ' (EN)'}><Input value={form.last_en} onChange={(e) => setForm({ ...form, last_en: e.target.value })} /></Field>
          <Field label={t('common.gender')}>
            <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}
              options={[{ value: 'male', label: t('common.male') }, { value: 'female', label: t('common.female') }]} />
          </Field>
          <Field label={t('common.date')}><Input type="date" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} /></Field>
          <Field label={t('common.phone')}><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label={t('patients.nationalId')}><Input value={form.national_id} onChange={(e) => setForm({ ...form, national_id: e.target.value })} /></Field>
          <Field label={t('patients.bloodType')}>
            <Select value={form.blood_type} onChange={(e) => setForm({ ...form, blood_type: e.target.value })} placeholder="—"
              options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => ({ value: b, label: b }))} />
          </Field>
          <Field label={t('patients.insurance')}>
            <Select value={form.insurer_id} onChange={(e) => setForm({ ...form, insurer_id: e.target.value })} placeholder={t('patients.noInsurance')}
              options={(insurers.data || []).map((i) => ({ value: i.id, label: `${pick(lang, i, 'name')} (${i.coverage}%)` }))} />
          </Field>
          <Field label={t('patients.policy')}><Input value={form.policy_no} onChange={(e) => setForm({ ...form, policy_no: e.target.value })} /></Field>
          <Field label={t('patients.allergies')}><Input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} /></Field>
          <Field label={t('patients.address')} className="span2"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
