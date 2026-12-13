'use strict';
const Database = require('better-sqlite3');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS departments(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  name_ar TEXT NOT NULL, name_en TEXT NOT NULL,
  floor INTEGER DEFAULT 1, phone TEXT, accent TEXT
);

CREATE TABLE IF NOT EXISTS beds(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  department_id INTEGER NOT NULL REFERENCES departments(id),
  code TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL DEFAULT 'ward',
  status TEXT NOT NULL DEFAULT 'available',
  note TEXT
);

CREATE TABLE IF NOT EXISTS patients(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mrn TEXT UNIQUE NOT NULL,
  first_ar TEXT NOT NULL, last_ar TEXT NOT NULL,
  first_en TEXT NOT NULL, last_en TEXT NOT NULL,
  gender TEXT NOT NULL, birth_date TEXT, phone TEXT, national_id TEXT,
  blood_type TEXT, address TEXT,
  insurer_id INTEGER, policy_no TEXT, allergies TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS doctors(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  name_ar TEXT NOT NULL, name_en TEXT NOT NULL,
  specialty_ar TEXT, specialty_en TEXT,
  department_id INTEGER REFERENCES departments(id),
  phone TEXT, active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS admissions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  bed_id INTEGER REFERENCES beds(id),
  department_id INTEGER REFERENCES departments(id),
  doctor_id INTEGER REFERENCES doctors(id),
  admitted_at TEXT NOT NULL,
  discharged_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  type TEXT NOT NULL DEFAULT 'elective',
  diagnosis_ar TEXT, diagnosis_en TEXT,
  discharge_summary TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bed_moves(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admission_id INTEGER NOT NULL REFERENCES admissions(id),
  from_bed_id INTEGER, to_bed_id INTEGER,
  moved_at TEXT NOT NULL, reason TEXT
);

CREATE TABLE IF NOT EXISTS shifts(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  doctor_id INTEGER NOT NULL REFERENCES doctors(id),
  shift_date TEXT NOT NULL,
  code TEXT NOT NULL,
  UNIQUE(doctor_id, shift_date)
);

CREATE TABLE IF NOT EXISTS er_visits(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER REFERENCES patients(id),
  name_ar TEXT, name_en TEXT, gender TEXT, age INTEGER,
  arrival_at TEXT NOT NULL,
  triage INTEGER NOT NULL DEFAULT 3,
  complaint_ar TEXT, complaint_en TEXT,
  status TEXT NOT NULL DEFAULT 'waiting',
  doctor_id INTEGER REFERENCES doctors(id),
  room TEXT, closed_at TEXT, notes TEXT,
  admission_id INTEGER
);

CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  admission_id INTEGER, er_visit_id INTEGER,
  doctor_id INTEGER REFERENCES doctors(id),
  kind TEXT NOT NULL,
  title_ar TEXT NOT NULL, title_en TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'routine',
  status TEXT NOT NULL DEFAULT 'ordered',
  dose TEXT, route TEXT, frequency TEXT,
  notes TEXT,
  created_at TEXT NOT NULL, completed_at TEXT
);

CREATE TABLE IF NOT EXISTS administrations(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  admission_id INTEGER,
  given_at TEXT NOT NULL, given_by TEXT, dose TEXT, note TEXT
);

CREATE TABLE IF NOT EXISTS vitals(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  admission_id INTEGER, er_visit_id INTEGER,
  recorded_at TEXT NOT NULL,
  temp REAL, hr INTEGER, rr INTEGER, sys INTEGER, dia INTEGER, spo2 INTEGER, pain INTEGER,
  recorded_by TEXT
);

CREATE TABLE IF NOT EXISTS insurers(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name_ar TEXT NOT NULL, name_en TEXT NOT NULL,
  coverage INTEGER NOT NULL DEFAULT 80, phone TEXT, active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS invoices(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT UNIQUE NOT NULL,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  admission_id INTEGER, er_visit_id INTEGER,
  issued_at TEXT NOT NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS invoice_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  desc_ar TEXT NOT NULL, desc_en TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'service',
  qty REAL NOT NULL DEFAULT 1, unit_price REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount REAL NOT NULL, method TEXT NOT NULL DEFAULT 'cash',
  paid_at TEXT NOT NULL, reference TEXT, note TEXT
);

CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, actor TEXT, action TEXT NOT NULL, detail TEXT
);

CREATE INDEX IF NOT EXISTS idx_adm_status ON admissions(status);
CREATE INDEX IF NOT EXISTS idx_adm_patient ON admissions(patient_id);
CREATE INDEX IF NOT EXISTS idx_orders_adm ON orders(admission_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_er_status ON er_visits(status);
CREATE INDEX IF NOT EXISTS idx_vitals_adm ON vitals(admission_id);
CREATE INDEX IF NOT EXISTS idx_inv_patient ON invoices(patient_id);
CREATE INDEX IF NOT EXISTS idx_pay_inv ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_shifts_date ON shifts(shift_date);
`;

// ---------------------------------------------------------------- seed helpers
function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const AR_FIRST_M = ['أحمد','محمود','مصطفى','سيد','إبراهيم','خالد','يوسف','عمر','طارق','حسن','حسين','علي','سامي','نادر','رامي','كريم','وليد','شريف','عمرو','هشام','مجدي','أشرف','سعيد','فتحي','عبد الله','إيهاب','أيمن','باسم','جلال','رمضان'];
const EN_FIRST_M = ['Ahmed','Mahmoud','Mostafa','Sayed','Ibrahim','Khaled','Youssef','Omar','Tarek','Hassan','Hussein','Ali','Samy','Nader','Ramy','Karim','Waleed','Sherif','Amr','Hisham','Magdy','Ashraf','Saeed','Fathy','Abdullah','Ehab','Ayman','Bassem','Galal','Ramadan'];
const AR_FIRST_F = ['منى','سارة','هدى','نيفين','أمل','فاطمة','عبير','داليا','رانيا','شيماء','مريم','ياسمين','نهى','سلمى','إيمان','هالة','غادة','أسماء','رحاب','سناء','منال','لبنى','وفاء','نجلاء','بسمة'];
const EN_FIRST_F = ['Mona','Sara','Hoda','Niven','Amal','Fatma','Abeer','Dalia','Rania','Shaimaa','Mariam','Yasmine','Noha','Salma','Iman','Hala','Ghada','Asmaa','Rehab','Sanaa','Manal','Lobna','Wafaa','Naglaa','Bassma'];
const AR_LAST = ['عبد الرحمن','السيد','فؤاد','شعبان','عادل','كامل','زكي','لطفي','صابر','فتح الله','الجندي','الشرقاوي','المنصوري','العدل','حجازي','سليمان','رشدي','بركات','الغزالي','النجار','عبد العال','الشامي','قنديل','مرسي','الديب'];
const EN_LAST = ['Abdelrahman','El-Sayed','Fouad','Shaaban','Adel','Kamel','Zaki','Lotfy','Saber','Fathallah','El-Gendy','El-Sharkawy','El-Mansoury','El-Adl','Hegazy','Soliman','Roshdy','Barakat','El-Ghazaly','El-Naggar','Abdel-Aal','El-Shamy','Kandil','Morsy','El-Deeb'];
const STREETS_AR = ['شارع الجمهورية','شارع الجيش','ميدان المحطة','شارع النيل','شارع بورسعيد','شارع التحرير','شارع المدارس'];
const STREETS_EN = ['Gomhoria St','El-Geish St','Station Sq','Nile St','Port Said St','Tahrir St','Schools St'];
const CITIES_AR = ['المنصورة','طلخا','ميت غمر','دكرنس','أجا','شربين','بلقاس'];
const CITIES_EN = ['Mansoura','Talkha','Mit Ghamr','Dekernes','Aga','Sherbin','Belqas'];

const DEPTS = [
  { code:'ER',   ar:'الطوارئ',            en:'Emergency',        floor:0, accent:'#ff5c6c', phone:'1100', beds:6,  kinds:['er'] },
  { code:'ICU',  ar:'العناية المركزة',     en:'Intensive Care',   floor:3, accent:'#a78bfa', phone:'1201', beds:8,  kinds:['icu'] },
  { code:'INT',  ar:'الباطنة',             en:'Internal Medicine',floor:2, accent:'#35e0a1', phone:'1301', beds:14, kinds:['ward','ward','private'] },
  { code:'SUR',  ar:'الجراحة العامة',      en:'General Surgery',  floor:4, accent:'#6c8cff', phone:'1401', beds:12, kinds:['ward','ward','private'] },
  { code:'ORT',  ar:'العظام',              en:'Orthopedics',      floor:4, accent:'#f5a524', phone:'1402', beds:10, kinds:['ward','private'] },
  { code:'PED',  ar:'الأطفال',             en:'Pediatrics',       floor:1, accent:'#38bdf8', phone:'1101', beds:12, kinds:['ward','private'] },
  { code:'CAR',  ar:'القلب',               en:'Cardiology',       floor:3, accent:'#fb7185', phone:'1202', beds:10, kinds:['ward','private'] },
  { code:'OBG',  ar:'النساء والتوليد',     en:'Obstetrics',       floor:5, accent:'#e879f9', phone:'1501', beds:10, kinds:['ward','private'] }
];

const DOCTORS = [
  { ar:'أحمد فتحي',      en:'Ahmed Fathy',      sa:'استشاري باطنة',        se:'Internal Medicine Consultant', d:'INT' },
  { ar:'كريم بركات',     en:'Karim Barakat',    sa:'أخصائي باطنة',         se:'Internal Medicine Specialist', d:'INT' },
  { ar:'شريف العدل',     en:'Sherif El-Adl',    sa:'استشاري جراحة عامة',   se:'General Surgery Consultant',   d:'SUR' },
  { ar:'حسين لطفي',      en:'Hussein Lotfy',    sa:'أخصائي جراحة',         se:'Surgery Specialist',           d:'SUR' },
  { ar:'طارق الشرقاوي',  en:'Tarek El-Sharkawy',sa:'استشاري عظام',         se:'Orthopedics Consultant',       d:'ORT' },
  { ar:'مصطفى كامل',     en:'Mostafa Kamel',    sa:'أخصائي عظام',          se:'Orthopedics Specialist',       d:'ORT' },
  { ar:'هالة منصور',     en:'Hala Mansour',     sa:'استشاري أطفال',        se:'Pediatrics Consultant',        d:'PED' },
  { ar:'سلمى سليمان',    en:'Salma Soliman',    sa:'أخصائي أطفال',         se:'Pediatrics Specialist',        d:'PED' },
  { ar:'رانيا صابر',     en:'Rania Saber',      sa:'استشاري قلب',          se:'Cardiology Consultant',        d:'CAR' },
  { ar:'داليا زكي',      en:'Dalia Zaki',       sa:'أخصائي قلب',           se:'Cardiology Specialist',        d:'CAR' },
  { ar:'مريم حجازي',     en:'Mariam Hegazy',    sa:'استشاري نساء وتوليد',  se:'OB/GYN Consultant',            d:'OBG' },
  { ar:'نيفين رشدي',     en:'Niven Roshdy',     sa:'أخصائي طوارئ',         se:'Emergency Specialist',         d:'ER' },
  { ar:'إيمان فؤاد',     en:'Iman Fouad',       sa:'أخصائي طوارئ',         se:'Emergency Specialist',         d:'ER' },
  { ar:'عمر الغزالي',    en:'Omar El-Ghazaly',  sa:'استشاري تخدير وعناية', se:'Anesthesia & ICU Consultant',  d:'ICU' },
  { ar:'أيمن النجار',    en:'Ayman El-Naggar',  sa:'أخصائي عناية مركزة',   se:'ICU Specialist',               d:'ICU' },
  { ar:'باسم قنديل',     en:'Bassem Kandil',    sa:'استشاري باطنة',        se:'Internal Medicine Consultant', d:'INT' }
];

const DIAGNOSES = [
  { ar:'التهاب رئوي حاد',            en:'Acute pneumonia' },
  { ar:'قصور قلبي مزمن',             en:'Chronic heart failure' },
  { ar:'التهاب مرارة حاد',           en:'Acute cholecystitis' },
  { ar:'كسر في عنق الفخذ',           en:'Femoral neck fracture' },
  { ar:'التهاب زائدة دودية',         en:'Acute appendicitis' },
  { ar:'نزلة معوية حادة',            en:'Acute gastroenteritis' },
  { ar:'ارتفاع حاد في ضغط الدم',     en:'Hypertensive urgency' },
  { ar:'التهاب رئوي شعبي',           en:'Bronchopneumonia' },
  { ar:'جلطة قلبية حادة',            en:'Acute myocardial infarction' },
  { ar:'فشل كلوي حاد',               en:'Acute kidney injury' },
  { ar:'التهاب بولي',                en:'Urinary tract infection' },
  { ar:'متابعة بعد عملية',           en:'Post-operative follow-up' },
  { ar:'ربو شعبي حاد',               en:'Acute asthma exacerbation' },
  { ar:'التهاب سحايا',               en:'Meningitis' },
  { ar:'حالة ولادة طبيعية',          en:'Normal delivery' },
  { ar:'سكري غير متزن',              en:'Uncontrolled diabetes' }
];

const ER_COMPLAINTS = [
  { ar:'ألم بالصدر',            en:'Chest pain', t:[1,2,2,3] },
  { ar:'ضيق تنفس',              en:'Shortness of breath', t:[1,2,2,3] },
  { ar:'صداع شديد',             en:'Severe headache', t:[3,4,4,5] },
  { ar:'مغص كلوي',              en:'Renal colic', t:[3,4,4,5] },
  { ar:'جرح قطعي باليد',        en:'Hand laceration', t:[3,4,5,5] },
  { ar:'ارتفاع في درجة الحرارة',en:'High fever', t:[2,3,3,4] },
  { ar:'إغماء',                 en:'Syncope', t:[1,2,3,3] },
  { ar:'قيء متكرر',             en:'Recurrent vomiting', t:[3,4,4,5] },
  { ar:'التواء بالكاحل',        en:'Ankle sprain', t:[4,5,5,5] },
  { ar:'ألم بطن حاد',           en:'Acute abdominal pain', t:[2,3,3,4] }
];

const ORDER_TEMPLATES = [
  { kind:'medication', ar:'سيفترياكسون ١ جم وريد', en:'Ceftriaxone 1g IV', dose:'1 g', route:'IV', freq:'كل ١٢ ساعة', pr:'routine' },
  { kind:'medication', ar:'باراسيتامول ٥٠٠ مجم', en:'Paracetamol 500mg', dose:'500 mg', route:'PO', freq:'كل ٦ ساعات', pr:'routine' },
  { kind:'medication', ar:'إنسولين أكت رابيد', en:'Insulin Actrapid', dose:'8 units', route:'SC', freq:'قبل الأكل', pr:'urgent' },
  { kind:'medication', ar:'نورأدرينالين وريد', en:'Noradrenaline infusion', dose:'0.1 mcg/kg/min', route:'IV', freq:'مستمر', pr:'stat' },
  { kind:'medication', ar:'أوميبرازول ٤٠ مجم وريد', en:'Omeprazole 40mg IV', dose:'40 mg', route:'IV', freq:'يومياً', pr:'routine' },
  { kind:'lab', ar:'صورة دم كاملة CBC', en:'Complete blood count', pr:'routine' },
  { kind:'lab', ar:'وظائف كلى وأملاح', en:'Renal profile & electrolytes', pr:'urgent' },
  { kind:'lab', ar:'إنزيمات القلب Troponin', en:'Cardiac troponin', pr:'stat' },
  { kind:'lab', ar:'سكر عشوائي', en:'Random blood glucose', pr:'urgent' },
  { kind:'lab', ar:'تحليل بول', en:'Urine analysis', pr:'routine' },
  { kind:'imaging', ar:'أشعة سينية على الصدر', en:'Chest X-ray', pr:'routine' },
  { kind:'imaging', ar:'أشعة مقطعية على المخ', en:'CT brain', pr:'urgent' },
  { kind:'imaging', ar:'موجات صوتية على البطن', en:'Abdominal ultrasound', pr:'routine' },
  { kind:'imaging', ar:'رسم قلب ECG', en:'ECG', pr:'stat' },
  { kind:'nursing', ar:'قياس العلامات الحيوية كل ٤ ساعات', en:'Vitals every 4 hours', pr:'routine' },
  { kind:'nursing', ar:'سحب عينة غازات الدم', en:'ABG sampling', pr:'urgent' },
  { kind:'nursing', ar:'تغيير غيار الجرح', en:'Wound dressing change', pr:'routine' },
  { kind:'procedure', ar:'تركيب كانيولا وريدية', en:'IV cannula insertion', pr:'routine' },
  { kind:'procedure', ar:'غسيل كلوي', en:'Hemodialysis session', pr:'urgent' },
  { kind:'procedure', ar:'بزل قطني', en:'Lumbar puncture', pr:'urgent' }
];

const INVOICE_SERVICES = [
  { cat:'room',       ar:'إقامة غرفة',        en:'Room accommodation', price:750 },
  { cat:'room',       ar:'إقامة عناية مركزة', en:'ICU accommodation',  price:2400 },
  { cat:'service',    ar:'زيارة طبية',        en:'Physician visit',    price:300 },
  { cat:'service',    ar:'تمريض',             en:'Nursing care',       price:180 },
  { cat:'lab',        ar:'تحاليل معملية',     en:'Laboratory panel',   price:420 },
  { cat:'medication', ar:'أدوية ومستلزمات',   en:'Medications & supplies', price:610 },
  { cat:'procedure',  ar:'عملية جراحية',      en:'Surgical procedure', price:5200 },
  { cat:'procedure',  ar:'أشعة مقطعية',       en:'CT scan',            price:1100 }
];

function seed(db) {
  const rnd = makeRng(20261213);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const now = new Date();
  const iso = (d) => d.toISOString();
  const day = (d) => d.toISOString().slice(0, 10);
  const addDays = (d, n) => { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; };
  const addMins = (d, n) => new Date(d.getTime() + n * 60000);
  const setHour = (d, h, m = 0) => { const x = new Date(d.getTime()); x.setHours(h, m, 0, 0); return x; };

  const insDept = db.prepare('INSERT INTO departments(code,name_ar,name_en,floor,phone,accent) VALUES(?,?,?,?,?,?)');
  const deptIds = {};
  for (const d of DEPTS) {
    const r = insDept.run(d.code, d.ar, d.en, d.floor, d.phone, d.accent);
    deptIds[d.code] = r.lastInsertRowid;
  }

  const insBed = db.prepare('INSERT INTO beds(department_id,code,kind,status) VALUES(?,?,?,?)');
  const bedRows = [];
  for (const d of DEPTS) {
    for (let i = 1; i <= d.beds; i++) {
      const kind = d.kinds[(i - 1) % d.kinds.length];
      const code = `${d.code}-${String(i).padStart(2, '0')}`;
      const r = insBed.run(deptIds[d.code], code, kind, 'available');
      bedRows.push({ id: r.lastInsertRowid, dept: d.code, code, kind });
    }
  }

  const insDoc = db.prepare('INSERT INTO doctors(code,name_ar,name_en,specialty_ar,specialty_en,department_id,phone,active) VALUES(?,?,?,?,?,?,?,1)');
  const docIds = [];
  DOCTORS.forEach((d, i) => {
    const r = insDoc.run(`DR-${String(i + 1).padStart(3, '0')}`, d.ar, d.en, d.sa, d.se, deptIds[d.d], `010${ri(10000000, 99999999)}`);
    docIds.push({ id: r.lastInsertRowid, dept: d.d, ar: d.ar, en: d.en });
  });

  const insInsurer = db.prepare('INSERT INTO insurers(name_ar,name_en,coverage,phone,active) VALUES(?,?,?,?,1)');
  const insurerRows = [
    ['مصر للتأمين', 'Misr Insurance', 80, '19600'],
    ['التأمين الصحي الشامل', 'Universal Health Insurance', 100, '16767'],
    ['أكسا مصر', 'AXA Egypt', 70, '16555'],
    ['ميتلايف مصر', 'MetLife Egypt', 60, '16888']
  ];
  const insurerIds = insurerRows.map((r) => insInsurer.run(...r).lastInsertRowid);

  const insPatient = db.prepare(`INSERT INTO patients(mrn,first_ar,last_ar,first_en,last_en,gender,birth_date,phone,national_id,blood_type,address,insurer_id,policy_no,allergies,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const patients = [];
  const bloods = ['A+', 'O+', 'B+', 'AB+', 'A-', 'O-'];
  const allergyPool = ['', '', '', 'بنسلين / Penicillin', 'أسبرين / Aspirin', 'مكسرات / Nuts', 'سلفا / Sulfa'];
  for (let i = 0; i < 64; i++) {
    const female = rnd() < 0.5;
    const fi = ri(0, female ? AR_FIRST_F.length - 1 : AR_FIRST_M.length - 1);
    const li = ri(0, AR_LAST.length - 1);
    const firstAr = female ? AR_FIRST_F[fi] : AR_FIRST_M[fi];
    const firstEn = female ? EN_FIRST_F[fi] : EN_FIRST_M[fi];
    const age = ri(1, 88);
    const birth = new Date(now.getFullYear() - age, ri(0, 11), ri(1, 28));
    const hasIns = rnd() < 0.55;
    const r = insPatient.run(
      `MRN-${String(10420 + i)}`,
      firstAr, AR_LAST[li], firstEn, EN_LAST[li],
      female ? 'female' : 'male',
      day(birth),
      `01${ri(0, 2)}${ri(10000000, 99999999)}`,
      `${ri(2, 3)}${ri(10, 99)}${ri(1000000, 9999999)}${ri(10, 99)}`,
      pick(bloods),
      `${pick(STREETS_AR)}، ${pick(CITIES_AR)} / ${pick(STREETS_EN)}, ${pick(CITIES_EN)}`,
      hasIns ? pick(insurerIds) : null,
      hasIns ? `POL-${ri(100000, 999999)}` : null,
      pick(allergyPool),
      iso(addDays(now, -ri(30, 900)))
    );
    patients.push({ id: r.lastInsertRowid, ar: `${firstAr} ${AR_LAST[li]}`, en: `${firstEn} ${EN_LAST[li]}`, female, age });
  }

  const insAdm = db.prepare(`INSERT INTO admissions(patient_id,bed_id,department_id,doctor_id,admitted_at,discharged_at,status,type,diagnosis_ar,diagnosis_en,discharge_summary,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
  const updBed = db.prepare('UPDATE beds SET status=? WHERE id=?');
  const insMove = db.prepare('INSERT INTO bed_moves(admission_id,from_bed_id,to_bed_id,moved_at,reason) VALUES(?,?,?,?,?)');
  const insAudit = db.prepare('INSERT INTO audit(at,actor,action,detail) VALUES(?,?,?,?)');

  const byDept = (code) => bedRows.filter((b) => b.dept === code);
  const docsOf = (code) => docIds.filter((d) => d.dept === code);
  const admissions = [];
  let patientIdx = 0;

  // active admissions across departments (occupancy differs by ward for realism)
  const plan = [
    ['INT', 11], ['SUR', 8], ['ORT', 6], ['PED', 7], ['CAR', 7], ['OBG', 5], ['ICU', 6], ['ER', 3]
  ];
  for (const [code, count] of plan) {
    const beds = byDept(code).slice(0, count);
    const docs = docsOf(code).length ? docsOf(code) : docIds;
    for (const bed of beds) {
      const p = patients[patientIdx++ % patients.length];
      const dx = pick(DIAGNOSES);
      const daysAgo = ri(0, 8);
      let admittedAt = setHour(addDays(now, -daysAgo), ri(0, 22), ri(0, 59));
      if (admittedAt > addMins(now, -60)) admittedAt = addMins(now, -ri(120, 720));
      const type = rnd() < 0.45 ? 'er' : 'elective';
      const r = insAdm.run(p.id, bed.id, deptIds[code], pick(docs).id, iso(admittedAt), null, 'active', type, dx.ar, dx.en, null, iso(admittedAt));
      updBed.run('occupied', bed.id);
      admissions.push({ id: r.lastInsertRowid, patient: p, bed, dept: code, admittedAt, doctor: pick(docs) });
      insAudit.run(iso(addMins(admittedAt, 2)), 'استقبال / Reception', 'admit', `دخول ${p.ar} — ${bed.code}`);
    }
  }

  // discharged admissions in the last 14 days
  const freeBeds = bedRows.filter((b) => !admissions.some((a) => a.bed.id === b.id));
  for (let i = 0; i < 26; i++) {
    const bed = freeBeds[i % freeBeds.length];
    const p = patients[(patientIdx++ + 7) % patients.length];
    const dx = pick(DIAGNOSES);
    const stay = ri(2, 9);
    const outAt = setHour(addDays(now, -ri(0, 13)), ri(8, 18), ri(0, 59));
    const inAt = addDays(outAt, -stay);
    const docs = docsOf(bed.dept).length ? docsOf(bed.dept) : docIds;
    const r = insAdm.run(p.id, bed.id, deptIds[bed.dept], pick(docs).id, iso(inAt), iso(outAt), 'discharged', rnd() < 0.4 ? 'er' : 'elective', dx.ar, dx.en, 'تحسن الحالة وخروج بحالة مستقرة / Improved and discharged in stable condition', iso(inAt));
    admissions.push({ id: r.lastInsertRowid, patient: p, bed, dept: bed.dept, admittedAt: inAt, dischargedAt: outAt, doctor: pick(docs), discharged: true });
    insAudit.run(iso(outAt), 'تمريض / Nursing', 'discharge', `خروج ${p.ar} من ${bed.code}`);
  }

  // some beds cleaning / maintenance / reserved
  const cleanBeds = bedRows.filter((b) => !admissions.some((a) => a.bed.id === b.id && !a.discharged)).slice(0, 14);
  cleanBeds.slice(0, 6).forEach((b) => updBed.run('cleaning', b.id));
  cleanBeds.slice(6, 10).forEach((b) => updBed.run('reserved', b.id));
  cleanBeds.slice(10, 13).forEach((b) => updBed.run('maintenance', b.id));

  // ---- ER visits
  const insEr = db.prepare(`INSERT INTO er_visits(patient_id,name_ar,name_en,gender,age,arrival_at,triage,complaint_ar,complaint_en,status,doctor_id,room,closed_at,notes,admission_id)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const erDocs = docsOf('ER');
  const erPlan = [
    ['waiting', 5], ['in_treatment', 4], ['admitted', 3], ['discharged', 6], ['left', 1]
  ];
  for (const [status, count] of erPlan) {
    for (let i = 0; i < count; i++) {
      const p = patients[ri(0, patients.length - 1)];
      const c = pick(ER_COMPLAINTS);
      const triage = pick(c.t);
      const minsAgo = status === 'waiting' ? ri(4, 95) : ri(40, 420);
      const arrival = addMins(now, -minsAgo);
      const closed = status === 'waiting' || status === 'in_treatment' ? null : iso(addMins(arrival, ri(30, 240)));
      const doc = status === 'waiting' ? null : pick(erDocs).id;
      const room = status === 'waiting' ? null : `ER-${ri(1, 6)}`;
      const r = insEr.run(p.id, p.ar, p.en, p.female ? 'female' : 'male', p.age, iso(arrival), triage, c.ar, c.en, status, doc, room, closed, null, null);
      if (status === 'admitted') {
        // link to an existing active admission of this patient if any
        const adm = admissions.find((a) => a.patient.id === p.id && !a.discharged);
        if (adm) db.prepare('UPDATE er_visits SET admission_id=? WHERE id=?').run(adm.id, r.lastInsertRowid);
      }
    }
  }

  // ---- orders + administrations for active admissions
  const insOrder = db.prepare(`INSERT INTO orders(patient_id,admission_id,er_visit_id,doctor_id,kind,title_ar,title_en,priority,status,dose,route,frequency,notes,created_at,completed_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insAdmin = db.prepare('INSERT INTO administrations(order_id,admission_id,given_at,given_by,dose,note) VALUES(?,?,?,?,?,?)');
  const active = admissions.filter((a) => !a.discharged);
  const nurses = ['م. سمر / Nurse Samar', 'م. هدى / Nurse Hoda', 'م. وليد / Nurse Waleed', 'م. رنا / Nurse Rana'];
  for (const a of active) {
    const n = ri(2, 6);
    const used = new Set();
    for (let i = 0; i < n; i++) {
      const t = pick(ORDER_TEMPLATES);
      if (used.has(t.en)) continue;
      used.add(t.en);
      let created = addMins(a.admittedAt, ri(20, 600));
      if (created > addMins(now, -10)) created = addMins(now, -ri(30, 240));
      const st = rnd() < 0.45 ? 'active' : (rnd() < 0.6 ? 'completed' : 'ordered');
      const done = st === 'completed' ? iso(addMins(created, ri(60, 600))) : null;
      const r = insOrder.run(a.patient.id, a.id, null, a.doctor.id, t.kind, t.ar, t.en, t.pr, st, t.dose || null, t.route || null, t.freq || null, null, iso(created), done);
      if (t.kind === 'medication' && st === 'active') {
        const doses = ri(1, 3);
        for (let d = 0; d < doses; d++) {
          insAdmin.run(r.lastInsertRowid, a.id, iso(addMins(created, 240 * (d + 1))), pick(nurses), t.dose || null, null);
        }
      }
    }
  }
  // a few ER orders
  const erOpen = db.prepare("SELECT * FROM er_visits WHERE status IN ('in_treatment','waiting')").all();
  for (const v of erOpen) {
    const t = pick(ORDER_TEMPLATES);
    insOrder.run(v.patient_id, null, v.id, v.doctor_id || erDocs[0].id, t.kind, t.ar, t.en, t.pr, rnd() < 0.5 ? 'ordered' : 'active', t.dose || null, t.route || null, t.freq || null, null, iso(addMins(new Date(v.arrival_at), 15)), null);
  }

  // ---- vitals for active admissions (last 36 hours, every ~4-6h)
  const insVital = db.prepare('INSERT INTO vitals(patient_id,admission_id,er_visit_id,recorded_at,temp,hr,rr,sys,dia,spo2,pain,recorded_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
  for (const a of active) {
    const readings = ri(4, 9);
    for (let i = readings; i >= 1; i--) {
      const at = addMins(now, -i * ri(240, 330));
      const critical = a.dept === 'ICU';
      insVital.run(a.patient.id, a.id, null, iso(at),
        +(critical ? 37 + rnd() * 1.8 : 36.4 + rnd() * 1.2).toFixed(1),
        critical ? ri(88, 128) : ri(62, 96),
        critical ? ri(18, 28) : ri(12, 20),
        critical ? ri(95, 150) : ri(105, 138),
        ri(58, 92),
        critical ? ri(88, 96) : ri(94, 100),
        ri(0, 6), pick(nurses));
    }
  }
  for (const v of erOpen) {
    insVital.run(v.patient_id, null, v.id, iso(addMins(new Date(v.arrival_at), 10)), +(36.5 + rnd() * 1.6).toFixed(1), ri(70, 120), ri(14, 26), ri(100, 155), ri(60, 95), ri(90, 99), ri(0, 8), pick(nurses));
  }

  // ---- invoices + items + payments
  const insInv = db.prepare('INSERT INTO invoices(number,patient_id,admission_id,er_visit_id,issued_at,notes) VALUES(?,?,?,?,?,?)');
  const insItem = db.prepare('INSERT INTO invoice_items(invoice_id,desc_ar,desc_en,category,qty,unit_price) VALUES(?,?,?,?,?,?)');
  const insPay = db.prepare('INSERT INTO payments(invoice_id,amount,method,paid_at,reference,note) VALUES(?,?,?,?,?,?)');
  let invNo = 1;
  const closedAdm = admissions.filter((a) => a.discharged);
  const invoiceList = [];
  const paidIds = new Set();
  for (const a of closedAdm) {
    const issued = a.dischargedAt;
    const days = Math.max(1, Math.round((a.dischargedAt - a.admittedAt) / 86400000));
    const isIcu = a.dept === 'ICU';
    const r = insInv.run(`INV-2026-${String(1000 + invNo++)}`, a.patient.id, a.id, null, iso(issued), null);
    const invId = r.lastInsertRowid;
    insItem.run(invId, isIcu ? 'إقامة عناية مركزة' : 'إقامة غرفة', isIcu ? 'ICU accommodation' : 'Room accommodation', 'room', days, isIcu ? 2400 : 750);
    insItem.run(invId, 'زيارة طبية', 'Physician visit', 'service', days, 300);
    insItem.run(invId, 'تحاليل معملية', 'Laboratory panel', 'lab', ri(1, 3), 420);
    insItem.run(invId, 'أدوية ومستلزمات', 'Medications & supplies', 'medication', 1, ri(300, 1400));
    if (rnd() < 0.35) insItem.run(invId, 'عملية جراحية', 'Surgical procedure', 'procedure', 1, 5200);
    invoiceList.push({ id: invId, patient: a.patient, issued });
  }
  // outpatient / ER invoices, some today
  for (let i = 0; i < 14; i++) {
    const p = patients[ri(0, patients.length - 1)];
    const issued = i < 5 ? setHour(now, ri(8, Math.max(9, now.getHours())), ri(0, 59)) : setHour(addDays(now, -ri(1, 12)), ri(9, 19), ri(0, 59));
    const r = insInv.run(`INV-2026-${String(1000 + invNo++)}`, p.id, null, null, iso(issued), null);
    const invId = r.lastInsertRowid;
    const svc = pick(INVOICE_SERVICES);
    insItem.run(invId, svc.ar, svc.en, svc.cat, 1, svc.price);
    if (rnd() < 0.5) { const s2 = pick(INVOICE_SERVICES); insItem.run(invId, s2.ar, s2.en, s2.cat, 1, s2.price); }
    invoiceList.push({ id: invId, patient: p, issued });
  }
  // payments: pay most older invoices in full, some partially, today's invoices mostly unpaid
  const totalOf = (id) => db.prepare('SELECT COALESCE(SUM(qty*unit_price),0) AS t FROM invoice_items WHERE invoice_id=?').get(id).t;
  for (const inv of invoiceList) {
    const total = totalOf(inv.id);
    const ageDays = Math.round((now - inv.issued) / 86400000);
    const roll = rnd();
    if (ageDays >= 1 && roll < 0.62) {
      insPay.run(inv.id, total, pick(['cash', 'card', 'insurance']), iso(addMins(inv.issued, ri(30, 600))), `RCP-${ri(10000, 99999)}`, null);
      paidIds.add(inv.id);
    } else if (roll < 0.82) {
      insPay.run(inv.id, Math.round(total * (0.3 + rnd() * 0.4)), pick(['cash', 'card']), iso(addMins(inv.issued, ri(30, 900))), `RCP-${ri(10000, 99999)}`, 'دفعة مقدمة / Part payment');
      paidIds.add(inv.id);
    }
  }
  // a couple of payments today so the dashboard shows today's revenue
  const todayInvoices = invoiceList.filter((i) => i.issued.toDateString() === now.toDateString());
  todayInvoices.filter((inv) => !paidIds.has(inv.id)).slice(0, 3).forEach((inv, i) => {
    insPay.run(inv.id, totalOf(inv.id), i === 0 ? 'card' : 'cash', iso(addMins(now, -ri(30, 180))), `RCP-${ri(10000, 99999)}`, null);
    paidIds.add(inv.id);
  });

  // ---- shifts for this week (Sat..Fri) for every doctor
  const insShift = db.prepare('INSERT OR REPLACE INTO shifts(doctor_id,shift_date,code) VALUES(?,?,?)');
  const weekStart = addDays(now, -((now.getDay() + 1) % 7)); // Saturday start
  for (const d of docIds) {
    for (let i = 0; i < 7; i++) {
      const dt = addDays(weekStart, i);
      const r = rnd();
      const code = r < 0.42 ? 'morning' : r < 0.66 ? 'evening' : r < 0.82 ? 'night' : 'off';
      insShift.run(d.id, day(dt), code);
    }
  }

  db.prepare("INSERT INTO meta(key,value) VALUES('seeded_at',?)").run(iso(now));
  db.prepare("INSERT INTO meta(key,value) VALUES('lang','ar')").run();
  db.prepare("INSERT INTO meta(key,value) VALUES('hospital_name','مستشفى عافية التخصصي')").run();
  db.prepare("INSERT INTO meta(key,value) VALUES('hospital_name_en','Afia Specialized Hospital')").run();
}

function openDatabase(file) {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  const seeded = db.prepare("SELECT value FROM meta WHERE key='seeded_at'").get();
  if (!seeded) {
    const tx = db.transaction(() => seed(db));
    tx();
  }
  return db;
}

module.exports = { openDatabase };
