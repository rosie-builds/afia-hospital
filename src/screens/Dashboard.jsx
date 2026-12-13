import React from 'react';
import { useApp } from '../context';
import { useRpc } from '../api';
import { Card, Stat, Donut, FlowChart, Badge, TriageTag, Icon, Empty, Btn } from '../components/ui';
import { pick, fmtNum, fmtMoney, fmtDay, fmtWeekday, sinceText } from '../i18n';

const ACTION_TONE = {
  admit: 'var(--blue)', discharge: 'var(--mint)', transfer: 'var(--violet)', 'er.create': 'var(--red)',
  'er.update': 'var(--amber)', 'er.admit': 'var(--blue)', payment: 'var(--mint)', 'invoice.create': 'var(--cyan)',
  'order.create': 'var(--violet)', 'order.status': 'var(--txt-3)', 'nursing.give': 'var(--mint)',
  vitals: 'var(--cyan)', 'bed.status': 'var(--amber)', 'patient.create': 'var(--blue)'
};

export default function Dashboard() {
  const { t, lang, tick, go, info } = useApp();
  const s = useRpc('dashboard.summary', {}, [tick]);
  const occ = useRpc('dashboard.occupancy', {}, [tick]);
  const trend = useRpc('dashboard.trend', { days: 7 }, [tick]);
  const triage = useRpc('dashboard.triage', {}, [tick]);
  const act = useRpc('dashboard.activity', { limit: 9 }, [tick]);
  const alerts = useRpc('dashboard.alerts', {}, [tick]);

  if (s.error) return <Empty>{s.error}</Empty>;
  if (!s.data) return <Empty>{t('common.loading')}</Empty>;
  const sum = s.data;

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="hero">
        <div className="col" style={{ gap: 8 }}>
          <div className="row" style={{ gap: 9 }}>
            <span className="badge mint"><span className="dot" style={{ background: 'var(--mint)' }} />{t('common.today')}</span>
            <span className="dim tiny">{info ? (lang === 'ar' ? info.hospital_ar : info.hospital_en) : ''}</span>
          </div>
          <div style={{ fontSize: 25, fontWeight: 600, letterSpacing: '-.01em' }}>
            {lang === 'ar' ? 'المستشفى تحت السيطرة' : 'The hospital at a glance'}
          </div>
          <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
            <div><span className="num" style={{ fontSize: 18, fontWeight: 600 }}>{sum.beds.occupied}/{sum.beds.total}</span><span className="dim tiny"> {t('dash.beds')}</span></div>
            <div><span className="num" style={{ fontSize: 18, fontWeight: 600, color: 'var(--mint)' }}>{sum.beds.available}</span><span className="dim tiny"> {t('dash.available')}</span></div>
            <div><span className="num" style={{ fontSize: 18, fontWeight: 600, color: 'var(--red)' }}>{sum.er.waiting}</span><span className="dim tiny"> {t('dash.erWaiting')}</span></div>
            <div><span className="num" style={{ fontSize: 18, fontWeight: 600 }}>{sum.orders.open}</span><span className="dim tiny"> {t('dash.openOrders')}</span></div>
          </div>
        </div>

        <div className="row" style={{ gap: 22 }}>
          <svg width="230" height="70" viewBox="0 0 230 70" className="ecg" aria-hidden="true">
            <path d="M0 35h34l7-16 9 32 8-24 6 8h26l7-16 9 32 8-24 6 8h26l7-16 9 32 8-24 6 8h30"
              fill="none" stroke="rgba(46,230,168,.85)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <Donut pct={sum.beds.occupancy} size={104} stroke={10} label={`${sum.beds.occupancy}%`} sub={t('dash.occupancy')} />
        </div>
      </div>

      <div className="kpi-grid">
        <Stat label={t('dash.erWaiting')} value={sum.er.waiting} accent="var(--red)" icon="siren"
          hint={`${sum.er.critical} ${t('dash.erCritical')}`} />
        <Stat label={t('dash.admissionsToday')} value={sum.today.admissions} accent="var(--blue)" icon="door"
          hint={`${sum.today.er_visits} ${t('dash.erVisits')}`} />
        <Stat label={t('dash.dischargesToday')} value={sum.today.discharges} accent="var(--mint)" icon="check" />
        <Stat label={t('dash.revenueToday')} value={fmtMoney(sum.today.revenue)} small={t('common.egp')} accent="var(--mint)" icon="receipt" />
        <Stat label={t('dash.outstanding')} value={fmtMoney(sum.finance.outstanding)} small={t('common.egp')} accent="var(--amber)" icon="alert"
          hint={`${t('dash.insurancePending')}: ${fmtMoney(sum.finance.insurance_pending)}`} />
        <Stat label={t('dash.openOrders')} value={sum.orders.open} accent="var(--violet)" icon="clipboard"
          hint={`${sum.orders.stat} ${t('dash.statOrders')}`} />
      </div>

      <div className="grid-2">
        <Card title={t('dash.trend')} sub={`${t('dash.admissions')} · ${t('dash.discharges')}`}
          actions={<div className="row tiny dim" style={{ gap: 12 }}>
            <span className="row" style={{ gap: 5 }}><span className="dot" style={{ background: 'var(--mint)' }} />{t('dash.admissions')}</span>
            <span className="row" style={{ gap: 5 }}><span className="dot" style={{ background: 'var(--blue)' }} />{t('dash.discharges')}</span>
          </div>}>
          {trend.data ? (() => {
            const rows = lang === 'ar' ? [...trend.data].reverse() : trend.data;
            return <FlowChart data={rows} labels={rows.map((d) => `${fmtWeekday(d.date, lang)} ${fmtDay(d.date, lang)}`)} />;
          })() : <Empty>{t('common.loading')}</Empty>}
        </Card>

        <Card title={t('dash.occupancyByDept')} sub={`${sum.beds.total} ${t('dash.beds')}`}>
          <div className="col" style={{ gap: 10 }}>
            {(occ.data || []).map((d) => (
              <div key={d.id} className="row" style={{ gap: 10 }}>
                <div style={{ width: 96, fontSize: 12, color: 'var(--txt-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {pick(lang, d, 'name')}
                </div>
                <div className="bar-track grow"><div className="bar-fill" style={{ width: `${d.pct}%`, background: d.accent }} /></div>
                <div className="num tiny" style={{ width: 62, textAlign: 'end', color: 'var(--txt-2)' }}>{d.occupied}/{d.total}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid-2">
        <Card title={t('dash.triage')} sub={t('er.open')}
          actions={<Btn size="sm" variant="ghost" icon="arrowRight" onClick={() => go('emergency')}>{t('nav.emergency')}</Btn>}>
          <div className="col" style={{ gap: 11 }}>
            {(triage.data || []).map((r) => {
              const total = (triage.data || []).reduce((a, b) => a + b.count, 0) || 1;
              return (
                <div key={r.triage} className="triage-row">
                  <div className="row" style={{ gap: 7 }}>
                    <TriageTag level={r.triage} />
                    <span className="tiny" style={{ color: 'var(--txt-2)' }}>{t('er.level' + r.triage)}</span>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${Math.round((r.count / total) * 100)}%`, background: ['#ff5f6d', '#ff9152', '#f7b955', '#5b8cff', '#2ee6a8'][r.triage - 1] }} />
                  </div>
                  <div className="num tiny" style={{ textAlign: 'end' }}>{r.count}</div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card title={t('dash.alerts')} sub={alerts.data && alerts.data.length ? `${alerts.data.length}` : ''}>
          <div className="col" style={{ gap: 8 }}>
            {alerts.data && alerts.data.length === 0 ? (
              <div className="row" style={{ gap: 8, color: 'var(--mint)', fontSize: 13 }}><Icon name="check" size={15} />{t('dash.noAlerts')}</div>
            ) : (alerts.data || []).map((a, i) => (
              <div key={i} className={'alert-item ' + a.level} onClick={() => a.ref && go(a.ref.screen, a.ref)}>
                <Icon name={a.level === 'critical' ? 'siren' : a.level === 'warning' ? 'alert' : 'info'} size={15}
                  style={{ color: a.level === 'critical' ? 'var(--red)' : a.level === 'warning' ? 'var(--amber)' : 'var(--blue)', flex: 'none', marginTop: 1 }} />
                <div>{lang === 'ar' ? a.ar : a.en}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title={t('dash.activity')} sub={`${sum.patients.total} ${t('dash.patients')} · ${sum.staff.total} ${t('dash.staff')}`}>
        <div className="feed">
          {(act.data || []).map((a) => (
            <div key={a.id} className="feed-item">
              <span className="feed-dot" style={{ background: ACTION_TONE[a.action] || 'var(--txt-3)' }} />
              <div className="grow">
                <div className="feed-txt">{a.detail}</div>
                <div className="feed-time">{a.actor} · {sinceText(a.at, t, lang)}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
