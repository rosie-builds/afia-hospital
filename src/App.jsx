import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { makeT } from './i18n';
import { AppCtx } from './context';
import { rpc } from './api';
import { Icon, ToastHost, useToast } from './components/ui';
import Dashboard from './screens/Dashboard.jsx';
import Beds from './screens/Beds.jsx';
import Patients from './screens/Patients.jsx';
import Admissions from './screens/Admissions.jsx';
import Emergency from './screens/Emergency.jsx';
import Doctors from './screens/Doctors.jsx';
import Orders from './screens/Orders.jsx';
import Billing from './screens/Billing.jsx';
import Reports from './screens/Reports.jsx';

const NAV = [
  { group: 'nav.group.clinical', items: [
    { id: 'dashboard', icon: 'grid' },
    { id: 'beds', icon: 'bed' },
    { id: 'patients', icon: 'users' },
    { id: 'admissions', icon: 'door' },
    { id: 'emergency', icon: 'siren' }
  ] },
  { group: 'nav.group.admin', items: [
    { id: 'doctors', icon: 'stetho' },
    { id: 'orders', icon: 'clipboard' },
    { id: 'billing', icon: 'receipt' },
    { id: 'reports', icon: 'chart' }
  ] }
];

const SCREENS = {
  dashboard: Dashboard, beds: Beds, patients: Patients, admissions: Admissions,
  emergency: Emergency, doctors: Doctors, orders: Orders, billing: Billing, reports: Reports
};

function Shell() {
  const [lang, setLang] = useState('ar');
  const [screen, setScreen] = useState('dashboard');
  const [tick, setTick] = useState(0);
  const [summary, setSummary] = useState(null);
  const [info, setInfo] = useState(null);
  const [nav, setNav] = useState(null);
  const [clock, setClock] = useState(new Date());
  const notify = useToast();

  const t = useMemo(() => makeT(lang), [lang]);

  useEffect(() => {
    rpc('app.info').then((d) => { setInfo(d); setLang(d.lang === 'en' ? 'en' : 'ar'); }).catch(() => {});
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    const i = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(i);
  }, []);

  const loadSummary = useCallback(() => {
    rpc('dashboard.summary').then(setSummary).catch(() => {});
  }, []);

  useEffect(() => { loadSummary(); }, [loadSummary, tick]);
  useEffect(() => {
    const i = setInterval(loadSummary, 30000);
    return () => clearInterval(i);
  }, [loadSummary]);

  const refresh = useCallback(() => setTick((x) => x + 1), []);
  const go = useCallback((next, payload) => { setNav(payload || null); setScreen(next); }, []);
  const toggleLang = () => {
    const next = lang === 'ar' ? 'en' : 'ar';
    setLang(next);
    rpc('settings.set', { key: 'lang', value: next }).catch(() => {});
  };

  const Screen = SCREENS[screen] || Dashboard;
  const ctx = { lang, t, tick, refresh, notify, go, summary, info, nav };

  const badges = {
    emergency: summary && summary.er && summary.er.waiting ? summary.er.waiting : null,
    orders: summary && summary.orders && summary.orders.open ? summary.orders.open : null
  };

  const clockText = clock.toLocaleTimeString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const dateText = clock.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

  return (
    <div className="app-shell">
      <aside className="sidebar no-print">
        <div className="brand">
          <div className="brand-mark">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2ee6a8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12h4l2-5 3 10 2.5-7 1.5 2h7" />
            </svg>
          </div>
          <div>
            <div className="brand-name">{t('app.name')}</div>
            <div className="brand-sub">AFIA HMS</div>
          </div>
        </div>

        {NAV.map((g) => (
          <div className="nav-group" key={g.group}>
            <div className="nav-title">{t(g.group)}</div>
            {g.items.map((it) => (
              <button key={it.id} data-nav={it.id} className={'nav-item' + (screen === it.id ? ' active' : '')}
                onClick={() => { setScreen(it.id); setNav(null); }}>
                <Icon name={it.icon} size={16} />
                <span>{t('nav.' + it.id)}</span>
                {badges[it.id] ? <span className="badge red badge-count">{badges[it.id]}</span> : null}
              </button>
            ))}
          </div>
        ))}

        <div className="sidebar-foot">
          <div className="row" style={{ gap: 6 }}><Icon name="db" size={12} /> <span className="mono">SQLite · offline</span></div>
          <div className="mono">v{info ? info.version : '1.0.0'}</div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar no-print">
          <div>
            <h1>{t('nav.' + screen)}</h1>
            <div className="sub">{t(screen === 'dashboard' ? 'dash.subtitle' : screen === 'beds' ? 'beds.subtitle' : screen === 'patients' ? 'patients.subtitle'
              : screen === 'admissions' ? 'adm.subtitle' : screen === 'emergency' ? 'er.subtitle' : screen === 'doctors' ? 'doc.subtitle'
                : screen === 'orders' ? 'ord.subtitle' : screen === 'billing' ? 'bil.subtitle' : 'rep.subtitle')}</div>
          </div>
          <div className="topbar-tools">
            <div className="clock"><span className="live-dot" /><span>{clockText}</span><span className="dim">·</span><span>{dateText}</span></div>
            <button className="btn ghost sm" onClick={refresh} title={t('common.refresh')}><Icon name="refresh" size={14} /></button>
            <button className="btn sm" onClick={toggleLang}><Icon name="globe" size={14} />{t('lang.switch')}</button>
          </div>
        </header>

        <main className="content">
          <AppCtx.Provider value={ctx}>
            <Screen />
          </AppCtx.Provider>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastHost>
      <Shell />
    </ToastHost>
  );
}
