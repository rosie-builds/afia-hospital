'use strict';

function nowIso() { return new Date().toISOString(); }

function buildRpc(db, opts = {}) {
  const actor = opts.actor || 'المستخدم / User';

  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const run = (sql, ...p) => db.prepare(sql).run(...p);
  const audit = (action, detail) => run('INSERT INTO audit(at,actor,action,detail) VALUES(?,?,?,?)', nowIso(), actor, action, detail);
  const meta = (k) => { const r = one('SELECT value FROM meta WHERE key=?', k); return r ? r.value : null; };

  const INVOICE_VIEW = `
    SELECT i.id, i.number, i.issued_at, i.patient_id, i.admission_id,
      p.mrn, p.first_ar, p.last_ar, p.first_en, p.last_en,
      COALESCE(ins.name_ar,'') AS insurer_ar, COALESCE(ins.name_en,'') AS insurer_en, COALESCE(ins.coverage,0) AS coverage,
      COALESCE((SELECT SUM(qty*unit_price) FROM invoice_items ii WHERE ii.invoice_id=i.id),0) AS total,
      COALESCE((SELECT SUM(amount) FROM payments py WHERE py.invoice_id=i.id),0) AS paid
    FROM invoices i
    JOIN patients p ON p.id=i.patient_id
    LEFT JOIN insurers ins ON ins.id=p.insurer_id`;

  const decorateInvoice = (r) => {
    const total = r.total || 0;
    const paid = r.paid || 0;
    const insurerShare = Math.round(total * (r.coverage || 0) / 100);
    const patientShare = total - insurerShare;
    const balance = Math.max(0, total - paid);
    const status = balance <= 0.5 ? 'paid' : paid > 0 ? 'partial' : 'open';
    return { ...r, insurer_share: insurerShare, patient_share: patientShare, balance, status };
  };

  const api = {
    // ---------------------------------------------------------------- meta
    'app.info'() {
      return {
        version: opts.version || '1.0.0',
        lang: meta('lang') || 'ar',
        hospital_ar: meta('hospital_name') || 'مستشفى عافية التخصصي',
        hospital_en: meta('hospital_name_en') || 'Afia Specialized Hospital',
        db_path: opts.dbPath || '',
        today: new Date().toISOString(),
        seeded_at: meta('seeded_at')
      };
    },
    'settings.set'({ key, value }) {
      run('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, String(value));
      return { ok: true, key, value };
    },

    // ------------------------------------------------------------ dashboard
    'dashboard.summary'() {
      const beds = one(`SELECT COUNT(*) total,
        SUM(status='occupied') occupied, SUM(status='available') available,
        SUM(status='cleaning') cleaning, SUM(status='reserved') reserved,
        SUM(status='maintenance') maintenance FROM beds`);
      const er = one(`SELECT SUM(status='waiting') waiting, SUM(status='in_treatment') in_treatment,
        SUM(status IN ('waiting','in_treatment') AND triage<=2) critical FROM er_visits`);
      const today = one(`SELECT
        (SELECT COUNT(*) FROM admissions WHERE date(admitted_at,'localtime')=date('now','localtime')) admissions,
        (SELECT COUNT(*) FROM admissions WHERE date(discharged_at,'localtime')=date('now','localtime')) discharges,
        (SELECT COUNT(*) FROM er_visits WHERE date(arrival_at,'localtime')=date('now','localtime')) er_visits,
        (SELECT COALESCE(SUM(amount),0) FROM payments WHERE date(paid_at,'localtime')=date('now','localtime')) revenue`);
      const inv = all(INVOICE_VIEW).map(decorateInvoice);
      const finance = {
        billed: inv.reduce((s, r) => s + r.total, 0),
        collected: inv.reduce((s, r) => s + r.paid, 0),
        outstanding: inv.reduce((s, r) => s + Math.max(0, r.balance), 0),
        insurance_pending: inv.reduce((s, r) => s + (r.balance > 0 ? Math.round(r.insurer_share * (r.balance / (r.total || 1))) : 0), 0)
      };
      const orders = one(`SELECT SUM(status IN ('ordered','active')) open, SUM(status IN ('ordered','active') AND priority='stat') stat FROM orders`);
      const patients = one('SELECT COUNT(*) total FROM patients');
      const staff = one('SELECT COUNT(*) total FROM doctors WHERE active=1');
      const occ = beds.total ? Math.round((beds.occupied / beds.total) * 100) : 0;
      return { beds: { ...beds, occupancy: occ }, er: { ...er, waiting: er.waiting || 0, in_treatment: er.in_treatment || 0, critical: er.critical || 0 },
        today, finance, orders: { open: orders.open || 0, stat: orders.stat || 0 }, patients, staff };
    },
    'dashboard.occupancy'() {
      return all(`SELECT d.id, d.code, d.name_ar, d.name_en, d.accent, d.floor,
        COUNT(b.id) total,
        SUM(b.status='occupied') occupied,
        SUM(b.status='available') available,
        SUM(b.status='cleaning') cleaning,
        SUM(b.status='reserved') reserved,
        SUM(b.status='maintenance') maintenance
        FROM departments d LEFT JOIN beds b ON b.department_id=d.id
        GROUP BY d.id ORDER BY d.id`).map((r) => ({ ...r, pct: r.total ? Math.round((r.occupied / r.total) * 100) : 0 }));
    },
    'dashboard.trend'({ days = 7 } = {}) {
      const rows = all(`WITH RECURSIVE seq(d) AS (
          SELECT date('now','localtime','-' || (?-1) || ' days')
          UNION ALL SELECT date(d,'+1 day') FROM seq WHERE d < date('now','localtime')
        )
        SELECT seq.d AS date,
          (SELECT COUNT(*) FROM admissions a WHERE date(a.admitted_at,'localtime')=seq.d) admissions,
          (SELECT COUNT(*) FROM admissions a WHERE date(a.discharged_at,'localtime')=seq.d) discharges,
          (SELECT COUNT(*) FROM er_visits e WHERE date(e.arrival_at,'localtime')=seq.d) er_visits,
          (SELECT COALESCE(SUM(py.amount),0) FROM payments py WHERE date(py.paid_at,'localtime')=seq.d) revenue
        FROM seq`, days);
      return rows;
    },
    'dashboard.triage'() {
      const rows = all(`SELECT triage, COUNT(*) count FROM er_visits
        WHERE status IN ('waiting','in_treatment') GROUP BY triage ORDER BY triage`);
      const map = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      rows.forEach((r) => { map[r.triage] = r.count; });
      return Object.entries(map).map(([k, v]) => ({ triage: Number(k), count: v }));
    },
    'dashboard.activity'({ limit = 12 } = {}) {
      return all('SELECT id, at, actor, action, detail FROM audit ORDER BY at DESC, id DESC LIMIT ?', limit);
    },
    'dashboard.alerts'() {
      const out = [];
      const critical = all(`SELECT id, name_ar, name_en, triage, arrival_at, complaint_ar, complaint_en FROM er_visits
        WHERE status='waiting' AND triage<=2 ORDER BY triage, arrival_at`).slice(0, 5);
      critical.forEach((v) => out.push({
        level: 'critical', kind: 'er',
        ar: `طوارئ درجة ${v.triage}: ${v.name_ar} منتظر — ${v.complaint_ar}`,
        en: `Triage ${v.triage} waiting: ${v.name_en} — ${v.complaint_en}`,
        ref: { screen: 'er', id: v.id }
      }));
      const stat = all(`SELECT o.id, o.title_ar, o.title_en, p.first_ar, p.last_ar FROM orders o JOIN patients p ON p.id=o.patient_id
        WHERE o.priority='stat' AND o.status IN ('ordered','active') ORDER BY o.created_at DESC LIMIT 3`);
      stat.forEach((o) => out.push({
        level: 'warning', kind: 'order',
        ar: `أمر عاجل (STAT) غير منفذ: ${o.title_ar} — ${o.first_ar} ${o.last_ar}`,
        en: `Unfulfilled STAT order: ${o.title_en}`, ref: { screen: 'orders', id: o.id }
      }));
      const maint = all(`SELECT b.code, d.name_ar, d.name_en FROM beds b JOIN departments d ON d.id=b.department_id WHERE b.status='maintenance' LIMIT 4`);
      maint.forEach((b) => out.push({
        level: 'info', kind: 'bed',
        ar: `سرير ${b.code} في ${b.name_ar} خارج الخدمة (صيانة)`, en: `Bed ${b.code} in ${b.name_en} is out of service (maintenance)`,
        ref: { screen: 'beds' }
      }));
      const overdue = one(`SELECT COUNT(*) c, COALESCE(SUM(bal),0) total FROM (
          SELECT i.id, (SELECT SUM(qty*unit_price) FROM invoice_items ii WHERE ii.invoice_id=i.id) - (SELECT COALESCE(SUM(amount),0) FROM payments py WHERE py.invoice_id=i.id) bal, i.issued_at
          FROM invoices i) WHERE bal > 0 AND date(issued_at) < date('now','localtime','-7 days')`);
      if (overdue && overdue.c > 0) out.push({
        level: 'warning', kind: 'billing',
        ar: `${overdue.c} فاتورة متأخرة أكثر من ٧ أيام بإجمالي ${Math.round(overdue.total).toLocaleString('en-US')} ج.م`,
        en: `${overdue.c} invoices overdue more than 7 days, ${Math.round(overdue.total).toLocaleString('en-US')} EGP`,
        ref: { screen: 'billing' }
      });
      return out;
    },

    // ---------------------------------------------------------------- beds
    'beds.board'() {
      const depts = all('SELECT * FROM departments ORDER BY id');
      const beds = all(`SELECT b.*, a.id AS admission_id, a.admitted_at, a.type AS admission_type,
          p.mrn, p.first_ar, p.last_ar, p.first_en, p.last_en,
          d.name_ar AS doctor_ar, d.name_en AS doctor_en
        FROM beds b
        LEFT JOIN admissions a ON a.bed_id=b.id AND a.status='active'
        LEFT JOIN patients p ON p.id=a.patient_id
        LEFT JOIN doctors d ON d.id=a.doctor_id
        ORDER BY b.code`);
      return depts.map((d) => ({
        dept: d,
        beds: beds.filter((b) => b.department_id === d.id).map((b) => ({
          id: b.id, code: b.code, kind: b.kind, status: b.status, note: b.note,
          admission: b.admission_id ? {
            id: b.admission_id, admitted_at: b.admitted_at, type: b.admission_type,
            mrn: b.mrn, name_ar: `${b.first_ar} ${b.last_ar}`, name_en: `${b.first_en} ${b.last_en}`,
            doctor_ar: b.doctor_ar, doctor_en: b.doctor_en
          } : null
        }))
      }));
    },
    'beds.list'() {
      return all(`SELECT b.id, b.code, b.kind, b.status, d.code AS dept_code, d.name_ar AS dept_ar, d.name_en AS dept_en
        FROM beds b JOIN departments d ON d.id=b.department_id ORDER BY b.code`);
    },
    'beds.setStatus'({ bedId, status, note }) {
      const bed = one('SELECT * FROM beds WHERE id=?', bedId);
      if (!bed) throw new Error('bed not found');
      if (bed.status === 'occupied' && status !== 'occupied') throw new Error('bed is occupied - discharge or transfer the patient first');
      run('UPDATE beds SET status=?, note=? WHERE id=?', status, note || null, bedId);
      audit('bed.status', `${bed.code} → ${status}`);
      return { ok: true };
    },

    // ------------------------------------------------------------ patients
    'patients.list'({ q = '', limit = 300 } = {}) {
      const like = `%${q}%`;
      return all(`SELECT p.*, ins.name_ar AS insurer_ar, ins.name_en AS insurer_en,
          (SELECT COUNT(*) FROM admissions a WHERE a.patient_id=p.id AND a.status='active') active_admission,
          (SELECT MAX(x) FROM (
             SELECT MAX(admitted_at) x FROM admissions WHERE patient_id=p.id
             UNION ALL SELECT MAX(arrival_at) x FROM er_visits WHERE patient_id=p.id
             UNION ALL SELECT MAX(issued_at) x FROM invoices WHERE patient_id=p.id)) last_activity
        FROM patients p LEFT JOIN insurers ins ON ins.id=p.insurer_id
        WHERE (?='' OR p.mrn LIKE ? OR p.first_ar LIKE ? OR p.last_ar LIKE ? OR p.first_en LIKE ? OR p.last_en LIKE ? OR p.phone LIKE ?)
        ORDER BY p.id DESC LIMIT ?`,
        q, like, like, like, like, like, like, limit)
        .map((p) => ({ ...p, age: p.birth_date ? Math.floor((Date.now() - new Date(p.birth_date).getTime()) / 31557600000) : null }));
    },
    'patients.get'({ id }) {
      const p = one(`SELECT p.*, ins.name_ar AS insurer_ar, ins.name_en AS insurer_en, ins.coverage
        FROM patients p LEFT JOIN insurers ins ON ins.id=p.insurer_id WHERE p.id=?`, id);
      if (!p) throw new Error('patient not found');
      p.age = p.birth_date ? Math.floor((Date.now() - new Date(p.birth_date).getTime()) / 31557600000) : null;
      const admissions = all(`SELECT a.*, b.code AS bed_code, d.name_ar AS dept_ar, d.name_en AS dept_en,
          dr.name_ar AS doctor_ar, dr.name_en AS doctor_en
        FROM admissions a LEFT JOIN beds b ON b.id=a.bed_id LEFT JOIN departments d ON d.id=a.department_id
        LEFT JOIN doctors dr ON dr.id=a.doctor_id WHERE a.patient_id=? ORDER BY a.admitted_at DESC`, id);
      const orders = all(`SELECT o.*, dr.name_ar AS doctor_ar, dr.name_en AS doctor_en FROM orders o
        LEFT JOIN doctors dr ON dr.id=o.doctor_id WHERE o.patient_id=? ORDER BY o.created_at DESC LIMIT 40`, id);
      const invoices = all(INVOICE_VIEW + ' WHERE i.patient_id=? ORDER BY i.issued_at DESC', id).map(decorateInvoice);
      const vitals = all('SELECT * FROM vitals WHERE patient_id=? ORDER BY recorded_at DESC LIMIT 24', id);
      const er = all('SELECT * FROM er_visits WHERE patient_id=? ORDER BY arrival_at DESC LIMIT 10', id);
      return { patient: p, admissions, orders, invoices, vitals, er };
    },
    'patients.create'(d) {
      const nextNo = one('SELECT COUNT(*) c FROM patients').c + 10420;
      const r = run(`INSERT INTO patients(mrn,first_ar,last_ar,first_en,last_en,gender,birth_date,phone,national_id,blood_type,address,insurer_id,policy_no,allergies,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        d.mrn || `MRN-${nextNo}`, d.first_ar, d.last_ar, d.first_en || d.first_ar, d.last_en || d.last_ar,
        d.gender || 'male', d.birth_date || null, d.phone || null, d.national_id || null, d.blood_type || null,
        d.address || null, d.insurer_id || null, d.policy_no || null, d.allergies || null, nowIso());
      audit('patient.create', `${d.first_ar} ${d.last_ar}`);
      return { ok: true, id: r.lastInsertRowid };
    },
    'patients.update'({ id, ...d }) {
      run(`UPDATE patients SET first_ar=?, last_ar=?, first_en=?, last_en=?, gender=?, birth_date=?, phone=?, national_id=?,
        blood_type=?, address=?, insurer_id=?, policy_no=?, allergies=? WHERE id=?`,
        d.first_ar, d.last_ar, d.first_en || d.first_ar, d.last_en || d.last_ar, d.gender, d.birth_date || null,
        d.phone || null, d.national_id || null, d.blood_type || null, d.address || null, d.insurer_id || null,
        d.policy_no || null, d.allergies || null, id);
      audit('patient.update', `#${id}`);
      return { ok: true };
    },

    // ---------------------------------------------------------- admissions
    'admissions.list'({ status = 'active', q = '' } = {}) {
      const like = `%${q}%`;
      return all(`SELECT a.*, p.mrn, p.first_ar, p.last_ar, p.first_en, p.last_en, p.gender, p.birth_date,
          b.code AS bed_code, b.kind AS bed_kind, d.name_ar AS dept_ar, d.name_en AS dept_en, d.accent,
          dr.name_ar AS doctor_ar, dr.name_en AS doctor_en,
          (SELECT COUNT(*) FROM orders o WHERE o.admission_id=a.id AND o.status IN ('ordered','active')) open_orders
        FROM admissions a JOIN patients p ON p.id=a.patient_id
        LEFT JOIN beds b ON b.id=a.bed_id LEFT JOIN departments d ON d.id=a.department_id
        LEFT JOIN doctors dr ON dr.id=a.doctor_id
        WHERE (?='all' OR a.status=?) AND (?='' OR p.mrn LIKE ? OR p.first_ar LIKE ? OR p.last_ar LIKE ? OR p.first_en LIKE ? OR p.last_en LIKE ?)
        ORDER BY a.status='active' DESC, a.admitted_at DESC`, status, status, q, like, like, like, like, like)
        .map((a) => ({ ...a, age: a.birth_date ? Math.floor((Date.now() - new Date(a.birth_date).getTime()) / 31557600000) : null,
          los_days: a.discharged_at ? Math.max(1, Math.round((new Date(a.discharged_at) - new Date(a.admitted_at)) / 86400000))
            : Math.max(1, Math.ceil((Date.now() - new Date(a.admitted_at)) / 86400000)) }));
    },
    'admissions.admit'({ patientId, bedId, doctorId, type = 'elective', diagnosis_ar, diagnosis_en, note }) {
      const bed = one('SELECT * FROM beds WHERE id=?', bedId);
      if (!bed) throw new Error('bed not found');
      if (bed.status === 'occupied') throw new Error('bed is already occupied');
      const p = one('SELECT * FROM patients WHERE id=?', patientId);
      if (!p) throw new Error('patient not found');
      const at = nowIso();
      const r = run(`INSERT INTO admissions(patient_id,bed_id,department_id,doctor_id,admitted_at,status,type,diagnosis_ar,diagnosis_en,created_at)
        VALUES(?,?,?,?,?,'active',?,?,?,?)`, patientId, bedId, bed.department_id, doctorId || null, at, type,
        diagnosis_ar || null, diagnosis_en || null, at);
      run("UPDATE beds SET status='occupied' WHERE id=?", bedId);
      audit('admit', `${p.first_ar} ${p.last_ar} → ${bed.code}${note ? ' — ' + note : ''}`);
      return { ok: true, id: r.lastInsertRowid };
    },
    'admissions.discharge'({ admissionId, summary }) {
      const a = one('SELECT a.*, p.first_ar, p.last_ar, b.code bed_code FROM admissions a JOIN patients p ON p.id=a.patient_id LEFT JOIN beds b ON b.id=a.bed_id WHERE a.id=?', admissionId);
      if (!a) throw new Error('admission not found');
      if (a.status !== 'active') throw new Error('admission already closed');
      run("UPDATE admissions SET status='discharged', discharged_at=?, discharge_summary=? WHERE id=?", nowIso(), summary || null, admissionId);
      if (a.bed_id) run("UPDATE beds SET status='cleaning' WHERE id=?", a.bed_id);
      audit('discharge', `${a.first_ar} ${a.last_ar} من ${a.bed_code || '-'}`);
      return { ok: true };
    },
    'admissions.transfer'({ admissionId, toBedId, reason }) {
      const a = one('SELECT * FROM admissions WHERE id=?', admissionId);
      if (!a) throw new Error('admission not found');
      const to = one('SELECT * FROM beds WHERE id=?', toBedId);
      if (!to) throw new Error('bed not found');
      if (to.status === 'occupied') throw new Error('target bed is occupied');
      run('UPDATE admissions SET bed_id=?, department_id=? WHERE id=?', toBedId, to.department_id, admissionId);
      run("UPDATE beds SET status='occupied' WHERE id=?", toBedId);
      if (a.bed_id) run("UPDATE beds SET status='cleaning' WHERE id=?", a.bed_id);
      run('INSERT INTO bed_moves(admission_id,from_bed_id,to_bed_id,moved_at,reason) VALUES(?,?,?,?,?)', admissionId, a.bed_id, toBedId, nowIso(), reason || null);
      audit('transfer', `#${admissionId} → ${to.code}`);
      return { ok: true };
    },

    // ------------------------------------------------------------ ER
    'er.list'({ status = 'open' } = {}) {
      const where = status === 'open' ? "v.status IN ('waiting','in_treatment')" : status === 'all' ? '1=1' : 'v.status=?';
      const params = status === 'open' || status === 'all' ? [] : [status];
      return all(`SELECT v.*, d.name_ar AS doctor_ar, d.name_en AS doctor_en, p.mrn
        FROM er_visits v LEFT JOIN doctors d ON d.id=v.doctor_id LEFT JOIN patients p ON p.id=v.patient_id
        WHERE ${where} ORDER BY CASE v.status WHEN 'waiting' THEN 0 WHEN 'in_treatment' THEN 1 ELSE 2 END, v.triage, v.arrival_at`, ...params)
        .map((v) => ({ ...v, wait_min: Math.max(0, Math.round((Date.now() - new Date(v.arrival_at)) / 60000)) }));
    },
    'er.create'({ patientId, name_ar, name_en, gender, age, triage, complaint_ar, complaint_en }) {
      let nm = { ar: name_ar, en: name_en, gender, age };
      if (patientId) {
        const p = one('SELECT * FROM patients WHERE id=?', patientId);
        if (p) nm = { ar: `${p.first_ar} ${p.last_ar}`, en: `${p.first_en} ${p.last_en}`, gender: p.gender,
          age: p.birth_date ? Math.floor((Date.now() - new Date(p.birth_date).getTime()) / 31557600000) : age };
      }
      const r = run(`INSERT INTO er_visits(patient_id,name_ar,name_en,gender,age,arrival_at,triage,complaint_ar,complaint_en,status)
        VALUES(?,?,?,?,?,?,?,?,?,'waiting')`, patientId || null, nm.ar, nm.en, nm.gender || 'male', nm.age || null,
        nowIso(), triage || 3, complaint_ar || null, complaint_en || null);
      audit('er.create', `${nm.ar} — درجة ${triage || 3}`);
      return { ok: true, id: r.lastInsertRowid };
    },
    'er.update'({ id, triage, status, doctorId, room, notes }) {
      const v = one('SELECT * FROM er_visits WHERE id=?', id);
      if (!v) throw new Error('visit not found');
      const next = {
        triage: triage == null ? v.triage : triage,
        status: status || v.status,
        doctor_id: doctorId == null ? v.doctor_id : doctorId,
        room: room == null ? v.room : room,
        notes: notes == null ? v.notes : notes
      };
      const closed = ['discharged', 'admitted', 'left'].includes(next.status) ? (v.closed_at || nowIso()) : null;
      run('UPDATE er_visits SET triage=?, status=?, doctor_id=?, room=?, notes=?, closed_at=? WHERE id=?',
        next.triage, next.status, next.doctor_id, next.room, next.notes, closed, id);
      audit('er.update', `#${id} → ${next.status} (درجة ${next.triage})`);
      return { ok: true };
    },
    'er.admit'({ id, bedId, doctorId, diagnosis_ar, diagnosis_en }) {
      const v = one('SELECT * FROM er_visits WHERE id=?', id);
      if (!v) throw new Error('visit not found');
      const bed = one('SELECT * FROM beds WHERE id=?', bedId);
      if (!bed) throw new Error('bed not found');
      if (bed.status === 'occupied') throw new Error('bed is already occupied');
      const at = nowIso();
      const r = run(`INSERT INTO admissions(patient_id,bed_id,department_id,doctor_id,admitted_at,status,type,diagnosis_ar,diagnosis_en,created_at)
        VALUES(?,?,?,?,?,'active','er',?,?,?)`, v.patient_id, bedId, bed.department_id, doctorId || v.doctor_id || null, at,
        diagnosis_ar || v.complaint_ar, diagnosis_en || v.complaint_en, at);
      run("UPDATE beds SET status='occupied' WHERE id=?", bedId);
      run("UPDATE er_visits SET status='admitted', admission_id=?, closed_at=? WHERE id=?", r.lastInsertRowid, at, id);
      audit('er.admit', `${v.name_ar} → ${bed.code}`);
      return { ok: true, admissionId: r.lastInsertRowid };
    },

    // ------------------------------------------------------- doctors & rota
    'doctors.list'() {
      return all(`SELECT d.*, dp.name_ar AS dept_ar, dp.name_en AS dept_en, dp.accent,
          (SELECT code FROM shifts s WHERE s.doctor_id=d.id AND s.shift_date=date('now','localtime')) today_shift,
          (SELECT COUNT(*) FROM admissions a WHERE a.doctor_id=d.id AND a.status='active') active_admissions,
          (SELECT COUNT(*) FROM orders o WHERE o.doctor_id=d.id AND o.status IN ('ordered','active')) open_orders
        FROM doctors d LEFT JOIN departments dp ON dp.id=d.department_id
        WHERE d.active=1 ORDER BY dp.id, d.name_ar`);
    },
    'doctors.create'({ name_ar, name_en, specialty_ar, specialty_en, department_id, phone }) {
      const n = one('SELECT COUNT(*) c FROM doctors').c + 1;
      const r = run('INSERT INTO doctors(code,name_ar,name_en,specialty_ar,specialty_en,department_id,phone,active) VALUES(?,?,?,?,?,?,?,1)',
        `DR-${String(n).padStart(3, '0')}`, name_ar, name_en || name_ar, specialty_ar || '', specialty_en || '', department_id || null, phone || null);
      audit('doctor.create', name_ar);
      return { ok: true, id: r.lastInsertRowid };
    },
    'rota.week'({ start } = {}) {
      const s = start || one("SELECT date('now','localtime','-' || ((strftime('%w','now','localtime')+1)%7) || ' days') d").d;
      const days = all(`WITH RECURSIVE seq(d) AS (SELECT date(?) UNION ALL SELECT date(d,'+1 day') FROM seq WHERE d < date(?,'+6 days')) SELECT d FROM seq`, s, s).map((r) => r.d);
      const docs = all(`SELECT d.id, d.name_ar, d.name_en, d.specialty_ar, d.specialty_en, dp.name_ar AS dept_ar, dp.name_en AS dept_en, dp.accent
        FROM doctors d LEFT JOIN departments dp ON dp.id=d.department_id WHERE d.active=1 ORDER BY dp.id, d.name_ar`);
      const shifts = all('SELECT doctor_id, shift_date, code FROM shifts WHERE shift_date BETWEEN ? AND ?', days[0], days[6]);
      return {
        start: days[0],
        days,
        rows: docs.map((d) => ({
          doctor: d,
          shifts: Object.fromEntries(days.map((day) => [day, (shifts.find((s2) => s2.doctor_id === d.id && s2.shift_date === day) || {}).code || 'off']))
        }))
      };
    },
    'rota.set'({ doctorId, date, code }) {
      run('INSERT INTO shifts(doctor_id,shift_date,code) VALUES(?,?,?) ON CONFLICT(doctor_id,shift_date) DO UPDATE SET code=excluded.code', doctorId, date, code);
      return { ok: true };
    },

    // -------------------------------------------------- orders & nursing
    'orders.list'({ kind = '', status = 'open', q = '', admissionId = null } = {}) {
      const like = `%${q}%`;
      return all(`SELECT o.*, p.mrn, p.first_ar, p.last_ar, p.first_en, p.last_en, b.code AS bed_code,
          dr.name_ar AS doctor_ar, dr.name_en AS doctor_en,
          (SELECT MAX(given_at) FROM administrations ad WHERE ad.order_id=o.id) last_given,
          (SELECT COUNT(*) FROM administrations ad WHERE ad.order_id=o.id) given_count
        FROM orders o JOIN patients p ON p.id=o.patient_id
        LEFT JOIN admissions a ON a.id=o.admission_id LEFT JOIN beds b ON b.id=a.bed_id
        LEFT JOIN doctors dr ON dr.id=o.doctor_id
        WHERE (?='' OR o.kind=?) AND (?='all' OR (?='open' AND o.status IN ('ordered','active')) OR o.status=?)
          AND (? IS NULL OR o.admission_id=?)
          AND (?='' OR p.first_ar LIKE ? OR p.last_ar LIKE ? OR p.mrn LIKE ? OR o.title_ar LIKE ? OR o.title_en LIKE ?)
        ORDER BY CASE o.priority WHEN 'stat' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END, o.created_at DESC LIMIT 400`,
        kind, kind, status, status, status, admissionId, admissionId, q, like, like, like, like, like);
    },
    'orders.create'(d) {
      const r = run(`INSERT INTO orders(patient_id,admission_id,er_visit_id,doctor_id,kind,title_ar,title_en,priority,status,dose,route,frequency,notes,created_at)
        VALUES(?,?,?,?,?,?,?,?,'ordered',?,?,?,?,?)`,
        d.patientId, d.admissionId || null, d.erVisitId || null, d.doctorId || null, d.kind, d.title_ar, d.title_en || d.title_ar,
        d.priority || 'routine', d.dose || null, d.route || null, d.frequency || null, d.notes || null, nowIso());
      audit('order.create', `${d.title_ar} — ${d.priority}`);
      return { ok: true, id: r.lastInsertRowid };
    },
    'orders.setStatus'({ id, status }) {
      run('UPDATE orders SET status=?, completed_at=? WHERE id=?', status, ['completed', 'cancelled'].includes(status) ? nowIso() : null, id);
      audit('order.status', `#${id} → ${status}`);
      return { ok: true };
    },
    'nursing.tasks'() {
      return all(`SELECT o.*, p.first_ar, p.last_ar, p.first_en, p.last_en, p.mrn, b.code AS bed_code,
          d.name_ar AS dept_ar, d.name_en AS dept_en,
          (SELECT MAX(given_at) FROM administrations ad WHERE ad.order_id=o.id) last_given,
          (SELECT COUNT(*) FROM administrations ad WHERE ad.order_id=o.id) given_count
        FROM orders o JOIN patients p ON p.id=o.patient_id
        JOIN admissions a ON a.id=o.admission_id JOIN beds b ON b.id=a.bed_id JOIN departments d ON d.id=a.department_id
        WHERE o.status IN ('ordered','active') AND o.kind IN ('medication','nursing')
        ORDER BY CASE o.priority WHEN 'stat' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END, o.created_at`)
        .map((o) => {
          const last = o.last_given ? new Date(o.last_given).getTime() : new Date(o.created_at).getTime();
          const dueMin = 240;
          return { ...o, due_at: new Date(last + dueMin * 60000).toISOString(), overdue: Date.now() > last + dueMin * 60000 };
        });
    },
    'nursing.give'({ orderId, dose, note, by }) {
      const o = one('SELECT * FROM orders WHERE id=?', orderId);
      if (!o) throw new Error('order not found');
      run('INSERT INTO administrations(order_id,admission_id,given_at,given_by,dose,note) VALUES(?,?,?,?,?,?)',
        orderId, o.admission_id, nowIso(), by || 'تمريض / Nursing', dose || o.dose, note || null);
      if (o.status === 'ordered') run("UPDATE orders SET status='active' WHERE id=?", orderId);
      audit('nursing.give', `${o.title_ar} — ${o.dose || ''}`);
      return { ok: true };
    },
    'vitals.record'(d) {
      run(`INSERT INTO vitals(patient_id,admission_id,er_visit_id,recorded_at,temp,hr,rr,sys,dia,spo2,pain,recorded_by)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`, d.patientId, d.admissionId || null, d.erVisitId || null, nowIso(),
        d.temp || null, d.hr || null, d.rr || null, d.sys || null, d.dia || null, d.spo2 || null, d.pain == null ? null : d.pain, d.by || 'تمريض / Nursing');
      audit('vitals', `#${d.patientId}`);
      return { ok: true };
    },
    'vitals.list'({ admissionId, patientId }) {
      return all(`SELECT * FROM vitals WHERE (? IS NULL OR admission_id=?) AND (? IS NULL OR patient_id=?) ORDER BY recorded_at DESC LIMIT 40`,
        admissionId || null, admissionId || null, patientId || null, patientId || null);
    },

    // ------------------------------------------------------------- billing
    'invoices.list'({ q = '', status = 'all' } = {}) {
      const like = `%${q}%`;
      const rows = all(INVOICE_VIEW + ` WHERE (?='' OR p.mrn LIKE ? OR p.first_ar LIKE ? OR p.last_ar LIKE ? OR i.number LIKE ?)
        ORDER BY i.issued_at DESC`, q, like, like, like, like).map(decorateInvoice);
      return status === 'all' ? rows : rows.filter((r) => r.status === status);
    },
    'invoices.get'({ id }) {
      const inv = decorateInvoice(one(INVOICE_VIEW + ' WHERE i.id=?', id));
      const items = all('SELECT * FROM invoice_items WHERE invoice_id=?', id);
      const payments = all('SELECT * FROM payments WHERE invoice_id=? ORDER BY paid_at', id);
      return { invoice: inv, items, payments };
    },
    'invoices.create'({ patientId, admissionId, items, notes }) {
      const seq = one('SELECT COUNT(*) c FROM invoices').c + 1001;
      const r = run('INSERT INTO invoices(number,patient_id,admission_id,issued_at,notes) VALUES(?,?,?,?,?)',
        `INV-2026-${seq}`, patientId, admissionId || null, nowIso(), notes || null);
      const invId = r.lastInsertRowid;
      for (const it of items) {
        run('INSERT INTO invoice_items(invoice_id,desc_ar,desc_en,category,qty,unit_price) VALUES(?,?,?,?,?,?)',
          invId, it.desc_ar, it.desc_en || it.desc_ar, it.category || 'service', it.qty || 1, it.unit_price || 0);
      }
      audit('invoice.create', `#${invId} — ${items.length} بند`);
      return { ok: true, id: invId };
    },
    'payments.add'({ invoiceId, amount, method, reference, note }) {
      if (!(amount > 0)) throw new Error('amount must be positive');
      run('INSERT INTO payments(invoice_id,amount,method,paid_at,reference,note) VALUES(?,?,?,?,?,?)',
        invoiceId, amount, method || 'cash', nowIso(), reference || null, note || null);
      audit('payment', `فاتورة #${invoiceId} — ${amount} (${method || 'cash'})`);
      return { ok: true };
    },
    'insurers.list'() {
      return all(`SELECT ins.*, (SELECT COUNT(*) FROM patients p WHERE p.insurer_id=ins.id) patients FROM insurers ins ORDER BY ins.id`);
    },
    'insurers.update'({ id, coverage, active }) {
      const cur = one('SELECT * FROM insurers WHERE id=?', id);
      run('UPDATE insurers SET coverage=?, active=? WHERE id=?', coverage == null ? cur.coverage : coverage,
        active == null ? cur.active : active ? 1 : 0, id);
      audit('insurer.update', `#${id}`);
      return { ok: true };
    },
    'billing.summary'() {
      const rows = all(INVOICE_VIEW).map(decorateInvoice);
      const byCat = all(`SELECT ii.category, SUM(ii.qty*ii.unit_price) total FROM invoice_items ii GROUP BY ii.category ORDER BY total DESC`);
      const byMethod = all(`SELECT method, SUM(amount) total, COUNT(*) count FROM payments GROUP BY method ORDER BY total DESC`);
      return {
        totals: {
          billed: rows.reduce((s, r) => s + r.total, 0),
          collected: rows.reduce((s, r) => s + r.paid, 0),
          outstanding: rows.reduce((s, r) => s + Math.max(0, r.balance), 0),
          insurance_share: rows.reduce((s, r) => s + (r.balance > 0 ? Math.round(r.insurer_share * (r.balance / (r.total || 1))) : 0), 0),
          open_count: rows.filter((r) => r.status !== 'paid').length,
          paid_count: rows.filter((r) => r.status === 'paid').length
        },
        by_category: byCat,
        by_method: byMethod
      };
    },

    // ------------------------------------------------------------- reports
    'reports.occupancy'() {
      return api['dashboard.occupancy']();
    },
    'reports.flow'({ start, end }) {
      return all(`WITH RECURSIVE seq(d) AS (
          SELECT date(?) UNION ALL SELECT date(d,'+1 day') FROM seq WHERE d < date(?)
        )
        SELECT seq.d AS date,
          (SELECT COUNT(*) FROM admissions a WHERE date(a.admitted_at,'localtime')=seq.d) admissions,
          (SELECT COUNT(*) FROM admissions a WHERE date(a.discharged_at,'localtime')=seq.d) discharges,
          (SELECT COUNT(*) FROM er_visits e WHERE date(e.arrival_at,'localtime')=seq.d) er_visits,
          (SELECT COALESCE(SUM(py.amount),0) FROM payments py WHERE date(py.paid_at,'localtime')=seq.d) revenue
        FROM seq`, start, end);
    },
    'reports.revenue'({ start, end }) {
      const byDay = all(`SELECT date(paid_at,'localtime') d, SUM(amount) total FROM payments
        WHERE date(paid_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY d ORDER BY d`, start, end);
      const byCat = all(`SELECT ii.category, SUM(ii.qty*ii.unit_price) total FROM invoice_items ii
        JOIN invoices i ON i.id=ii.invoice_id WHERE date(i.issued_at,'localtime') BETWEEN date(?) AND date(?)
        GROUP BY ii.category ORDER BY total DESC`, start, end);
      const byMethod = all(`SELECT method, SUM(amount) total FROM payments WHERE date(paid_at,'localtime') BETWEEN date(?) AND date(?)
        GROUP BY method ORDER BY total DESC`, start, end);
      const byInsurer = all(`SELECT COALESCE(ins.name_ar,'') name_ar, COALESCE(ins.name_en,'') name_en, COUNT(i.id) invoices,
          SUM((SELECT COALESCE(SUM(qty*unit_price),0) FROM invoice_items ii WHERE ii.invoice_id=i.id)) total
        FROM invoices i JOIN patients p ON p.id=i.patient_id LEFT JOIN insurers ins ON ins.id=p.insurer_id
        WHERE date(i.issued_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY ins.id ORDER BY total DESC`, start, end);
      return { by_day: byDay, by_category: byCat, by_method: byMethod, by_insurer: byInsurer };
    },
    'reports.er'({ start, end }) {
      const byTriage = all(`SELECT triage, COUNT(*) count FROM er_visits
        WHERE date(arrival_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY triage ORDER BY triage`, start, end);
      const byStatus = all(`SELECT status, COUNT(*) count FROM er_visits
        WHERE date(arrival_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY status`, start, end);
      const byComplaint = all(`SELECT complaint_ar, complaint_en, COUNT(*) count FROM er_visits
        WHERE date(arrival_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY complaint_ar ORDER BY count DESC LIMIT 8`, start, end);
      const avg = one(`SELECT AVG((julianday(closed_at)-julianday(arrival_at))*24*60) avg_wait FROM er_visits
        WHERE closed_at IS NOT NULL AND date(arrival_at,'localtime') BETWEEN date(?) AND date(?)`, start, end);
      return { by_triage: byTriage, by_status: byStatus, by_complaint: byComplaint, avg_minutes: avg ? Math.round(avg.avg_wait || 0) : 0 };
    },
    'reports.doctors'() {
      return all(`SELECT d.id, d.name_ar, d.name_en, d.specialty_ar, d.specialty_en, dp.name_ar AS dept_ar, dp.name_en AS dept_en,
          (SELECT COUNT(*) FROM admissions a WHERE a.doctor_id=d.id AND a.status='active') active_admissions,
          (SELECT COUNT(*) FROM admissions a WHERE a.doctor_id=d.id AND a.status='discharged'
             AND date(a.discharged_at,'localtime') >= date('now','localtime','-30 days')) discharges_30d,
          (SELECT COUNT(*) FROM orders o WHERE o.doctor_id=d.id AND o.status IN ('ordered','active')) open_orders,
          (SELECT COUNT(*) FROM orders o WHERE o.doctor_id=d.id) total_orders
        FROM doctors d LEFT JOIN departments dp ON dp.id=d.department_id WHERE d.active=1
        ORDER BY active_admissions DESC, total_orders DESC`);
    },
    'reports.beds'() {
      return all(`SELECT d.name_ar, d.name_en, b.code, b.kind, b.status,
          p.mrn, p.first_ar, p.last_ar, p.first_en, p.last_en, a.admitted_at
        FROM beds b JOIN departments d ON d.id=b.department_id
        LEFT JOIN admissions a ON a.bed_id=b.id AND a.status='active'
        LEFT JOIN patients p ON p.id=a.patient_id ORDER BY d.id, b.code`);
    },
    'reports.invoices'({ start, end, status = 'all' }) {
      const rows = all(INVOICE_VIEW + ` WHERE date(i.issued_at,'localtime') BETWEEN date(?) AND date(?) ORDER BY i.issued_at DESC`,
        start, end).map(decorateInvoice);
      return status === 'all' ? rows : rows.filter((r) => r.status === status);
    },
    'reports.discharges'({ start, end }) {
      return all(`SELECT a.id, a.admitted_at, a.discharged_at, a.diagnosis_ar, a.diagnosis_en, a.discharge_summary,
          p.mrn, p.first_ar, p.last_ar, p.first_en, p.last_en, b.code AS bed_code, d.name_ar AS dept_ar, d.name_en AS dept_en,
          dr.name_ar AS doctor_ar, dr.name_en AS doctor_en,
          ROUND((julianday(a.discharged_at)-julianday(a.admitted_at))) los_days
        FROM admissions a JOIN patients p ON p.id=a.patient_id
        LEFT JOIN beds b ON b.id=a.bed_id LEFT JOIN departments d ON d.id=a.department_id LEFT JOIN doctors dr ON dr.id=a.doctor_id
        WHERE a.status='discharged' AND date(a.discharged_at,'localtime') BETWEEN date(?) AND date(?) ORDER BY a.discharged_at DESC`, start, end);
    }
  };

  return function rpc(action, params) {
    const fn = api[action];
    if (!fn) throw new Error(`unknown action: ${action}`);
    return fn(params || {});
  };
}

module.exports = { buildRpc };
