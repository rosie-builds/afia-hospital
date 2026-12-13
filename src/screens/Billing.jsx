import React, { useMemo, useState } from 'react';
import { useApp } from '../context';
import { useRpc, rpc } from '../api';
import { Card, Badge, Btn, Table, Sheet, Modal, Field, Input, Select, SearchBox, Empty, Tabs, Stat } from '../components/ui';
import PatientSelect from '../components/PatientSelect';
import { pick, fmtDate, fmtMoney } from '../i18n';

const METHODS = ['cash', 'card', 'insurance', 'transfer'];
const CATS = ['room', 'service', 'lab', 'medication', 'procedure'];
const STATUS_TONE = { paid: 'mint', partial: 'amber', open: 'red' };

export default function Billing() {
  const { t, lang, tick, refresh, notify } = useApp();
  const [tab, setTab] = useState('invoices');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [openId, setOpenId] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', method: 'cash', reference: '' });
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ patientId: null, items: [{ desc_ar: '', desc_en: '', category: 'service', qty: 1, unit_price: '' }] });
  const [insurerEdit, setInsurerEdit] = useState(null);
  const [coverage, setCoverage] = useState('');
  const [busy, setBusy] = useState(false);

  const summary = useRpc('billing.summary', {}, [tick]);
  const invoices = useRpc('invoices.list', { q, status }, [tick, q, status]);
  const insurers = useRpc('insurers.list', {}, [tick]);
  const patients = useRpc('patients.list', { limit: 400 }, [tick]);
  const detail = useRpc('invoices.get', { id: openId }, [tick, openId]);

  const rows = invoices.data || [];
  const inv = detail.data && detail.data.invoice;

  const addPayment = async () => {
    const amount = Number(payForm.amount);
    if (!(amount > 0)) return notify(t('common.amount'), 'err');
    setBusy(true);
    try {
      await rpc('payments.add', { invoiceId: openId, amount, method: payForm.method, reference: payForm.reference });
      notify(t('common.saved')); setPayForm({ amount: '', method: 'cash', reference: '' }); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const createInvoice = async () => {
    if (!form.patientId) return notify(t('adm.selectPatient'), 'err');
    const items = form.items.filter((i) => i.desc_ar && Number(i.unit_price) > 0);
    if (!items.length) return notify(t('bil.items'), 'err');
    setBusy(true);
    try {
      const r = await rpc('invoices.create', {
        patientId: form.patientId,
        items: items.map((i) => ({ desc_ar: i.desc_ar, desc_en: i.desc_en || i.desc_ar, category: i.category, qty: Number(i.qty) || 1, unit_price: Number(i.unit_price) }))
      });
      notify(t('common.saved')); setNewOpen(false);
      setForm({ patientId: null, items: [{ desc_ar: '', desc_en: '', category: 'service', qty: 1, unit_price: '' }] });
      refresh(); setOpenId(r.id);
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const saveCoverage = async () => {
    setBusy(true);
    try {
      await rpc('insurers.update', { id: insurerEdit.id, coverage: Number(coverage) });
      notify(t('common.saved')); setInsurerEdit(null); refresh();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const totals = summary.data ? summary.data.totals : { billed: 0, collected: 0, outstanding: 0, insurance_share: 0, open_count: 0, paid_count: 0 };
  const newTotal = useMemo(() => form.items.reduce((a, i) => a + (Number(i.qty) || 0) * (Number(i.unit_price) || 0), 0), [form.items]);

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="kpi-grid">
        <Stat label={t('bil.billed')} value={fmtMoney(totals.billed)} small={t('common.egp')} accent="var(--blue)" icon="receipt" />
        <Stat label={t('bil.collected')} value={fmtMoney(totals.collected)} small={t('common.egp')} accent="var(--mint)" icon="check" hint={`${totals.paid_count} ${t('bil.status.paid')}`} />
        <Stat label={t('bil.outstanding')} value={fmtMoney(totals.outstanding)} small={t('common.egp')} accent="var(--amber)" icon="alert" hint={`${totals.open_count} ${t('bil.status.open')}`} />
        <Stat label={t('dash.insurancePending')} value={fmtMoney(totals.insurance_share)} small={t('common.egp')} accent="var(--violet)" icon="building" />
      </div>

      <div className="row between wrap" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <Tabs value={tab} onChange={setTab} items={[{ value: 'invoices', label: t('bil.invoices'), count: rows.length }, { value: 'insurers', label: t('bil.insurers') }]} />
          {tab === 'invoices' ? (
            <>
              <Tabs value={status} onChange={setStatus} items={[
                { value: 'all', label: t('common.all') }, { value: 'open', label: t('bil.status.open') },
                { value: 'partial', label: t('bil.status.partial') }, { value: 'paid', label: t('bil.status.paid') }
              ]} />
              <SearchBox value={q} onChange={setQ} placeholder={t('common.searchPlaceholder')} />
            </>
          ) : null}
        </div>
        {tab === 'invoices' ? <Btn variant="primary" icon="plus" onClick={() => setNewOpen(true)}>{t('bil.newInvoice')}</Btn> : null}
      </div>

      {tab === 'invoices' ? (
        <Card className="flush">
          <Table rowKey={(r) => r.id} onRowClick={(r) => { setOpenId(r.id); setPayForm({ amount: '', method: 'cash', reference: '' }); }} columns={[
            { key: 'number', label: t('bil.number'), render: (r) => <span className="mono tiny">{r.number}</span> },
            { key: 'p', label: t('common.patient'), render: (r) => <div><div>{pick(lang, r, 'first')} {pick(lang, r, 'last')}</div><div className="tiny dim mono">{r.mrn}</div></div> },
            { key: 'ins', label: t('patients.insurance'), render: (r) => r.insurer_ar ? <Badge tone="violet">{pick(lang, r, 'insurer')}</Badge> : <span className="dim tiny">{t('patients.noInsurance')}</span> },
            { key: 'issued', label: t('bil.issued'), render: (r) => <span className="tiny">{fmtDate(r.issued_at, lang, false)}</span> },
            { key: 'total', label: t('bil.total'), align: 'right', render: (r) => <span className="num">{fmtMoney(r.total)}</span> },
            { key: 'paid', label: t('bil.paid'), align: 'right', render: (r) => <span className="num" style={{ color: 'var(--mint)' }}>{fmtMoney(r.paid)}</span> },
            { key: 'bal', label: t('bil.balance'), align: 'right', render: (r) => <span className="num" style={{ color: r.balance > 0 ? 'var(--amber)' : 'var(--txt-3)' }}>{fmtMoney(r.balance)}</span> },
            { key: 'st', label: t('common.status'), render: (r) => <Badge tone={STATUS_TONE[r.status]}>{t('bil.status.' + r.status)}</Badge> }
          ]} rows={rows} empty={t('common.noData')} />
        </Card>
      ) : (
        <Card className="flush">
          <Table rowKey={(r) => r.id} columns={[
            { key: 'name', label: t('bil.insurers'), render: (r) => <span style={{ fontWeight: 500 }}>{pick(lang, r, 'name')}</span> },
            { key: 'cov', label: t('bil.coverage'), render: (r) => <Badge tone="violet">{r.coverage}%</Badge> },
            { key: 'pat', label: t('patients.count'), align: 'right', render: (r) => <span className="num">{r.patients}</span> },
            { key: 'phone', label: t('common.phone'), render: (r) => <span className="mono tiny">{r.phone}</span> },
            { key: 'act', label: '', render: (r) => <Btn size="sm" icon="edit" onClick={(e) => { e.stopPropagation(); setInsurerEdit(r); setCoverage(String(r.coverage)); }}>{t('bil.coverage')}</Btn> }
          ]} rows={insurers.data || []} empty={t('common.noData')} />
        </Card>
      )}

      <Sheet open={!!openId} title={inv ? `${inv.number}` : t('bil.invoices')} onClose={() => setOpenId(null)}
        footer={inv && inv.balance > 0.5 ? <Btn variant="primary" icon="check" disabled={busy} onClick={addPayment}>{t('bil.addPayment')}</Btn> : null}>
        {!inv ? <Empty>{t('common.loading')}</Empty> : (
          <div className="col" style={{ gap: 13 }}>
            <div className="row between">
              <div>
                <div style={{ fontWeight: 600 }}>{pick(lang, inv, 'first')} {pick(lang, inv, 'last')}</div>
                <div className="tiny dim"><span className="mono">{inv.mrn}</span></div>
                <div className="tiny dim">{fmtDate(inv.issued_at, lang)}</div>
              </div>
              <Badge tone={STATUS_TONE[inv.status]}>{t('bil.status.' + inv.status)}</Badge>
            </div>

            <div className="row" style={{ gap: 10 }}>
              <div className="card grow" style={{ padding: 10 }}>
                <div className="tiny dim">{t('bil.total')}</div>
                <div className="num" style={{ fontSize: 18 }}>{fmtMoney(inv.total)}</div>
              </div>
              <div className="card grow" style={{ padding: 10 }}>
                <div className="tiny dim">{t('bil.paid')}</div>
                <div className="num" style={{ fontSize: 18, color: 'var(--mint)' }}>{fmtMoney(inv.paid)}</div>
              </div>
              <div className="card grow" style={{ padding: 10 }}>
                <div className="tiny dim">{t('bil.balance')}</div>
                <div className="num" style={{ fontSize: 18, color: inv.balance > 0 ? 'var(--amber)' : 'var(--txt-3)' }}>{fmtMoney(inv.balance)}</div>
              </div>
            </div>

            <div className="tiny dim">
              {t('bil.insuranceShare')}: {fmtMoney(inv.insurer_share)} · {t('bil.patientShare')}: {fmtMoney(inv.patient_share)}
              {inv.coverage ? ` (${inv.coverage}%)` : ''}
            </div>

            <Card title={t('bil.items')} bodyStyle={{ padding: 0 }}>
              <Table rowKey={(r) => r.id} columns={[
                { key: 'd', label: t('bil.description'), render: (r) => <span className="tiny">{pick(lang, r, 'desc')}</span> },
                { key: 'c', label: t('rep.colCategory'), render: (r) => <Badge>{t('bil.category.' + r.category)}</Badge> },
                { key: 'q', label: t('bil.qty'), align: 'right', render: (r) => <span className="num tiny">{r.qty}</span> },
                { key: 'u', label: t('bil.unitPrice'), align: 'right', render: (r) => <span className="num tiny">{fmtMoney(r.unit_price)}</span> },
                { key: 't', label: t('bil.total'), align: 'right', render: (r) => <span className="num tiny">{fmtMoney(r.qty * r.unit_price)}</span> }
              ]} rows={detail.data.items} empty={t('common.noData')} />
            </Card>

            <Card title={t('bil.payments')} bodyStyle={{ padding: 0 }}>
              <Table rowKey={(r) => r.id} columns={[
                { key: 'at', label: t('common.date'), render: (r) => <span className="tiny">{fmtDate(r.paid_at, lang)}</span> },
                { key: 'm', label: t('common.method'), render: (r) => <Badge tone={r.method === 'insurance' ? 'violet' : r.method === 'card' ? 'blue' : 'mint'}>{t('bil.method.' + r.method)}</Badge> },
                { key: 'ref', label: t('bil.reference'), render: (r) => <span className="mono tiny">{r.reference || '—'}</span> },
                { key: 'a', label: t('common.amount'), align: 'right', render: (r) => <span className="num">{fmtMoney(r.amount)}</span> }
              ]} rows={detail.data.payments} empty={t('common.noData')} />
            </Card>

            {inv.balance > 0.5 ? (
              <Card title={t('bil.addPayment')} bodyStyle={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="form-grid">
                  <Field label={t('common.amount')}><Input type="number" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} placeholder={String(Math.round(inv.balance))} /></Field>
                  <Field label={t('common.method')}>
                    <Select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} options={METHODS.map((m) => ({ value: m, label: t('bil.method.' + m) }))} />
                  </Field>
                  <Field label={t('bil.reference')} className="span2"><Input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} /></Field>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <Btn size="sm" variant="ghost" onClick={() => setPayForm({ ...payForm, amount: String(Math.round(inv.balance)) })}>{t('bil.balance')}: {fmtMoney(inv.balance)}</Btn>
                </div>
              </Card>
            ) : null}
          </div>
        )}
      </Sheet>

      <Modal open={newOpen} title={t('bil.newInvoice')} onClose={() => setNewOpen(false)} wide
        footer={<><span className="num" style={{ marginInlineEnd: 'auto' }}>{t('common.total')}: {fmtMoney(newTotal)}</span>
          <Btn variant="ghost" onClick={() => setNewOpen(false)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" icon="check" disabled={busy} onClick={createInvoice}>{t('common.save')}</Btn></>}>
        <div className="col" style={{ gap: 12 }}>
          <Field label={t('adm.selectPatient')}>
            <PatientSelect value={form.patientId} onChange={(v) => setForm({ ...form, patientId: v })}
              patients={patients.data || []} lang={lang} placeholder={t('common.select')} searchPlaceholder={t('common.searchPlaceholder')} />
          </Field>
          <div className="col" style={{ gap: 8 }}>
            {form.items.map((it, idx) => (
              <div key={idx} className="row" style={{ gap: 7, alignItems: 'flex-end' }}>
                <Field label={idx === 0 ? t('bil.description') : ''} className="grow"><Input value={it.desc_ar} onChange={(e) => { const items = [...form.items]; items[idx] = { ...it, desc_ar: e.target.value }; setForm({ ...form, items }); }} /></Field>
                <Field label={idx === 0 ? t('rep.colCategory') : ''}>
                  <Select style={{ width: 118 }} value={it.category} onChange={(e) => { const items = [...form.items]; items[idx] = { ...it, category: e.target.value }; setForm({ ...form, items }); }}
                    options={CATS.map((c) => ({ value: c, label: t('bil.category.' + c) }))} />
                </Field>
                <Field label={idx === 0 ? t('bil.qty') : ''}><Input style={{ width: 70 }} type="number" value={it.qty} onChange={(e) => { const items = [...form.items]; items[idx] = { ...it, qty: e.target.value }; setForm({ ...form, items }); }} /></Field>
                <Field label={idx === 0 ? t('bil.unitPrice') : ''}><Input style={{ width: 110 }} type="number" value={it.unit_price} onChange={(e) => { const items = [...form.items]; items[idx] = { ...it, unit_price: e.target.value }; setForm({ ...form, items }); }} /></Field>
                <Btn size="sm" variant="ghost" icon="x" onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })} />
              </div>
            ))}
            <div>
              <Btn size="sm" icon="plus" onClick={() => setForm({ ...form, items: [...form.items, { desc_ar: '', desc_en: '', category: 'service', qty: 1, unit_price: '' }] })}>{t('bil.addItem')}</Btn>
            </div>
          </div>
        </div>
      </Modal>

      <Modal open={!!insurerEdit} title={insurerEdit ? pick(lang, insurerEdit, 'name') : ''} onClose={() => setInsurerEdit(null)}
        footer={<><Btn variant="ghost" onClick={() => setInsurerEdit(null)}>{t('common.cancel')}</Btn>
          <Btn variant="primary" disabled={busy} onClick={saveCoverage}>{t('common.save')}</Btn></>}>
        <Field label={t('bil.coverage') + ' %'}><Input type="number" min="0" max="100" value={coverage} onChange={(e) => setCoverage(e.target.value)} /></Field>
      </Modal>
    </div>
  );
}
