/* ═══════════════════════════════════════
   EduScan — app.js
   All interactive logic, QR generation,
   real camera scanning, attendance system
   ═══════════════════════════════════════ */

'use strict';

/* ─────────────────────────────────────────────────────────────────
   FIREBASE CONFIG — paste your own values from Firebase Console
   (Project Settings → Your Apps → Web App)
   ──────────────────────────────────────────────────────────────── */
const firebaseConfig = {
   apiKey: "AIzaSyDekYYXOAJITwKgghbwf4dAlvjmtHpDAzI",
    authDomain: "eduscan1-175b4.firebaseapp.com",
    projectId: "eduscan1-175b4",
    storageBucket: "eduscan1-175b4.firebasestorage.app",
    messagingSenderId: "433751393380",
    appId: "1:433751393380:web:15cd331408b47926140b71",
    measurementId: "G-EQ5FDV33G6"
};

/* ─── Boot Firebase (using the same CDN already loaded in index.html) ─── */
// We load Firebase via dynamic import so this file stays a classic script.
// Once ready, window.FS is populated — same pattern used in admin.html.
(async () => {
  try {
    const [
      { initializeApp },
      { getFirestore, collection, addDoc, getDocs, query, where, doc, setDoc, serverTimestamp }
    ] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js'),
    ]);
    const app = initializeApp(firebaseConfig, 'eduscan-main'); // named to avoid duplicate-app error
    const db  = getFirestore(app);
    window.FS = { db, collection, addDoc, getDocs, query, where, doc, setDoc, serverTimestamp };
  } catch (e) {
    console.warn('Firebase failed to initialise:', e);
  }
})();

/* ─── STATE ─── */
const state = {
  students: [],       // registered students
  guardLog: [],       // gate scan events
  teacherLog: [],     // classroom scan events
  guardScanner: null,
  teacherScanner: null,
  guardScannerRunning: false,
  teacherScannerRunning: false,
};

/* ─── SAMPLE SEED DATA ─── */
const SEED_STUDENTS = [
  { id: 'EDU-ADM2024001', name: 'Aryan Kapoor', class: 'X', section: 'A', roll: '01', admission: 'ADM2024001', address: '12 Lake View, Kolkata', phone1: '+91 98765 43210', phone2: '+91 98765 11111' },
  { id: 'EDU-ADM2024002', name: 'Priya Sharma', class: 'X', section: 'A', roll: '02', admission: 'ADM2024002', address: '45 Park Street, Kolkata', phone1: '+91 98001 23456', phone2: '+91 98001 34567' },
  { id: 'EDU-ADM2024003', name: 'Rohan Das', class: 'IX', section: 'B', roll: '07', admission: 'ADM2024003', address: '8 Elgin Rd, Kolkata', phone1: '+91 90000 12345', phone2: '' },
  { id: 'EDU-ADM2024004', name: 'Sneha Gupta', class: 'VIII', section: 'C', roll: '15', admission: 'ADM2024004', address: '22 Salt Lake, Kolkata', phone1: '+91 91234 56789', phone2: '+91 91234 11111' },
];

const today = () => new Date().toISOString().slice(0, 10);
const time = () => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

/* ─── INIT ─── */
document.addEventListener('DOMContentLoaded', () => {
  initReveal();
  initNav();
  initTabs();
  initModal();
  initHeroQR();
  loadSeedStudents(); // loads the local demo students
  // After Firebase boots, also pull real students registered via admin.html
  waitFS(() => loadStudentsFromFirebase());
});

/* ─── REVEAL OBSERVER ─── */
function initReveal() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

/* ─── NAV ─── */
function initNav() {
  const hamburger = document.getElementById('hamburger');
  const menu = document.getElementById('mobileMenu');
  if (hamburger && menu) {
    hamburger.addEventListener('click', () => {
      hamburger.classList.toggle('open');
      menu.classList.toggle('open');
    });
  }
  const navBtn  = document.getElementById('navLoginBtn');
  const heroBtn = document.getElementById('heroLoginBtn');
  if (navBtn)  navBtn.addEventListener('click', openLoginModal);
  if (heroBtn) heroBtn.addEventListener('click', openLoginModal);
  window.addEventListener('scroll', () => {
    const navbar = document.getElementById('navbar');
    if (navbar) navbar.style.boxShadow = window.scrollY > 20 ? '0 4px 24px rgba(0,0,0,0.4)' : '';
  });
}

/* ─── STAT COUNTER ─── */
function animateStats() {
  document.querySelectorAll('.stat-num[data-target]').forEach(el => {
    const target = +el.dataset.target;
    const dur = 2000;
    const step = target / (dur / 16);
    let current = 0;
    const tick = () => {
      current = Math.min(current + step, target);
      el.textContent = Math.floor(current).toLocaleString();
      if (current < target) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/* ─── TABS ─── */
function initTabs() {
  document.querySelectorAll('.dash-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.dash-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.dash-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.querySelector(`[data-panel="${tab.dataset.tab}"]`).classList.add('active');
    });
  });
}

/* ─── MODAL ─── */
function initModal() {
  document.querySelectorAll('.role-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.role-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.role-panel').forEach(p => p.classList.add('hidden'));
      tab.classList.add('active');
      const panel = document.getElementById(`role-${tab.dataset.role}`);
      if (panel) panel.classList.remove('hidden');
    });
  });
  const modal = document.getElementById('loginModal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeLoginModal();
    });
  }
}

function openLoginModal() {
  const modal = document.getElementById('loginModal');
  if (modal) modal.classList.add('open');
}
function closeLoginModal() {
  const modal = document.getElementById('loginModal');
  if (modal) modal.classList.remove('open');
}

/* ─── CREDENTIAL STORE ──────────────────────────────────────────────────────────
   All accounts now live in Firebase /staff collection (added via admin.html).
   The local arrays below act as in-memory caches; do NOT add accounts here.
   ──────────────────────────────────────────────────────────────────────────── */
const staffAccounts = {
  teachers: [],   // cache populated from Firestore
  guards:   [],   // cache populated from Firestore
};

/* Helper — wait for Firebase async import to finish */
function waitFS(cb, tries = 0) {
  if (window.FS) { cb(); }
  else if (tries < 40) { setTimeout(() => waitFS(cb, tries + 1), 150); }
  else { showToast('Firebase not available — check config in app.js', 'error'); }
}

/* ─── AUTH HANDLERS ─────────────────────────────────────────────────────────
   Admin login → redirects to admin.html (Firebase Auth protected).
   Teacher & Guard login → queries Firestore /staff collection.
   ─────────────────────────────────────────────────────────────────────────── */

function handleAdminLogin() {
  // Admin uses a dedicated page with Firebase Auth
  showToast('Redirecting to Admin Portal…', 'info');
  setTimeout(() => { window.location.href = 'admin.html'; }, 800);
}

function handleTeacherLogin() {
  const email = document.getElementById('teacher-email').value.trim().toLowerCase();
  const pass  = document.getElementById('teacher-pass').value;
  if (!email || !pass) { showToast('Please enter email and password', 'error'); return; }

  // Disable button and show loading state
  const btn = document.querySelector('#role-teacher .btn-submit');
  const origText = btn ? btn.textContent : '';
  if (btn) { btn.textContent = 'Signing in…'; btn.disabled = true; }

  waitFS(async () => {
    try {
      const { db, collection, query, where, getDocs } = window.FS;
      const q = query(
        collection(db, 'staff'),
        where('role',     '==', 'teacher'),
        where('email',    '==', email),
        where('password', '==', pass)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const account = snap.docs[0].data();
        window._currentUser = { role: 'teacher', ...account }; // store session
        closeLoginModal();
        showDashboard('teacher-reg');
        showToast(`Signed in as Teacher — ${account.name}`, 'success');
        renderClassSummary();
        await loadStudentsFromFirebase(); // pull latest student list
      } else {
        showToast('Invalid teacher credentials. Contact your admin.', 'error');
      }
    } catch (e) {
      showToast('Login error: ' + e.message, 'error');
    } finally {
      if (btn) { btn.textContent = origText; btn.disabled = false; }
    }
  });
}

function handleGuardLogin() {
  const id  = document.getElementById('guard-id').value.trim().toUpperCase();
  const pin = document.getElementById('guard-pin').value;
  if (!id || !pin) { showToast('Please enter Guard ID and PIN', 'error'); return; }

  const btn = document.querySelector('#role-guard .btn-submit');
  const origText = btn ? btn.textContent : '';
  if (btn) { btn.textContent = 'Signing in…'; btn.disabled = true; }

  waitFS(async () => {
    try {
      const { db, collection, query, where, getDocs } = window.FS;
      const q = query(
        collection(db, 'staff'),
        where('role',    '==', 'guard'),
        where('guardId', '==', id),
        where('pin',     '==', pin)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const account = snap.docs[0].data();
        window._currentUser = { role: 'guard', ...account };
        closeLoginModal();
        showDashboard('guard-dash');
        showToast(`Gate access granted — ${account.name}`, 'success');
        await loadStudentsFromFirebase();
      } else {
        showToast('Invalid guard credentials. Contact your admin.', 'error');
      }
    } catch (e) {
      showToast('Login error: ' + e.message, 'error');
    } finally {
      if (btn) { btn.textContent = origText; btn.disabled = false; }
    }
  });
}

/* ─── LOAD STUDENTS FROM FIREBASE ─── */
async function loadStudentsFromFirebase() {
  try {
    const { db, collection, getDocs } = window.FS;
    const snap = await getDocs(collection(db, 'students'));
    const fresh = snap.docs.map(d => ({ _id: d.id, ...d.data() }));
    // Merge with state (avoid duplicates by admission number)
    fresh.forEach(s => {
      if (!state.students.find(ex => ex.admission === s.admission)) {
        state.students.push(s);
        addStudentToList(s);
      }
    });
    updateRegCount();
  } catch (e) {
    console.warn('Could not load students from Firebase:', e);
  }
}

function showDashboard(panel) {
  const dashSection = document.getElementById('dashboard');
  dashSection.classList.remove('hidden');
  document.querySelectorAll('.dash-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.dash-panel').forEach(p => p.classList.remove('active'));
  const tab = document.querySelector(`[data-tab="${panel}"]`);
  const panelEl = document.querySelector(`[data-panel="${panel}"]`);
  if (tab) tab.classList.add('active');
  if (panelEl) panelEl.classList.add('active');
  dashSection.scrollIntoView({ behavior: 'smooth' });
}

/* ─── ADMIN: ADD STAFF USERS ─── */
function addUser(role) {
  if (role === 'teacher') {
    const name = document.getElementById('t-name').value.trim();
    const email = document.getElementById('t-email').value.trim();
    const pass = document.getElementById('t-pass').value;
    if (!name || !email || !pass) { showToast('Fill in all fields', 'error'); return; }
    if (staffAccounts.teachers.find(t => t.email.toLowerCase() === email.toLowerCase())) {
      showToast('Email already registered', 'warning'); return;
    }
    staffAccounts.teachers.push({ name, email, password: pass });
    document.getElementById('t-name').value = '';
    document.getElementById('t-email').value = '';
    document.getElementById('t-pass').value = '';
    renderUserList();
    showToast(`Teacher account created for ${name}`, 'success');
  } else {
    const name = document.getElementById('g-name').value.trim();
    const id = document.getElementById('g-id').value.trim().toUpperCase();
    const pin = document.getElementById('g-pin').value;
    if (!name || !id || !pin) { showToast('Fill in all fields', 'error'); return; }
    if (pin.length !== 4 || !/^\d{4}$/.test(pin)) { showToast('PIN must be exactly 4 digits', 'error'); return; }
    if (staffAccounts.guards.find(g => g.id.toUpperCase() === id)) {
      showToast('Guard ID already exists', 'warning'); return;
    }
    staffAccounts.guards.push({ name, id, pin });
    document.getElementById('g-name').value = '';
    document.getElementById('g-id').value = '';
    document.getElementById('g-pin').value = '';
    renderUserList();
    showToast(`Guard account created for ${name}`, 'success');
  }
}

function renderUserList() {
  const el = document.getElementById('user-list');
  if (!el) return;
  const all = [
    ...staffAccounts.teachers.map(t => ({ type: 'Teacher', name: t.name, sub: t.email })),
    ...staffAccounts.guards.map(g => ({ type: 'Guard', name: g.name, sub: g.id })),
  ];
  if (all.length === 0) {
    el.innerHTML = '<p class="empty-msg">No staff accounts yet</p>'; return;
  }
  el.innerHTML = all.map(u => `
    <div class="student-list-item">
      <div class="sli-info">
        <div class="sli-name">${u.name}</div>
        <div class="sli-meta">${u.sub}</div>
      </div>
      <span class="sli-class">${u.type}</span>
    </div>
  `).join('');
}

/* ─── HERO QR ─── */
function initHeroQR() {
  const el = document.getElementById('heroQR');
  if (!el || typeof QRCode === 'undefined') return;
  const wrap = el.closest('.qr-display-wrap');
  const size = wrap ? Math.floor(wrap.getBoundingClientRect().width || 220) : 220;
  const qrSize = Math.max(180, Math.min(size - 8, 260));
  new QRCode(el, {
    text: 'EDU-ADM2024042-ARYANKAPOOR-XA',
    width: qrSize, height: qrSize,
    colorDark: '#000', colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.H
  });
  // Ensure canvas/img fills container
  const child = el.firstChild;
  if (child) {
    child.style.width = '100%';
    child.style.height = '100%';
    child.style.display = 'block';
  }
}

/* ─── LOAD SEED STUDENTS ─── */
function loadSeedStudents() {
  SEED_STUDENTS.forEach(s => {
    state.students.push(s);
    addStudentToList(s);
  });
  updateRegCount();
  seedGuardLog();
  seedTeacherLog();
}

function seedGuardLog() {
  const times = ['07:58 AM', '08:04 AM', '08:11 AM', '08:17 AM'];
  SEED_STUDENTS.forEach((s, i) => {
    if (i < 3) {
      state.guardLog.push({ studentId: s.id, name: s.name, time: times[i], date: today(), status: 'ok' });
    }
  });
  renderGuardLog();
  updateGuardStats();
}

function seedTeacherLog() {
  const times = ['09:01 AM', '09:03 AM'];
  [SEED_STUDENTS[0], SEED_STUDENTS[1]].forEach((s, i) => {
    state.teacherLog.push({ studentId: s.id, name: s.name, time: times[i], date: today(), status: 'ok' });
  });
  renderTeacherLog();
  updateTeacherStats();
}

/* ─── STUDENT REGISTRATION ─── */
function registerStudent() {
  const name = v('sf-name').trim();
  const admission = v('sf-admission').trim();
  const cls = v('sf-class');
  const section = v('sf-section');
  const roll = v('sf-roll').trim();
  const address = v('sf-address').trim();
  const phone1 = v('sf-phone1').trim();
  const phone2 = v('sf-phone2').trim();

  if (!name || !admission || !cls || !section || !roll) {
    showToast('Please fill in all required fields', 'error'); return;
  }
  if (state.students.find(s => s.admission === admission)) {
    showToast('Admission number already registered!', 'warning'); return;
  }

  const id = `EDU-${admission}`;
  const student = { id, name, class: cls, section, roll, admission, address, phone1, phone2 };
  state.students.push(student);
  addStudentToList(student);
  updateRegCount();
  renderQRPreview(student);
  clearForm();
  showToast(`QR Identity generated for ${name}`, 'success');
}

function v(id) { const el = document.getElementById(id); return el ? el.value : ''; }

function clearForm() {
  ['sf-name','sf-admission','sf-roll','sf-address','sf-phone1','sf-phone2'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('sf-class').value = '';
  document.getElementById('sf-section').value = '';
}

function addStudentToList(s) {
  const list = document.getElementById('registered-list');
  if (!list) return;
  const empty = list.querySelector('.empty-msg');
  if (empty) empty.remove();

  const item = document.createElement('div');
  item.className = 'student-list-item';
  item.innerHTML = `
    <div class="sli-info">
      <div class="sli-name">${s.name}</div>
      <div class="sli-meta">${s.admission}</div>
    </div>
    <span class="sli-class">Class ${s.class}-${s.section}</span>
  `;
  list.prepend(item);
}

function updateRegCount() {
  const el = document.getElementById('regCount');
  if (el) el.textContent = state.students.length;
}

/* ─── QR PREVIEW CARD ─── */
function renderQRPreview(student) {
  const wrap = document.getElementById('qr-preview');
  wrap.innerHTML = '';

  const card = document.createElement('div');
  card.className = 'qr-id-card';
  card.id = 'qr-preview-inner';
  card.innerHTML = `
    <div class="qr-card-header">
      <span class="school-name">EduScan School System</span>
      <span class="id-badge">STUDENT ID</span>
    </div>
    <div class="qr-card-body">
      <div class="qr-card-qr" id="gen-qr-wrap"></div>
      <div class="qr-card-info">
        <div class="qr-card-name">${student.name}</div>
        <div class="qr-card-detail"><strong>Class:</strong> ${student.class} — ${student.section}</div>
        <div class="qr-card-detail"><strong>Roll:</strong> ${student.roll}</div>
        <div class="qr-card-detail"><strong>Adm:</strong> ${student.admission}</div>
        <div class="qr-card-detail" style="margin-top:0.5rem; font-size:0.7rem; color: rgba(240,246,255,0.4);">${student.address || 'Address not provided'}</div>
      </div>
    </div>
    <div class="qr-card-footer">
      <span class="adm-num">${student.id}</span>
      <button class="qr-download-btn" onclick="downloadQRCard()">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        Download
      </button>
    </div>
  `;
  wrap.appendChild(card);

  // Generate real QR
  if (typeof QRCode !== 'undefined') {
    const qrWrap = document.getElementById('gen-qr-wrap');
    new QRCode(qrWrap, {
      text: student.id,
      width: 110, height: 110,
      colorDark: '#000000', colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.H
    });
  }
}

function downloadQRCard() {
  // Use html2canvas-style approach: capture card as data URL
  const card = document.getElementById('qr-preview-inner');
  if (!card) return;

  // For now, provide print functionality (full integration would need html2canvas)
  showToast('Opening print dialog for QR card...', 'info');
  setTimeout(() => {
    const printWindow = window.open('', '_blank');
    const qrCanvas = card.querySelector('canvas');
    const qrSrc = qrCanvas ? qrCanvas.toDataURL() : '';
    const content = card.cloneNode(true);
    // Replace canvas with img
    if (qrSrc) {
      const imgEl = content.querySelector('#gen-qr-wrap');
      if (imgEl) imgEl.innerHTML = `<img src="${qrSrc}" style="width:110px;height:110px;">`;
    }
    printWindow.document.write(`
      <html><head><title>EduScan QR Card</title>
      <style>
        body { margin: 0; background: #0a1224; font-family: 'DM Sans', sans-serif; display:flex;align-items:center;justify-content:center;height:100vh; }
        .qr-id-card { width:380px; border-radius:16px; overflow:hidden; background:linear-gradient(135deg,#0a1632,#0d2045,#0a1632); border:1px solid rgba(59,130,246,0.3); color:#f0f6ff; }
        .qr-card-header { background:linear-gradient(135deg,#1d4ed8,#0e7490); padding:1rem 1.25rem; display:flex; justify-content:space-between; align-items:center; }
        .school-name { font-weight:800; font-size:0.9rem; }
        .id-badge { font-size:0.7rem; opacity:.8; font-weight:600; }
        .qr-card-body { display:flex; gap:1.25rem; padding:1.25rem; }
        .qr-card-qr { width:120px; height:120px; background:#fff; border-radius:8px; overflow:hidden; flex-shrink:0; }
        .qr-card-qr img { width:100%; height:100%; }
        .qr-card-name { font-weight:800; font-size:1.1rem; margin-bottom:.5rem; }
        .qr-card-detail { font-size:.78rem; color:rgba(240,246,255,.7); margin-bottom:.25rem; }
        .qr-card-detail strong { color:#f0f6ff; }
        .qr-card-footer { padding:.75rem 1.25rem; border-top:1px solid rgba(59,130,246,.2); display:flex; justify-content:space-between; align-items:center; }
        .adm-num { font-family:monospace; font-size:.75rem; color:#60a5fa; letter-spacing:.08em; }
        .qr-download-btn { display:none; }
      </style></head><body>${content.outerHTML}</body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); }, 400);
  }, 300);
}

/* ─── GUARD SCANNER ─── */
let guardHtml5Scanner = null;

function startGuardScanner() {
  if (state.guardScannerRunning) return;
  const viewDiv = document.getElementById('guard-scanner-view');
  const scannerDiv = document.getElementById('guard-html5-scanner');

  viewDiv.style.display = 'none';
  scannerDiv.style.display = 'block';
  document.getElementById('guardStartBtn').classList.add('hidden');
  document.getElementById('guardStopBtn').classList.remove('hidden');

  setScannerStatus('guard', 'scanning', 'Scanning…');

  guardHtml5Scanner = new Html5Qrcode('guard-html5-scanner');
  guardHtml5Scanner.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 220, height: 220 } },
    (decodedText) => {
      handleGuardScan(decodedText);
    },
    () => {}
  ).then(() => {
    state.guardScannerRunning = true;
  }).catch(err => {
    showToast('Camera access denied or unavailable: ' + err, 'error');
    resetGuardScanner();
  });
}

function stopGuardScanner() {
  if (guardHtml5Scanner && state.guardScannerRunning) {
    guardHtml5Scanner.stop().then(() => {
      resetGuardScanner();
    }).catch(() => resetGuardScanner());
  } else {
    resetGuardScanner();
  }
}

function resetGuardScanner() {
  state.guardScannerRunning = false;
  guardHtml5Scanner = null;
  document.getElementById('guard-scanner-view').style.display = 'flex';
  document.getElementById('guard-html5-scanner').style.display = 'none';
  document.getElementById('guard-html5-scanner').innerHTML = '';
  document.getElementById('guardStartBtn').classList.remove('hidden');
  document.getElementById('guardStopBtn').classList.add('hidden');
  setScannerStatus('guard', 'idle', 'Ready to Scan');
}

function handleGuardScan(code) {
  // Stop scanner after successful scan
  if (guardHtml5Scanner && state.guardScannerRunning) {
    guardHtml5Scanner.stop().then(() => { resetGuardScanner(); }).catch(() => resetGuardScanner());
  }

  const student = state.students.find(s => s.id === code || s.admission === code);
  const resultBanner = document.getElementById('guard-scan-result');
  resultBanner.classList.remove('hidden', 'success', 'warning', 'error', 'dup');

  if (!student) {
    resultBanner.className = 'scan-result-banner error';
    resultBanner.innerHTML = `<strong>❌ Unknown QR Code</strong><br>No student found for: ${code.slice(0,30)}`;
    showToast('Unknown QR code — not in system', 'error');
    setScannerStatus('guard', 'error', 'Unknown QR');
    return;
  }

  // Duplicate check
  const alreadyScanned = state.guardLog.find(l => l.studentId === student.id && l.date === today() && l.status === 'ok');
  if (alreadyScanned) {
    const logEntry = { studentId: student.id, name: student.name, time: time(), date: today(), status: 'dup' };
    state.guardLog.push(logEntry);
    saveGateLog({ ...logEntry, admission: student.admission, class: student.class, section: student.section });
    resultBanner.className = 'scan-result-banner dup';
    resultBanner.innerHTML = `<strong>⚠️ Duplicate Scan — ${student.name}</strong><br>Already verified at gate today (${alreadyScanned.time})`;
    showToast(`Duplicate gate scan: ${student.name}`, 'warning');
    setScannerStatus('guard', 'warning', 'Duplicate Scan');
    renderGuardLog();
    updateGuardStats();
    return;
  }

  // Success
  const logEntry = { studentId: student.id, name: student.name, time: time(), date: today(), status: 'ok' };
  state.guardLog.push(logEntry);
  saveGateLog({ ...logEntry, admission: student.admission, class: student.class, section: student.section });
  resultBanner.className = 'scan-result-banner success';
  resultBanner.innerHTML = `<strong>✅ Gate Verified — ${student.name}</strong><br>Class ${student.class}-${student.section} | Roll: ${student.roll} | ${time()}`;
  showToast(`Gate entry verified: ${student.name}`, 'success');
  setScannerStatus('guard', 'success', 'Verified');
  renderGuardLog();
  updateGuardStats();
}

/* ─── FIREBASE SCAN LOG SAVERS ─── */
function saveGateLog(entry) {
  if (!window.FS) return;
  const { db, collection, addDoc, serverTimestamp } = window.FS;
  addDoc(collection(db, 'gateLogs'), {
    studentId:   entry.studentId,
    studentName: entry.name,
    admission:   entry.admission || '',
    class:       entry.class     || '',
    section:     entry.section   || '',
    time:        entry.time,
    date:        entry.date,
    status:      entry.status,
    scannedAt:   serverTimestamp()
  }).catch(e => console.warn('Failed to save gate log:', e));
}

function saveClassLog(entry) {
  if (!window.FS) return;
  const { db, collection, addDoc, serverTimestamp } = window.FS;
  addDoc(collection(db, 'classLogs'), {
    studentId:   entry.studentId,
    studentName: entry.name,
    admission:   entry.admission || '',
    class:       entry.class     || '',
    section:     entry.section   || '',
    time:        entry.time,
    gateTime:    entry.gateTime  || null,
    date:        entry.date,
    status:      entry.status,
    scannedAt:   serverTimestamp()
  }).catch(e => console.warn('Failed to save class log:', e));
}

/* ─── TEACHER SCANNER ─── */
let teacherHtml5Scanner = null;

function startTeacherScanner() {
  if (state.teacherScannerRunning) return;
  const viewDiv = document.getElementById('teacher-scanner-view');
  const scannerDiv = document.getElementById('teacher-html5-scanner');

  viewDiv.style.display = 'none';
  scannerDiv.style.display = 'block';
  document.getElementById('teacherStartBtn').classList.add('hidden');
  document.getElementById('teacherStopBtn').classList.remove('hidden');
  setScannerStatus('teacher', 'scanning', 'Scanning…');

  teacherHtml5Scanner = new Html5Qrcode('teacher-html5-scanner');
  teacherHtml5Scanner.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 220, height: 220 } },
    (decodedText) => {
      handleTeacherScan(decodedText);
    },
    () => {}
  ).then(() => {
    state.teacherScannerRunning = true;
  }).catch(err => {
    showToast('Camera access denied or unavailable: ' + err, 'error');
    resetTeacherScanner();
  });
}

function stopTeacherScanner() {
  if (teacherHtml5Scanner && state.teacherScannerRunning) {
    teacherHtml5Scanner.stop().then(() => {
      resetTeacherScanner();
    }).catch(() => resetTeacherScanner());
  } else {
    resetTeacherScanner();
  }
}

function resetTeacherScanner() {
  state.teacherScannerRunning = false;
  teacherHtml5Scanner = null;
  document.getElementById('teacher-scanner-view').style.display = 'flex';
  document.getElementById('teacher-html5-scanner').style.display = 'none';
  document.getElementById('teacher-html5-scanner').innerHTML = '';
  document.getElementById('teacherStartBtn').classList.remove('hidden');
  document.getElementById('teacherStopBtn').classList.add('hidden');
  setScannerStatus('teacher', 'idle', 'Ready to Scan');
}

function handleTeacherScan(code) {
  if (teacherHtml5Scanner && state.teacherScannerRunning) {
    teacherHtml5Scanner.stop().then(() => { resetTeacherScanner(); }).catch(() => resetTeacherScanner());
  }

  const student = state.students.find(s => s.id === code || s.admission === code);
  const resultBanner = document.getElementById('teacher-scan-result');
  resultBanner.classList.remove('hidden', 'success', 'warning', 'error', 'dup');

  if (!student) {
    resultBanner.className = 'scan-result-banner error';
    resultBanner.innerHTML = `<strong>❌ Unknown QR Code</strong><br>Not found: ${code.slice(0,30)}`;
    showToast('Unknown QR code', 'error');
    setScannerStatus('teacher', 'error', 'Unknown');
    return;
  }

  // Gate scan check
  const gateScan = state.guardLog.find(l => l.studentId === student.id && l.date === today() && l.status === 'ok');
  if (!gateScan) {
    const logEntry = { studentId: student.id, name: student.name, time: time(), date: today(), status: 'block' };
    state.teacherLog.push(logEntry);
    saveClassLog({ ...logEntry, admission: student.admission, class: student.class, section: student.section });
    resultBanner.className = 'scan-result-banner warning';
    resultBanner.innerHTML = `<strong>⚠️ Gate Verification Missing — ${student.name}</strong><br>Stage 1 (gate scan) not completed today. Cannot mark attendance.`;
    showToast(`Gate scan required for ${student.name}`, 'warning');
    setScannerStatus('teacher', 'warning', 'Gate Missing');
    renderTeacherLog();
    updateTeacherStats();
    return;
  }

  // Duplicate classroom check
  const alreadyMarked = state.teacherLog.find(l => l.studentId === student.id && l.date === today() && l.status === 'ok');
  if (alreadyMarked) {
    const logEntry = { studentId: student.id, name: student.name, time: time(), date: today(), status: 'dup' };
    state.teacherLog.push(logEntry);
    saveClassLog({ ...logEntry, admission: student.admission, class: student.class, section: student.section });
    resultBanner.className = 'scan-result-banner dup';
    resultBanner.innerHTML = `<strong>⚠️ Duplicate — ${student.name}</strong><br>Attendance already confirmed at ${alreadyMarked.time}`;
    showToast(`Already marked: ${student.name}`, 'warning');
    setScannerStatus('teacher', 'warning', 'Duplicate');
    renderTeacherLog();
    updateTeacherStats();
    return;
  }

  // Success
  const logEntry = { studentId: student.id, name: student.name, time: time(), date: today(), status: 'ok', gateTime: gateScan.time };
  state.teacherLog.push(logEntry);
  saveClassLog({ ...logEntry, admission: student.admission, class: student.class, section: student.section });
  resultBanner.className = 'scan-result-banner success';
  resultBanner.innerHTML = `<strong>✅ Attendance Confirmed — ${student.name}</strong><br>Gate: ${gateScan.time} → Class: ${time()} | Both stages complete`;
  showToast(`Attendance finalized: ${student.name}`, 'success');
  setScannerStatus('teacher', 'success', 'Confirmed');
  renderTeacherLog();
  updateTeacherStats();
  renderClassSummary();
}

/* ─── RENDER GUARD LOG ─── */
function renderGuardLog() {
  const el = document.getElementById('attendance-log');
  if (!el) return;
  el.innerHTML = '';
  if (state.guardLog.length === 0) {
    el.innerHTML = '<p class="empty-msg">No scans yet today</p>'; return;
  }
  [...state.guardLog].reverse().forEach(log => {
    el.appendChild(createLogItem(log, 'guard'));
  });
}

/* ─── RENDER TEACHER LOG ─── */
function renderTeacherLog() {
  const el = document.getElementById('teacher-attendance-log');
  if (!el) return;
  el.innerHTML = '';
  if (state.teacherLog.length === 0) {
    el.innerHTML = '<p class="empty-msg">No classroom scans yet today</p>'; return;
  }
  [...state.teacherLog].reverse().forEach(log => {
    el.appendChild(createLogItem(log, 'teacher'));
  });
}

function createLogItem(log, type) {
  const item = document.createElement('div');
  item.className = 'log-item';
  const dotClass = { ok: 'ok', dup: 'dup', block: 'block' }[log.status] || 'ok';
  const badgeClass = dotClass;
  const badgeText = { ok: type === 'guard' ? 'Verified' : 'Confirmed', dup: 'Duplicate', block: 'Blocked' }[log.status] || 'OK';
  const detail = log.status === 'ok' && type === 'teacher' && log.gateTime
    ? `Gate: ${log.gateTime}` : log.status === 'block' ? 'Gate scan missing' : log.status === 'dup' ? 'Already scanned today' : '';
  item.innerHTML = `
    <div class="log-dot ${dotClass}"></div>
    <div class="log-info">
      <div class="log-name">${log.name}</div>
      ${detail ? `<div class="log-detail">${detail}</div>` : ''}
    </div>
    <span class="log-time">${log.time}</span>
    <span class="log-badge ${badgeClass}">${badgeText}</span>
  `;
  return item;
}

/* ─── UPDATE STATS ─── */
function updateGuardStats() {
  const todayLogs = state.guardLog.filter(l => l.date === today());
  const verified = todayLogs.filter(l => l.status === 'ok').length;
  const dups = todayLogs.filter(l => l.status === 'dup').length;
  const gTotal = document.getElementById('guardTodayTotal'); if (gTotal) gTotal.textContent = todayLogs.length;
  const gVerif = document.getElementById('guardTodayVerified'); if (gVerif) gVerif.textContent = verified;
  const gDup = document.getElementById('guardTodayDup'); if (gDup) gDup.textContent = dups;
}

function updateTeacherStats() {
  const todayLogs = state.teacherLog.filter(l => l.date === today());
  const confirmed = todayLogs.filter(l => l.status === 'ok').length;
  const blocked = todayLogs.filter(l => l.status === 'block').length;
  const tTotal = document.getElementById('teacherTodayTotal'); if (tTotal) tTotal.textContent = todayLogs.length;
  const tConf = document.getElementById('teacherConfirmed'); if (tConf) tConf.textContent = confirmed;
  const tBlk = document.getElementById('teacherBlocked'); if (tBlk) tBlk.textContent = blocked;
}

/* ─── CLASS SUMMARY ─── */
function renderClassSummary() {
  const el = document.getElementById('class-summary');
  if (!el) return;
  const classes = [...new Set(state.students.map(s => `${s.class}-${s.section}`))];
  el.innerHTML = '';
  classes.forEach(cls => {
    const studentsInClass = state.students.filter(s => `${s.class}-${s.section}` === cls);
    const confirmed = studentsInClass.filter(s => state.teacherLog.some(l => l.studentId === s.id && l.status === 'ok' && l.date === today())).length;
    const pct = Math.round((confirmed / studentsInClass.length) * 100) || 0;
    const item = document.createElement('div');
    item.className = 'cs-item';
    item.innerHTML = `
      <span class="cs-name">Class ${cls}</span>
      <div class="cs-bar-wrap"><div class="cs-bar" style="width:${pct}%"></div></div>
      <span class="cs-pct">${pct}%</span>
    `;
    el.appendChild(item);
  });
}

/* ─── SCANNER STATUS ─── */
function setScannerStatus(role, status, text) {
  const el = document.getElementById(role === 'guard' ? 'guardScanStatus' : 'teacherScanStatus');
  if (!el) return;
  const dot = el.querySelector('.status-dot');
  if (dot) dot.className = `status-dot ${status}`;
  const label = el.querySelector('span:last-child');
  if (label) label.textContent = text;
}

/* ─── ADMIN ANALYTICS ─── */
function initAdminAnalytics() {
  renderClassBars();
  renderTrendChart();
  renderActivityList();
  renderAlertList();
  animateDonut(87);
}

function renderClassBars() {
  const data = [
    { label: 'Class X-A', pct: 92, color: 'var(--blue)' },
    { label: 'Class IX-B', pct: 87, color: 'var(--cyan)' },
    { label: 'Class VIII-C', pct: 94, color: 'var(--violet)' },
    { label: 'Class VII-A', pct: 78, color: 'var(--green)' },
  ];
  const el = document.getElementById('classBarList');
  el.innerHTML = data.map(d => `
    <div class="cb-item">
      <div class="cb-label"><span>${d.label}</span><span>${d.pct}%</span></div>
      <div class="cb-bar-wrap"><div class="cb-bar" style="width:0%;background:${d.color}" data-target="${d.pct}"></div></div>
    </div>
  `).join('');
  setTimeout(() => {
    el.querySelectorAll('.cb-bar').forEach(bar => { bar.style.width = bar.dataset.target + '%'; });
  }, 300);
}

function renderTrendChart() {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'];
  const vals = [82, 88, 79, 91, 85, 75, 87];
  const max = Math.max(...vals);
  const colors = ['var(--blue)', 'var(--blue)', 'var(--blue)', 'var(--blue)', 'var(--blue)', 'var(--blue)', 'var(--cyan)'];
  const el = document.getElementById('trendChart');
  el.innerHTML = days.map((d, i) => `
    <div class="trend-wrap">
      <div class="trend-bar" style="height:0;background:${colors[i]};opacity:${i===6?1:0.6}" data-h="${Math.round((vals[i]/max)*100)}"></div>
      <span class="trend-label">${d}</span>
    </div>
  `).join('');
  setTimeout(() => {
    el.querySelectorAll('.trend-bar').forEach(bar => { bar.style.height = bar.dataset.h + '%'; });
  }, 300);
}

function renderActivityList() {
  const items = [
    { dot: 'g', text: 'Aryan Kapoor — Gate Verified', time: '08:17 AM' },
    { dot: 'b', text: 'Priya Sharma — Attendance Confirmed', time: '09:03 AM' },
    { dot: 'g', text: 'Rohan Das — Gate Verified', time: '08:11 AM' },
    { dot: 'o', text: 'Sneha Gupta — Duplicate Gate Scan', time: '08:30 AM' },
  ];
  document.getElementById('activityList').innerHTML = items.map(i => `
    <div class="act-item">
      <div class="act-dot ${i.dot}"></div>
      <div class="act-info"><div>${i.text}</div><div class="act-time">${i.time}</div></div>
    </div>
  `).join('');
}

function renderAlertList() {
  const alerts = [
    { icon: 'warn', label: 'ABSENT', name: 'Sneha Gupta', detail: 'Class VIII-C — 3 days streak' },
    { icon: 'ok', label: 'OK', name: 'Aryan Kapoor', detail: 'Class X-A — Full attendance' },
    { icon: 'warn', label: 'ABSENT', name: 'Dev Mehta', detail: 'Class IX-B — Not scanned' },
  ];
  document.getElementById('alertList').innerHTML = alerts.map(a => `
    <div class="alert-item">
      <div class="alert-icon ${a.icon}">${a.label}</div>
      <div class="act-info"><div style="font-weight:600">${a.name}</div><div class="act-time">${a.detail}</div></div>
    </div>
  `).join('');
}

function animateDonut(pct) {
  const circumference = 2 * Math.PI * 50;
  const el = document.getElementById('donutFill');
  const label = document.getElementById('donutPct');
  setTimeout(() => {
    el.style.strokeDasharray = `${(pct / 100) * circumference} ${circumference}`;
    label.textContent = pct + '%';
  }, 300);
}

/* ─── CONTACT FORM ─── */
function submitContactForm() {
  showToast('Demo request submitted! We\'ll contact you within 24 hours.', 'success');
}

/* ─── TOAST SYSTEM ─── */
const toastIcons = {
  success: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>`,
  warning: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  error: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  info: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
};

function showToast(msg, type = 'info', duration = 3500) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<div class="toast-icon">${toastIcons[type]}</div><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('out');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}