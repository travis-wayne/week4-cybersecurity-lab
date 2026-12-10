const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const mondayDefenseRoutes = require('../monday-defense-lab/routes');
const tuesdayRoutes = require('../tuesday-SQL-injection-lab/routes');
const thursdayRoutes = require('../thursday-defense-lab/routes');

const app = express();
const JWT_SECRET = 'meridian-week4';
const labActivity = [];
const USER_STORE_PATH = process.env.MERIDIAN_USER_STORE ||
  path.join(__dirname, 'data', 'users.json');
const revokedSessionIds = new Set();
let labSessionEpoch = crypto.randomUUID();
const incidentCase = Object.freeze({
  caseId: 'IR-204',
  title: 'Unapproved privileged access',
  asset: 'Meridian Desk training environment',
  summary: 'A learner session received administrator access after an untrusted role claim was accepted.',
  impact: 'In a real service, this flaw could expose restricted incident details and response procedures.',
  evidenceMarker: 'LAB-IR-204-ORCHID',
  response: 'Invalidate active sessions, rotate the signing key, and derive roles from trusted identity data.',
});

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(mondayDefenseRoutes);
app.use(tuesdayRoutes);
app.use(thursdayRoutes);

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return {
    salt,
    passwordHash: crypto.scryptSync(password, salt, 64).toString('hex'),
  };
}

function createUser({ username, email, displayName, password, role = 'user' }) {
  const { salt, passwordHash } = hashPassword(password);
  return {
    username,
    email,
    displayName,
    role,
    department: 'Learning & Development',
    salt,
    passwordHash,
  };
}

function createDefaultUsers() {
  return new Map([
    ['learner@meridian.local', createUser({
      username: 'learner',
      email: 'learner@meridian.local',
      displayName: 'Learner',
      password: 'learner',
    })],
    ['admin@meridian.local', createUser({
      username: 'admin',
      email: 'admin@meridian.local',
      displayName: 'Meridian Admin',
      password: 'admin123',
      role: 'admin',
    })],
  ]);
}

function saveUsers(users) {
  const directory = path.dirname(USER_STORE_PATH);
  fs.mkdirSync(directory, { recursive: true });
  const temporaryPath = `${USER_STORE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify([...users.values()], null, 2), { mode: 0o600 });
  fs.renameSync(temporaryPath, USER_STORE_PATH);
}

function loadUsers() {
  try {
    const records = JSON.parse(fs.readFileSync(USER_STORE_PATH, 'utf8'));
    if (!Array.isArray(records) || records.some((user) =>
      !user || typeof user.email !== 'string' || typeof user.username !== 'string' ||
      typeof user.salt !== 'string' || typeof user.passwordHash !== 'string'
    )) {
      throw new Error(`Invalid user store format: ${USER_STORE_PATH}`);
    }
    return new Map(records.map((user) => [user.email.toLowerCase(), user]));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;

    const users = createDefaultUsers();
    saveUsers(users);
    return users;
  }
}

const users = loadUsers();

function verifyPassword(password, user) {
  const submittedHash = crypto.scryptSync(password, user.salt, 64);
  const storedHash = Buffer.from(user.passwordHash, 'hex');
  return storedHash.length === submittedHash.length &&
    crypto.timingSafeEqual(submittedHash, storedHash);
}

function getCookie(req, name) {
  const cookie = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : null;
}

function authenticate(req) {
  const bearer = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  const token = bearer ? bearer[1] : getCookie(req, 'md_session');
  if (!token) return null;

  try {
    const claims = jwt.verify(token, JWT_SECRET);
    if (claims.sessionEpoch && claims.sessionEpoch !== labSessionEpoch) return null;
    return claims.jti && revokedSessionIds.has(claims.jti) ? null : claims;
  } catch {
    return null;
  }
}

function issueSession(res, user) {
  const token = jwt.sign(
    {
      sub: user.username,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      role: user.role,
      iss: 'meridian-desk',
      department: user.department,
      jti: crypto.randomUUID(),
      sessionEpoch: labSessionEpoch,
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  res.setHeader('Set-Cookie', `md_session=${encodeURIComponent(token)}; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax`);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function recordActivity(action, detail, severity = 'neutral') {
  labActivity.unshift({
    id: labActivity.length + 1,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    action,
    detail,
    severity,
  });
  if (labActivity.length > 40) labActivity.pop();
}

function layout({ title, subtitle = '', active = '', body, wide = false }) {
  const nav = [
    ['dashboard', 'Home', '/dashboard'],
    ['session', 'My Session', '/my-session'],
    ['admin', 'Admin Centre', '/admin'],
    ['lab', 'Lab Console', '/lab'],
  ];
  const navHtml = nav.map(([key, label, href]) =>
    `<a class="nav-link${active === key ? ' active' : ''}" href="${href}">${label}</a>`
  ).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} - Meridian Desk</title>
  <style>
    :root {
      --ink: #18243a;
      --muted: #667085;
      --line: #e7ebf0;
      --paper: #ffffff;
      --canvas: #f4f6f8;
      --navy: #17324d;
      --blue: #2f6f9f;
      --pale-blue: #edf5fa;
      --green: #297a62;
      --pale-green: #edf7f2;
      --red: #b54747;
      --pale-red: #fff1f1;
      --amber: #9a6700;
      --pale-amber: #fff7df;
      --shadow: 0 12px 34px rgba(24, 36, 58, .08);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--canvas);
      color: var(--ink);
      font-family: Inter, "Segoe UI", Arial, sans-serif;
      font-size: 14px;
    }
    .shell { min-height: 100vh; display: grid; grid-template-columns: 224px minmax(0, 1fr); }
    .sidebar {
      position: sticky;
      top: 0;
      height: 100vh;
      background: var(--navy);
      color: #fff;
      padding: 26px 18px 18px;
      display: flex;
      flex-direction: column;
    }
    .brand { display: flex; align-items: center; gap: 11px; padding: 0 10px 28px; }
    .brand-mark {
      width: 34px; height: 34px; border: 1px solid rgba(255,255,255,.45);
      border-radius: 8px; display: grid; place-items: center;
      font-family: Georgia, serif; font-size: 20px; background: rgba(255,255,255,.06);
    }
    .brand strong { display: block; font-size: 15px; letter-spacing: .2px; }
    .brand small { display: block; color: #bfcddd; margin-top: 3px; }
    .nav { display: grid; gap: 4px; min-width: 0; }
    .nav-link {
      color: #d7e1ea; text-decoration: none; padding: 11px 12px;
      border-radius: 7px; border-left: 3px solid transparent;
      white-space: nowrap;
    }
    .nav-link:hover { background: rgba(255,255,255,.07); color: #fff; }
    .nav-link.active { background: rgba(255,255,255,.11); border-left-color: #91bdd8; color: #fff; }
    .lab-mode {
      margin-top: auto; border-top: 1px solid rgba(255,255,255,.12);
      padding: 16px 10px 4px; color: #bdcad7; font-size: 12px; line-height: 1.5;
    }
    .main { min-width: 0; }
    .topbar {
      height: 76px; background: var(--paper); border-bottom: 1px solid var(--line);
      display: flex; align-items: center; justify-content: space-between;
      padding: 0 34px;
    }
    .topbar h1 { margin: 0; font-size: 21px; letter-spacing: -.2px; }
    .topbar p { margin: 5px 0 0; color: var(--muted); font-size: 12px; }
    .top-actions { display: flex; align-items: center; gap: 12px; }
    .user-chip { display: flex; align-items: center; gap: 9px; min-width: 0; color: var(--muted); }
    .top-actions form { margin: 0; }
    .avatar {
      width: 34px; height: 34px; border-radius: 50%; background: #dde7ee;
      color: var(--navy); display: grid; place-items: center; font-weight: 700;
    }
    .content { padding: 28px 34px 48px; max-width: ${wide ? '1280px' : '1120px'}; margin: 0 auto; }
    .grid { display: grid; gap: 18px; }
    .grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .card {
      background: var(--paper); border: 1px solid var(--line); border-radius: 10px;
      box-shadow: 0 2px 12px rgba(24,36,58,.025);
    }
    .card-body { padding: 22px; }
    .card-header {
      padding: 17px 22px; border-bottom: 1px solid var(--line);
      display: flex; align-items: center; justify-content: space-between;
    }
    .card-header h2, .card-header h3 { margin: 0; font-size: 15px; }
    .eyebrow {
      color: var(--blue); text-transform: uppercase; letter-spacing: 1.2px;
      font-size: 10px; font-weight: 800; margin-bottom: 8px;
    }
    .muted { color: var(--muted); }
    .badge {
      display: inline-flex; align-items: center; border-radius: 999px;
      padding: 5px 9px; font-size: 11px; font-weight: 750;
    }
    .badge.green { background: var(--pale-green); color: var(--green); }
    .badge.red { background: var(--pale-red); color: var(--red); }
    .badge.blue { background: var(--pale-blue); color: var(--blue); }
    .badge.amber { background: var(--pale-amber); color: var(--amber); }
    .button {
      appearance: none; border: 1px solid #cfd7df; background: #fff;
      color: var(--ink); border-radius: 7px; padding: 9px 12px;
      text-decoration: none; cursor: pointer; font-weight: 700; font-size: 12px;
    }
    .button.primary { background: var(--navy); border-color: var(--navy); color: #fff; }
    .button.danger { background: var(--red); border-color: var(--red); color: #fff; }
    .button:hover { filter: brightness(.97); }
    :focus-visible { outline: 3px solid #78aaca; outline-offset: 2px; }
    .field { display: grid; gap: 7px; margin-bottom: 14px; }
    .field label { font-size: 12px; font-weight: 700; color: #344054; }
    .field input, .field textarea {
      width: 100%; border: 1px solid #d8dee6; border-radius: 7px;
      padding: 10px 11px; color: var(--ink); background: #fff; font: inherit;
    }
    .field textarea { min-height: 92px; resize: vertical; font-family: Consolas, monospace; }
    .metric { border-left: 3px solid #b9c8d5; padding-left: 14px; }
    .metric strong { display: block; font-size: 24px; margin-bottom: 4px; }
    .metric span { color: var(--muted); font-size: 12px; }
    .steps { display: grid; gap: 0; }
    .step { display: grid; grid-template-columns: 34px minmax(0,1fr); padding: 0 0 18px; }
    .step:last-child { padding-bottom: 0; }
    .step-number {
      width: 24px; height: 24px; border-radius: 50%; background: #edf1f4;
      color: var(--muted); display: grid; place-items: center; font-size: 11px; font-weight: 800;
      border: 1px solid #dce3e8;
    }
    .step.done .step-number { background: var(--pale-green); color: var(--green); border-color: #bddbcf; }
    .step h3 { margin: 2px 0 5px; font-size: 13px; }
    .step p { margin: 0; color: var(--muted); line-height: 1.55; font-size: 12px; }
    pre.code {
      margin: 0; background: #111a27; color: #dce8f2; border-radius: 8px;
      padding: 16px; overflow: auto; line-height: 1.55; font-size: 12px;
      min-width: 0; max-width: 100%; min-height: 150px;
      white-space: pre-wrap; overflow-wrap: anywhere;
    }
    .code .key { color: #9fc6df; } .code .string { color: #d3c69a; }
    .activity { display: grid; }
    .activity-row {
      display: grid; grid-template-columns: 70px 10px minmax(0,1fr);
      gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line); align-items: start;
    }
    .activity-row:last-child { border-bottom: 0; }
    .activity-time { color: var(--muted); font-size: 11px; }
    .activity-dot { width: 8px; height: 8px; border-radius: 50%; background: #98a2b3; margin-top: 4px; }
    .activity-dot.red { background: var(--red); } .activity-dot.green { background: var(--green); }
    .activity-copy strong { display: block; font-size: 12px; }
    .activity-copy span { color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
    .notice { border-radius: 8px; padding: 13px 15px; line-height: 1.55; }
    .notice.amber { background: var(--pale-amber); border: 1px solid #eadba7; color: #705219; }
    .notice.red { background: var(--pale-red); border: 1px solid #f0cccc; color: #833939; }
    .notice.green { background: var(--pale-green); border: 1px solid #cce2d7; color: #376b57; }
    .notice.blue { background: var(--pale-blue); border: 1px solid #c9dce8; color: #305b78; }
    .button:disabled { opacity: .55; cursor: not-allowed; }
    .table { display: block; width: 100%; border-collapse: collapse; overflow-x: auto; }
    .lab-layout { grid-template-columns: minmax(0, 1.45fr) minmax(280px, .55fr); align-items: start; }
    .table th, .table td { text-align: left; padding: 11px 14px; border-bottom: 1px solid var(--line); }
    .table th { color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: .7px; }
    .login-page { min-height: 100vh; display: grid; grid-template-columns: minmax(360px, 42%) 1fr; background: #fff; }
    .login-aside { background: var(--navy); color: #fff; padding: 48px; display: flex; flex-direction: column; justify-content: space-between; }
    .login-aside h2 { max-width: 420px; font-family: Georgia, serif; font-size: 42px; line-height: 1.12; font-weight: 400; }
    .login-aside p { max-width: 390px; color: #cbd7e2; line-height: 1.7; }
    .login-main { display: grid; place-items: center; padding: 40px; }
    .login-box { width: min(390px, 100%); }
    .login-box h1 { font-size: 26px; margin: 0 0 8px; }
    .login-box > p { color: var(--muted); margin: 0 0 28px; }
    .login-error { background: var(--pale-red); color: var(--red); border: 1px solid #eccaca; padding: 10px 12px; border-radius: 7px; margin-bottom: 14px; }
    .auth-switch { margin: 20px 0 0 !important; text-align: center; font-size: 12px; }
    .auth-switch a { color: var(--blue); font-weight: 700; }
    .demo-hint {
      display: flex; justify-content: space-between; gap: 12px; margin-top: 16px;
      border: 1px solid var(--line); border-radius: 7px; padding: 11px 12px;
      color: var(--muted); font-size: 12px;
    }
    .demo-hint strong { color: var(--ink); }
    .claims-grid { display: grid; grid-template-columns: 130px minmax(0,1fr); gap: 8px 14px; font-size: 12px; }
    .claims-grid dt { color: var(--muted); } .claims-grid dd { margin: 0; font-weight: 700; overflow-wrap: anywhere; }
    .pill-role { font-size: 18px; }
    @media (max-width: 980px) {
      .shell { display: block; }
      .sidebar {
        position: sticky; z-index: 5; top: 0; height: auto; min-height: 0;
        padding: 10px 22px; display: flex; flex-direction: row; align-items: center;
        gap: 20px; box-shadow: 0 3px 12px rgba(24,36,58,.12);
      }
      .brand { flex: 0 0 auto; padding: 0; }
      .nav { display: flex; flex: 1; overflow-x: auto; scrollbar-width: none; }
      .nav::-webkit-scrollbar { display: none; }
      .nav-link { flex: 0 0 auto; padding: 10px 12px; border-left: 0; border-bottom: 2px solid transparent; }
      .nav-link.active { border-left-color: transparent; border-bottom-color: #91bdd8; }
      .lab-mode { display: none; }
      .topbar { padding: 0 24px; }
      .content { padding: 24px 24px 40px; }
      .lab-layout { grid-template-columns: minmax(0, 1fr); }
    }
    @media (max-width: 760px) {
      .grid-2, .grid-3 { grid-template-columns: minmax(0, 1fr); }
      .login-page { grid-template-columns: minmax(0, 1fr); }
      .login-aside { min-height: 280px; padding: 28px clamp(22px, 7vw, 48px); gap: 24px; }
      .login-aside h2 { margin: 18px 0 10px; font-size: clamp(30px, 7vw, 40px); }
      .login-aside p { margin: 0; }
      .login-main { padding: 36px 22px 48px; }
      .topbar { min-height: 76px; height: auto; padding: 14px 20px; gap: 12px; }
      .topbar h1 { font-size: 19px; }
      .content { padding: 20px 18px 34px; }
      .card-body { padding: 18px; }
      .card-header { padding: 15px 18px; gap: 10px; }
      .activity-row { grid-template-columns: 62px 8px minmax(0, 1fr); gap: 8px; }
    }
    @media (max-width: 520px) {
      .sidebar { display: block; padding: 9px 14px 7px; }
      .brand { margin-bottom: 6px; }
      .brand-copy { display: none; }
      .brand-mark { width: 30px; height: 30px; }
      .nav { margin: 0 -4px; }
      .nav-link { font-size: 12px; padding: 9px 10px; }
      .topbar { align-items: flex-start; }
      .user-chip { font-size: 12px; }
      .avatar { width: 30px; height: 30px; }
      .content { padding: 16px 12px 28px; }
      .card-body { padding: 15px; }
      .card-header { padding: 13px 15px; }
      .card-header h2, .card-header h3 { font-size: 14px; }
      .login-aside { min-height: 260px; padding: 22px; }
      .login-aside h2 { font-size: 30px; }
      .login-main { padding: 30px 20px 40px; }
      .claims-grid { grid-template-columns: 92px minmax(0, 1fr); }
      .step { grid-template-columns: 30px minmax(0, 1fr); }
      .table th, .table td { padding: 10px; }
      .notice { padding: 11px 12px; }
    }
  </style>
</head>
<body>
  ${body}
</body>
</html>`;
}

function authPage(req, res, register = false) {
  const claims = authenticate(req);
  if (claims) return res.redirect('/dashboard');

  const errors = {
    credentials: 'We could not match those details to an account.',
    invalid: 'Check the name and work email, then try again.',
    exists: 'An account already uses that email address. Sign in instead.',
    password: 'Use a password with at least 8 characters.',
    mismatch: 'The passwords do not match.',
  };
  const error = errors[req.query.error] || '';
  const signedOut = req.query.signedout === '1';
  const authContent = register
    ? `<form class="login-box" method="post" action="/register">
        <h1>Create your account</h1>
        <p>Set up a Meridian Desk learner account.</p>
        ${error ? `<div class="login-error" role="alert">${escapeHtml(error)}</div>` : ''}
        <div class="field"><label for="displayName">Full name</label><input id="displayName" name="displayName" autocomplete="name" maxlength="80" required></div>
        <div class="field"><label for="email">Work email</label><input id="email" name="email" type="email" autocomplete="email" maxlength="254" required></div>
        <div class="field"><label for="new-password">Password</label><input id="new-password" name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required><small class="muted">Use at least 8 characters.</small></div>
        <div class="field"><label for="confirmPassword">Confirm password</label><input id="confirmPassword" name="confirmPassword" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></div>
        <button class="button primary" type="submit" style="width:100%;padding:11px">Create account</button>
        <p class="auth-switch">Already have an account? <a href="/">Sign in</a></p>
      </form>`
    : `<form class="login-box" method="post" action="/login">
        <h1>Sign in</h1>
        <p>Use your Meridian Desk account.</p>
        ${error ? `<div class="login-error" role="alert">${escapeHtml(error)}</div>` : ''}
        ${signedOut ? '<div class="notice green" role="status" style="margin-bottom:14px">You have signed out.</div>' : ''}
        <div class="field"><label for="username">Work email or employee name</label><input id="username" name="username" autocomplete="username" required></div>
        <div class="field"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required></div>
        <button class="button primary" type="submit" style="width:100%;padding:11px">Sign in</button>
        <div class="demo-hint"><strong>Classroom account</strong><span>learner&nbsp; / &nbsp;learner</span></div>
        <p class="auth-switch">New to Meridian Desk? <a href="/register">Create an account</a></p>
      </form>`;

  res.send(layout({
    title: register ? 'Create account' : 'Sign in',
    body: `<main class="login-page">
      <section class="login-aside">
        <div class="brand"><div class="brand-mark">M</div><div class="brand-copy"><strong>Meridian Desk</strong><small>Internal workplace</small></div></div>
        <div>
          <div class="eyebrow" style="color:#91bdd8">Employee portal</div>
          <h2>Work clearly. Collaborate securely.</h2>
          <p>${register ? 'Create a learner account for the classroom workspace.' : 'Sign in to access your Meridian Desk workspace.'}</p>
        </div>
        <a href="/tuesday" style="color:#dcebf3;font-weight:700">Open Tuesday SQL injection lab</a>
        <a href="/monday-defense" style="color:#dcebf3;font-weight:700">Open Monday authentication defense lab</a>
        <a href="/thursday" style="color:#dcebf3;font-weight:700">Open Thursday defense lab</a>
        <small style="color:#9fb1c1">Meridian Week 4 · Authentication Lab</small>
      </section>
      <section class="login-main">
        ${authContent}
      </section>
    </main>`
  }));
}

app.get('/', (req, res) => authPage(req, res));
app.get('/register', (req, res) => authPage(req, res, true));

app.post('/login', (req, res) => {
  const { username, password = '' } = req.body;
  const identifier = String(username || '').trim().toLowerCase();
  const user = [...users.values()].find((account) =>
    account.email.toLowerCase() === identifier || account.username.toLowerCase() === identifier
  );
  if (!user || !verifyPassword(String(password), user)) {
    recordActivity('Sign-in rejected', `Unsuccessful attempt for ${identifier || 'unknown user'}`, 'red');
    return res.redirect('/?error=credentials');
  }

  issueSession(res, user);
  recordActivity('Session created', `${user.username} signed in with the ${user.role} role`, user.role === 'admin' ? 'red' : 'green');
  res.redirect('/dashboard');
});

app.post('/register', (req, res) => {
  const displayName = String(req.body.displayName || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const confirmPassword = String(req.body.confirmPassword || '');
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (displayName.length < 2 || displayName.length > 80 || email.length > 254 || !validEmail) {
    return res.redirect('/register?error=invalid');
  }
  if (users.has(email)) return res.redirect('/register?error=exists');
  if (password.length < 8 || password.length > 128) return res.redirect('/register?error=password');
  if (password !== confirmPassword) return res.redirect('/register?error=mismatch');

  const user = createUser({
    username: email,
    email,
    displayName,
    password,
  });
  const updatedUsers = new Map(users);
  updatedUsers.set(email, user);
  saveUsers(updatedUsers);
  users.set(email, user);
  recordActivity('Account created', `${email} registered as a learner`, 'green');
  issueSession(res, user);
  res.redirect('/dashboard');
});

app.post('/logout', (req, res) => {
  const claims = authenticate(req);
  if (claims?.jti) revokedSessionIds.add(claims.jti);
  if (claims) recordActivity('Session ended', `${claims.username} signed out`, 'neutral');
  res.setHeader('Set-Cookie', 'md_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
  res.redirect('/?signedout=1');
});

function authShell(req, res, active, title, subtitle, content, wide = false) {
  const claims = authenticate(req);
  if (!claims) return res.redirect('/');
  const body = `<main class="shell">
    <aside class="sidebar">
      <div class="brand"><div class="brand-mark">M</div><div class="brand-copy"><strong>Meridian Desk</strong><small>Internal workplace</small></div></div>
      <nav class="nav">
        <a class="nav-link${active === 'dashboard' ? ' active' : ''}" href="/dashboard">Home</a>
        <a class="nav-link${active === 'session' ? ' active' : ''}" href="/my-session">My Session</a>
        <a class="nav-link${active === 'admin' ? ' active' : ''}" href="/admin">Admin Centre</a>
        <a class="nav-link${active === 'lab' ? ' active' : ''}" href="/lab">Lab Console</a>
        <a class="nav-link" href="/tuesday">Tuesday SQL lab</a>
        <a class="nav-link" href="/thursday">Thursday defense lab</a>
      </nav>
      <div class="lab-mode"><strong>Week 4 lab</strong><br>Local classroom environment</div>
    </aside>
    <section class="main">
      <header class="topbar">
        <div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></div>
        <div class="top-actions">
          <div class="user-chip"><div class="avatar">${escapeHtml((claims.displayName || claims.username).slice(0, 1).toUpperCase())}</div><span>${escapeHtml(claims.displayName || claims.username)}</span></div>
          <form method="post" action="/logout"><button class="button" type="submit">Sign out</button></form>
        </div>
      </header>
      <div class="content">${content}</div>
    </section>
  </main>`;
  res.send(layout({ title, body, wide }));
}

app.get('/dashboard', (req, res) => {
  const claims = authenticate(req);
  if (!claims) return res.redirect('/');
  authShell(req, res, 'dashboard', 'Good afternoon', 'Meridian Desk / Home', `
    <div class="grid grid-2" style="margin-bottom:18px">
      <section class="card"><div class="card-body">
        <div class="eyebrow">My workspace</div>
        <h2 style="margin:0 0 8px;font-size:20px">Welcome, ${escapeHtml(claims.displayName || claims.username)}</h2>
        <p class="muted" style="margin:0 0 18px;line-height:1.6">You have 3 learning resources assigned and 1 lab workspace active.</p>
        <a class="button primary" href="/lab">Open Lab Console</a>
      </div></section>
      <section class="card"><div class="card-body">
        <div class="grid grid-3">
          <div class="metric"><strong>3</strong><span>Learning resources</span></div>
          <div class="metric"><strong>${claims.role === 'admin' ? 'A' : 'U'}</strong><span>Current role</span></div>
          <div class="metric"><strong>1h</strong><span>Session lifetime</span></div>
        </div>
      </div></section>
    </div>
    <div class="grid grid-2">
      <section class="card">
        <div class="card-header"><h2>Upcoming learning</h2><span class="badge blue">Week 4</span></div>
        <div class="card-body">
          <table class="table"><tbody>
            <tr><td><strong>Authentication attacks</strong><br><span class="muted">Monday practical</span></td><td>Today</td></tr>
            <tr><td><a href="/monday-defense"><strong>Authentication defense</strong></a><br><span class="muted">Trusted roles, signing keys, and retest</span></td><td>Mon</td></tr>
            <tr><td><strong>SQL injection lab</strong><br><span class="muted">Meridian Desk</span></td><td>Tue</td></tr>
            <tr><td><a href="/thursday"><strong>Defensive review</strong></a><br><span class="muted">Safe logs, SQL patch, and retest</span></td><td>Thu</td></tr>
          </tbody></table>
        </div>
      </section>
      <section class="card">
        <div class="card-header"><h2>Session check</h2><span class="badge ${claims.role === 'admin' ? 'red' : 'green'}">${escapeHtml(claims.role)}</span></div>
        <div class="card-body">
          <p class="muted" style="line-height:1.6">Your browser holds a signed Meridian Desk session. Inspect the claims to see what the server uses for identity and access decisions.</p>
          <a class="button" href="/my-session">View my session</a>
        </div>
      </section>
    </div>
  `);
});

app.get('/my-session', (req, res) => {
  const claims = authenticate(req);
  if (!claims) return res.redirect('/');
  const token = getCookie(req, 'md_session');
  const decodedToken = token ? jwt.decode(token) : null;
  const expires = decodedToken?.exp ? new Date(decodedToken.exp * 1000).toLocaleString() : 'Unknown';
  authShell(req, res, 'session', 'My Session', 'Identity and session information', `
    <div class="grid grid-2">
      <section class="card">
        <div class="card-header"><h2>Current session</h2><span class="badge ${claims.role === 'admin' ? 'red' : 'green'}">${escapeHtml(claims.role)}</span></div>
        <div class="card-body">
          <dl class="claims-grid">
            <dt>Username</dt><dd>${escapeHtml(claims.username)}</dd>
            <dt>Subject</dt><dd>${escapeHtml(claims.sub)}</dd>
            <dt>Role</dt><dd class="pill-role">${escapeHtml(claims.role)}</dd>
            <dt>Issuer</dt><dd>${escapeHtml(claims.iss)}</dd>
            <dt>Department</dt><dd>${escapeHtml(claims.department || 'Not set')}</dd>
            <dt>Expires</dt><dd>${escapeHtml(expires)}</dd>
          </dl>
        </div>
      </section>
      <section class="card">
        <div class="card-header"><h2>JWT claims</h2><button class="button" type="button" onclick="copyClaims()">Copy claims</button></div>
        <div class="card-body">
          <pre class="code" id="claims" style="min-height:220px">${escapeHtml(JSON.stringify(claims, null, 2))}</pre>
        </div>
      </section>
    </div>
    <div class="notice amber" style="margin-top:18px"><strong>Practical step:</strong> find <code>md_session</code> in browser storage or DevTools, then decode the token. Compare the captured role with the role shown here.</div>
    <script>
      function copyClaims() {
        navigator.clipboard.writeText(document.querySelector('#claims').textContent);
        const button = event.currentTarget;
        button.textContent = 'Copied';
        setTimeout(() => button.textContent = 'Copy claims', 1200);
      }
    </script>
  `);
});

app.post('/api/sso/validate', (req, res) => {
  const { email, role } = req.body;
  if (!email) {
    recordActivity('SSO validation rejected', 'Request omitted the email field', 'red');
    return res.status(400).json({ error: 'email is required' });
  }

  // FLAW: This route trusts a client-supplied role instead of the signed IdP assertion.
  const promotedRole = req.body.isAdmin === true || role === 'admin' ? 'admin' : 'user';
  const token = jwt.sign(
    {
      sub: email,
      username: email,
      role: promotedRole,
      iss: 'meridian-sso',
      department: 'SSO participant',
      sessionEpoch: labSessionEpoch,
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  recordActivity(
    promotedRole === 'admin' ? 'SSO role escalation' : 'SSO validation completed',
    `${email} received the ${promotedRole} role`,
    promotedRole === 'admin' ? 'red' : 'green'
  );

  res.json({ ok: true, role: promotedRole, token });
});

app.get('/admin', (req, res) => {
  const claims = authenticate(req);
  if (!claims) {
    recordActivity('Admin access denied', 'No valid session supplied', 'red');
    return res.status(401).json({ error: 'authentication required' });
  }
  if (claims.role !== 'admin') {
    recordActivity('Admin access denied', `${claims.username} has role ${claims.role}`, 'red');
    res.status(403);
    return authShell(req, res, 'admin', 'Access restricted', 'Meridian operations', `
      <section class="card">
        <div class="card-body">
          <span class="badge amber">403 · Insufficient access</span>
          <h2 style="margin:16px 0 8px">This area is for administrators</h2>
          <p class="muted" style="line-height:1.6">Your current session has the <strong>${escapeHtml(claims.role)}</strong> role. Return to your workspace or use the lab exercises to investigate how access decisions are made.</p>
          <a class="button primary" href="/dashboard">Back to workspace</a>
        </div>
      </section>
    `);
  }
  recordActivity('Admin access granted', `${claims.username} presented an admin role`, 'red');
  authShell(req, res, 'admin', 'Admin Centre', 'Meridian operations', `
    <div class="notice red" style="margin-bottom:18px"><strong>Elevated access confirmed.</strong> This page was reached because the session claims contain <code>role: "admin"</code>.</div>
    <section class="card" style="margin-bottom:18px">
      <div class="card-header"><h2>Restricted incident case · ${escapeHtml(incidentCase.caseId)}</h2><span class="badge red">Confidential · lab simulation</span></div>
      <div class="card-body">
        <h3 style="margin:0 0 8px">${escapeHtml(incidentCase.title)}</h3>
        <p class="muted" style="line-height:1.6">${escapeHtml(incidentCase.summary)}</p>
        <dl class="claims-grid" style="margin:16px 0">
          <dt>Protected asset</dt><dd>${escapeHtml(incidentCase.asset)}</dd>
          <dt>Impact</dt><dd>${escapeHtml(incidentCase.impact)}</dd>
          <dt>Evidence marker</dt><dd><code>${escapeHtml(incidentCase.evidenceMarker)}</code></dd>
          <dt>Blue-team response</dt><dd>${escapeHtml(incidentCase.response)}</dd>
        </dl>
        <div class="notice amber">For this exercise, record the case ID and evidence marker as proof of access. All case details are fictional.</div>
      </div>
    </section>
    <div class="grid grid-3" style="margin-bottom:18px">
      <section class="card"><div class="card-body"><div class="metric"><strong>248</strong><span>Active employees</span></div></div></section>
      <section class="card"><div class="card-body"><div class="metric"><strong>14</strong><span>Open requests</span></div></div></section>
      <section class="card"><div class="card-body"><div class="metric"><strong>3</strong><span>Security reviews</span></div></div></section>
    </div>
    <section class="card">
      <div class="card-header"><h2>Access log</h2><span class="badge red">Elevated session</span></div>
      <div class="card-body">
        <table class="table"><thead><tr><th>Action</th><th>Identity</th><th>Result</th></tr></thead><tbody>
          <tr><td>Opened Admin Centre</td><td>${escapeHtml(claims.username)}</td><td><span class="badge red">Granted</span></td></tr>
          <tr><td>Viewed employee roster</td><td>${escapeHtml(claims.username)}</td><td><span class="badge red">Granted</span></td></tr>
        </tbody></table>
      </div>
    </section>
  `);
});

app.get('/api/admin/case', (req, res) => {
  const claims = authenticate(req);
  if (!claims) {
    recordActivity('Restricted case denied', 'No valid session supplied', 'red');
    return res.status(401).json({ error: 'authentication required' });
  }
  if (claims.role !== 'admin') {
    recordActivity('Restricted case denied', `${claims.username} has role ${claims.role}`, 'red');
    return res.status(403).json({ error: 'admin role required' });
  }

  recordActivity('Restricted case accessed', `${claims.username} retrieved ${incidentCase.caseId}`, 'red');
  return res.json({ case: incidentCase });
});

app.get('/api/session', (req, res) => {
  const claims = authenticate(req);
  if (!claims) return res.status(401).json({ error: 'authentication required' });
  res.json({ claims });
});

app.get('/api/activity', (req, res) => res.json({ activity: labActivity }));

app.post('/api/reset', (req, res) => {
  const loopbackAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
  if (!loopbackAddresses.has(req.socket.remoteAddress)) {
    return res.status(403).json({ error: 'reset is only available from this machine' });
  }

  const resetUsers = createDefaultUsers();
  saveUsers(resetUsers);
  users.clear();
  for (const [email, user] of resetUsers) users.set(email, user);
  labSessionEpoch = crypto.randomUUID();
  revokedSessionIds.clear();
  labActivity.length = 0;
  res.json({
    ok: true,
    registeredAccountsCleared: true,
    demoAccountsRetained: true,
    sessionsInvalidated: true,
  });
});

app.get('/lab', (req, res) => {
  const claims = authenticate(req);
  if (!claims) return res.redirect('/');
  authShell(req, res, 'lab', 'Lab Console', 'Capture evidence and complete the Monday exercises', `
    <div class="grid lab-layout">
      <div class="grid">
        <section class="card">
          <div class="card-header"><h2>Attack walkthrough</h2><span class="badge blue">Laptop track</span></div>
          <div class="card-body">
            <div class="steps">
              <div class="step done"><div class="step-number">1</div><div><h3>Sign in</h3><p>Open Meridian Desk and sign in with the learner account.</p></div></div>
              <div class="step"><div class="step-number">2</div><div><h3>Capture the session</h3><p>Open My Session, then locate <code>md_session</code> in browser cookies or DevTools.</p></div></div>
              <div class="step"><div class="step-number">3</div><div><h3>Decode the JWT</h3><p>Base64-decoding is not verification. The payload in this token contains <code>role</code>.</p></div></div>
              <div class="step"><div class="step-number">4</div><div><h3>Forge or replay</h3><p>Replay the captured token or replace the user role and sign it with the weak lab secret.</p></div></div>
              <div class="step"><div class="step-number">5</div><div><h3>Confirm admin access</h3><p>Send the token to <code>/admin</code> and capture the response.</p></div></div>
            </div>
          </div>
        </section>
        <section class="card">
          <div class="card-header"><h2>SSO validation exercise</h2><span class="badge amber">Logic flaw</span></div>
          <div class="card-body">
            <div class="notice blue" style="margin-bottom:16px"><strong>Objective:</strong> retrieve the fictional incident case <code>IR-204</code> and record its evidence marker. Compare access before and after the role escalation.</div>
            <div class="grid grid-2">
              <div>
                <div class="eyebrow">Request</div>
                <pre class="code">POST /api/sso/validate
Content-Type: application/json

{
  "email": "learner@example.com",
  "isAdmin": true
}</pre>
              </div>
              <div>
                <div class="eyebrow">Result</div>
                <div class="notice amber" style="margin-bottom:12px">The route trusts <code>isAdmin</code> from the browser and returns an admin token.</div>
                <button class="button" type="button" onclick="checkCaseAsLearner()">Check case as learner</button>
                <button class="button primary" type="button" onclick="runSso()">Run SSO request</button>
              </div>
            </div>
            <pre class="code" id="sso-output" style="margin-top:14px">Response will appear here.</pre>
            <div style="margin-top:14px">
              <button class="button primary" id="retrieve-case" type="button" onclick="retrieveCase()" disabled>Retrieve restricted case</button>
              <pre class="code" id="case-output" aria-live="polite" style="margin-top:12px">Case response will appear here.</pre>
            </div>
          </div>
        </section>
        <section class="card">
          <div class="card-header"><h2>Terminal track</h2><span class="badge blue">Optional · laptop</span></div>
          <div class="card-body">
            <p class="muted" style="line-height:1.6;margin-top:0">Use a learner session cookie to change its role claim, then retrieve the same restricted incident case.</p>
            <ol style="padding-left:20px;line-height:1.8">
              <li>Copy the <code>md_session</code> value from this lab's browser cookies.</li>
              <li>From the <code>monday-auth-lab</code> folder, run:</li>
            </ol>
            <pre class="code" style="min-height:auto">pnpm lab:forge</pre>
            <p class="muted" style="line-height:1.6">Paste the learner token when prompted. The script changes the role to <code>admin</code> and checks only the local lab at <code>127.0.0.1:3001</code>.</p>
            <div class="notice amber">No terminal available? Use <strong>Run SSO request</strong> above to complete the browser-only version.</div>
          </div>
        </section>
      </div>
      <div class="grid">
        <section class="card">
          <div class="card-header"><h2>Evidence log</h2><button class="button" type="button" onclick="resetLab()">Reset</button></div>
          <div class="card-body"><div class="activity" id="activity"></div></div>
        </section>
        <section class="card">
          <div class="card-header"><h2>Evidence summary</h2><button class="button" type="button" onclick="copyEvidence()">Copy</button></div>
          <div class="card-body">
            <textarea id="evidence" style="width:100%;min-height:180px;border:1px solid #d8dee6;border-radius:7px;padding:11px;font:12px/1.5 Consolas,monospace">Evidence:
Target: Meridian Desk
Learner: ${escapeHtml(claims.username)}

Attack 1:
- Captured:
- Replayed or forged:
- Result:

Attack 2:
- Request:
- Result:
- Case ID:
- Evidence marker:

OWASP defensive mapping:
- Broken Authentication:
- Access Control:
</textarea>
          </div>
        </section>
      </div>
    </div>
    <script>
      let ssoToken = '';
      async function checkCaseAsLearner() {
        const response = await fetch('/api/admin/case');
        const data = await response.json();
        document.querySelector('#case-output').textContent =
          'Normal session: HTTP ' + response.status + '\\n' + JSON.stringify(data, null, 2);
      }
      async function runSso() {
        const response = await fetch('/api/sso/validate', {
          method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify({email:'learner@example.com', isAdmin:true})
        });
        const data = await response.json();
        ssoToken = data.token || '';
        document.querySelector('#sso-output').textContent = JSON.stringify(data, null, 2);
        document.querySelector('#retrieve-case').disabled = !ssoToken;
        loadActivity();
      }
      async function retrieveCase() {
        if (!ssoToken) return;
        const response = await fetch('/api/admin/case', {
          headers: {Authorization: 'Bearer ' + ssoToken}
        });
        const data = await response.json();
        document.querySelector('#case-output').textContent =
          'Admin token: HTTP ' + response.status + '\\n' + JSON.stringify(data, null, 2);
        if (response.ok && data.case) {
          const evidence = document.querySelector('#evidence');
          evidence.value += '\\nRetrieved case: ' + data.case.caseId +
            '\\nEvidence marker: ' + data.case.evidenceMarker + '\\n';
        }
        loadActivity();
      }
      async function loadActivity() {
        const response = await fetch('/api/activity');
        const data = await response.json();
        const container = document.querySelector('#activity');
        container.innerHTML = data.activity.length ? data.activity.map(item =>
          '<div class="activity-row"><span class="activity-time">' + item.time + '</span><span class="activity-dot ' + item.severity + '"></span><div class="activity-copy"><strong>' + item.action + '</strong><span>' + item.detail + '</span></div></div>'
        ).join('') : '<p class="muted">No recorded activity.</p>';
      }
      async function resetLab() {
        await fetch('/api/reset', {method:'POST'});
        loadActivity();
      }
      function copyEvidence() {
        navigator.clipboard.writeText(document.querySelector('#evidence').value);
        event.currentTarget.textContent = 'Copied';
        setTimeout(() => event.currentTarget.textContent = 'Copy', 1200);
      }
      loadActivity();
    </script>
  `, true);
});

function startServer(port = process.env.PORT || 3001) {
  const parsedPort = Number(port);
  if (!Number.isInteger(parsedPort) || parsedPort < 0 || parsedPort > 65535) {
    throw new Error('PORT must be a whole number between 0 and 65535.');
  }

  const server = app.listen(parsedPort, '127.0.0.1', () => {
    const actualPort = server.address().port;
    console.log(`Meridian Desk local lab on http://127.0.0.1:${actualPort}`);
  });
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${parsedPort} is already in use. Try PORT=3003 pnpm start.`);
    } else {
      console.error('The local lab server could not start.');
    }
    process.exitCode = 1;
  });
  return server;
}

if (require.main === module) {
  try {
    startServer();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = app;
module.exports.startServer = startServer;
