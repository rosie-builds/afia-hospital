import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context';
import { rpc } from '../api';
import { Card, Badge, Btn, Table, Field, Input, Empty, Tabs } from '../components/ui';
import { pick, fmtDate, fmtMoney, todayStr } from '../i18n';

const REPORTS = [
  { key: 'occupancy', dated: false },
  { key: 'flow', dated: true },
  { key: 'revenue', dated: true },
  { key: 'er', dated: true },
  { key: 'doctors', dated: false },
  { key: 'beds', dated: false },
  { key: 'invoices', dated: true },
  { key: 'discharges', dated: true }
];

const isoish = (v) => (v ? String(v).slice(0, 16).replace('T', ' ') : '');

function csvCell(v) {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export default function Reports() {
  const { t, lang, tick, notify, info } = useApp();
  const [rkey, setRkey] = useState('occupancy');
  const [start, setStart] = useState(todayStr(-29));
  const [end, setEnd] = useState(todayStr(0));
  const [busy, setBusy] = useState(false);

  const def = REPORTS.find((r) => r.key === rkey);
  const [q, setQ] = useState({ data: null, error: null });

  useEffect(() => {
    let alive = true;
    setQ({ data: null, error: null });
    const params = def.dated ? { start, end } : {};
    rpc('reports.' + rkey, params)
      .then((d) => { if (alive) setQ({ data: d, error: null }); })
      .catch((e) => { if (alive) setQ({ data: null, error: e.message || String(e) }); });
    return () => { alive = false; };
  }, [rkey, start, end, tick, def.dated]);

  const sections = useMemo(() => {
    const d = q.data;
    if (!d) return [];
    const num = (v) => (v == null ? '—' : String(v));
    const money = (v) => fmtMoney(v);
    if (rkey === 'occupancy') return [{
      title: t('rep.occupancy'),
      columns: [
        { key: 'dept', label: t('rep.colDept'), get: (r) => pick(lang, r, 'name') },
        { key: 'total', label: t('rep.bedsTotal'), align: 'right', get: (r) => num(r.total) },
        { key: 'occ', label: t('dash.occupied'), align: 'right', get: (r) => num(r.occupied) },
        { key: 'av', label: t('dash.available'), align: 'right', get: (r) => num(r.available) },
        { key: 'cl', label: t('dash.cleaning'), align: 'right', get: (r) => num(r.cleaning) },
        { key: 'rs', label: t('dash.reserved'), align: 'right', get: (r) => num(r.reserved) },
        { key: 'mt', label: t('dash.maintenance'), align: 'right', get: (r) => num(r.maintenance) },
        { key: 'pct', label: t('dash.occupancy'), align: 'right', get: (r) => r.pct + '%' }
      ],
      rows: d
    }];
    if (rkey === 'flow') return [{
      title: t('rep.flow'),
      columns: [
        { key: 'd', label: t('common.date'), get: (r) => r.date, csv: (r) => r.date },
        { key: 'a', label: t('dash.admissions'), align: 'right', get: (r) => num(r.admissions) },
        { key: 'x', label: t('dash.discharges'), align: 'right', get: (r) => num(r.discharges) },
        { key: 'e', label: t('dash.erVisits'), align: 'right', get: (r) => num(r.er_visits) },
        { key: 'r', label: t('dash.revenue'), align: 'right', get: (r) => money(r.revenue) }
      ],
      rows: d
    }];
    if (rkey === 'revenue') return [
      {
        title: t('rep.revenue') + ' — ' + t('common.date'),
        columns: [
          { key: 'd', label: t('common.date'), get: (r) => r.d },
          { key: 'tot', label: t('dash.revenue'), align: 'right', get: (r) => money(r.total) }
        ],
        rows: d.by_day
      },
      {
        title: t('rep.revenue') + ' — ' + t('rep.colCategory'),
        columns: [
          { key: 'c', label: t('rep.colCategory'), get: (r) => t('bil.category.' + r.category) },
          { key: 'tot', label: t('bil.total'), align: 'right', get: (r) => money(r.total) }
        ],
        rows: d.by_category
      },
      {
        title: t('rep.revenue') + ' — ' + t('rep.colMethod'),
        columns: [
          { key: 'm', label: t('rep.colMethod'), get: (r) => t('bil.method.' + r.method) },
          { key: 'tot', label: t('common.total'), align: 'right', get: (r) => money(r.total) }
        ],
        rows: d.by_method
      },
      {
        title: t('rep.revenue') + ' — ' + t('rep.colInsurer'),
        columns: [
          { key: 'i', label: t('rep.colInsurer'), get: (r) => pick(lang, r, 'name') || '—' },
          { key: 'n', label: t('rep.colInvoices'), align: 'right', get: (r) => num(r.invoices) },
          { key: 'tot', label: t('common.total'), align: 'right', get: (r) => money(r.total) }
        ],
        rows: d.by_insurer
      }
    ];
    if (rkey === 'er') return [
      {
        title: t('rep.er') + ' — ' + t('rep.colTriage'),
        columns: [
          { key: 'tr', label: t('rep.colTriage'), get: (r) => `${r.triage} — ${t('er.level' + r.triage)}` },
          { key: 'c', label: t('rep.count'), align: 'right', get: (r) => num(r.count) }
        ],
        rows: d.by_triage
      },
      {
        title: t('rep.er') + ' — ' + t('common.status'),
        columns: [
          { key: 's', label: t('common.status'), get: (r) => r.status },
          { key: 'c', label: t('rep.count'), align: 'right', get: (r) => num(r.count) }
        ],
        rows: d.by_status
      },
      {
        title: t('rep.er') + ' — ' + t('rep.colComplaint'),
        columns: [
          { key: 'c', label: t('rep.colComplaint'), get: (r) => pick(lang, r, 'complaint') },
          { key: 'n', label: t('rep.count'), align: 'right', get: (r) => num(r.count) }
        ],
        rows: d.by_complaint
      }
    ];
    if (rkey === 'doctors') return [{
      title: t('rep.doctors'),
      columns: [
        { key: 'n', label: t('rep.colDoctor'), get: (r) => pick(lang, r, 'name') },
        { key: 'sp', label: t('doc.specialty'), get: (r) => pick(lang, r, 'specialty') },
        { key: 'dp', label: t('rep.colDept'), get: (r) => pick(lang, r, 'dept') },
        { key: 'a', label: t('rep.colActive'), align: 'right', get: (r) => num(r.active_admissions) },
        { key: 'd', label: t('rep.colDischarges'), align: 'right', get: (r) => num(r.discharges_30d) },
        { key: 'o', label: t('doc.openOrders'), align: 'right', get: (r) => num(r.open_orders) },
        { key: 't', label: t('rep.colOrders'), align: 'right', get: (r) => num(r.total_orders) }
      ],
      rows: d
    }];
    if (rkey === 'beds') return [{
      title: t('rep.beds'),
      columns: [
        { key: 'dp', label: t('rep.colDept'), get: (r) => pick(lang, r, 'name') },
        { key: 'b', label: t('rep.colBed'), get: (r) => r.code },
        { key: 'k', label: t('rep.colKind'), get: (r) => t('beds.kind.' + r.kind) },
        { key: 's', label: t('rep.colStatus'), get: (r) => t('beds.status.' + r.status) },
        { key: 'p', label: t('rep.colPatient'), get: (r) => (r.first_ar ? `${pick(lang, r, 'first')} ${pick(lang, r, 'last')}` : '—') },
        { key: 'ad', label: t('rep.colAdmitted'), get: (r) => (r.admitted_at ? fmtDate(r.admitted_at, lang, false) : '—') }
      ],
      rows: d
    }];
    if (rkey === 'invoices') return [{
      title: t('rep.invoices'),
      columns: [
        { key: 'n', label: t('bil.number'), get: (r) => r.number },
        { key: 'p', label: t('rep.colPatient'), get: (r) => `${pick(lang, r, 'first')} ${pick(lang, r, 'last')} (${r.mrn})` },
        { key: 'i', label: t('rep.colInsurer'), get: (r) => pick(lang, r, 'insurer') || '—' },
        { key: 'd', label: t('bil.issued'), get: (r) => fmtDate(r.issued_at, lang, false), csv: (r) => isoish(r.issued_at) },
        { key: 't', label: t('bil.total'), align: 'right', get: (r) => money(r.total) },
        { key: 'pd', label: t('bil.paid'), align: 'right', get: (r) => money(r.paid) },
        { key: 'b', label: t('bil.balance'), align: 'right', get: (r) => money(r.balance) },
        { key: 's', label: t('common.status'), get: (r) => t('bil.status.' + r.status) }
      ],
      rows: d
    }];
    if (rkey === 'discharges') return [{
      title: t('rep.discharges'),
      columns: [
        { key: 'p', label: t('rep.colPatient'), get: (r) => `${pick(lang, r, 'first')} ${pick(lang, r, 'last')}` },
        { key: 'm', label: t('common.mrn'), get: (r) => r.mrn },
        { key: 'dp', label: t('rep.colDept'), get: (r) => pick(lang, r, 'dept') },
        { key: 'b', label: t('rep.colBed'), get: (r) => r.bed_code || '—' },
        { key: 'i', label: t('rep.colAdmitted'), get: (r) => fmtDate(r.admitted_at, lang, false), csv: (r) => isoish(r.admitted_at) },
        { key: 'o', label: t('rep.colDischarged'), get: (r) => fmtDate(r.discharged_at, lang, false), csv: (r) => isoish(r.discharged_at) },
        { key: 'l', label: t('rep.colLos'), align: 'right', get: (r) => num(r.los_days) },
        { key: 'dx', label: t('rep.colDiagnosis'), get: (r) => pick(lang, r, 'diagnosis') || '—' }
      ],
      rows: d
    }];
    return [];
  }, [q.data, rkey, lang, t]);

  const fileBase = `afia-${rkey}-${def.dated ? start + '_' + end : todayStr(0)}`;

  const exportCsv = async () => {
    setBusy(true);
    try {
      const parts = sections.map((s) => {
        const head = s.columns.map((c) => csvCell(c.label)).join(',');
        const body = s.rows.map((r) => s.columns.map((c) => csvCell((c.csv || c.get)(r))).join(',')).join('\r\n');
        return `${csvCell(s.title)}\r\n${head}\r\n${body}`;
      });
      const res = await window.afia.exportCsv({ suggestedName: fileBase + '.csv', csv: parts.join('\r\n\r\n') });
      if (res && res.ok) notify(t('rep.exported') + ': ' + res.path); else if (!res || !res.canceled) notify(t('rep.failed'), 'err');
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const exportPdf = async () => {
    setBusy(true);
    try {
      const res = await window.afia.printPdf({ suggestedName: fileBase + '.pdf', landscape: true });
      if (res && res.ok) notify(t('rep.exported') + ': ' + res.path); else if (!res || !res.canceled) notify(t('rep.failed'), 'err');
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const setRange = (days) => { setStart(todayStr(-(days - 1))); setEnd(todayStr(0)); };

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row between wrap no-print" style={{ gap: 10 }}>
        <Tabs value={rkey} onChange={setRkey} items={REPORTS.map((r) => ({ value: r.key, label: t('rep.' + r.key) }))} />
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Btn size="sm" onClick={() => setRange(7)}>{t('rep.last7')}</Btn>
          <Btn size="sm" onClick={() => setRange(30)}>{t('rep.last30')}</Btn>
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} style={{ width: 145 }} disabled={!def.dated} />
          <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} style={{ width: 145 }} disabled={!def.dated} />
          <Btn size="sm" icon="download" disabled={busy || !sections.length} onClick={exportCsv}>{t('common.exportCsv')}</Btn>
          <Btn size="sm" variant="primary" icon="print" disabled={busy || !sections.length} onClick={exportPdf}>{t('common.exportPdf')}</Btn>
        </div>
      </div>

      <div className="report-doc">
        <div className="report-print-head">
          <div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{info ? (lang === 'ar' ? info.hospital_ar : info.hospital_en) : ''}</div>
            <div style={{ fontSize: 12 }}>{t('rep.' + rkey)}</div>
          </div>
          <div style={{ textAlign: 'end', fontSize: 11 }}>
            <div>{t('rep.period')}: {def.dated ? `${start} → ${end}` : t('common.today')}</div>
            <div>{t('rep.generatedAt')}: {fmtDate(new Date().toISOString(), lang)}</div>
          </div>
        </div>

        {q.error ? <Empty>{q.error}</Empty> : !q.data ? <Empty>{t('common.loading')}</Empty> : (
          <>
            <div className="row wrap no-print" style={{ gap: 8 }}>
              <Badge tone="mint">{t('rep.' + rkey)}</Badge>
              {def.dated ? <Badge className="mono">{start} → {end}</Badge> : null}
              {rkey === 'er' ? <Badge tone="amber">{t('rep.avgWait')}: {q.data.avg_minutes} {t('common.minutes')}</Badge> : null}
              {rkey === 'flow' ? <Badge tone="blue">{t('dash.admissions')}: {q.data.reduce((a, r) => a + r.admissions, 0)} · {t('dash.discharges')}: {q.data.reduce((a, r) => a + r.discharges, 0)}</Badge> : null}
              {rkey === 'invoices' ? <Badge tone="amber">{t('bil.outstanding')}: {fmtMoney(q.data.reduce((a, r) => a + Math.max(0, r.balance), 0))} {t('common.egp')}</Badge> : null}
            </div>

            {sections.map((s, i) => (
              <Card key={i} title={s.title} className="flush">
                <Table rowKey={(r) => s.columns.map((c) => c.get(r)).join('|')} columns={s.columns.map((c) => ({
                  key: c.key, label: c.label, align: c.align,
                  render: (r) => <span className={c.align === 'right' ? 'num' : ''}>{c.get(r)}</span>
                }))} rows={s.rows} empty={t('common.noData')} />
              </Card>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
