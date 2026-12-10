const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const path = require('node:path');
const {
  IDP_AUDIENCE,
  IDP_ISSUER,
  PATCH_STATUS,
  issueSession,
  verifySession,
} = require('./patch-target/auth-handler');

const router = express.Router();
const signingKey = crypto.randomBytes(32);
const idpKey = crypto.randomBytes(32);
const trustedRoles = new Map([['learner@meridian.local', 'user']]);
const publicDirectory = path.join(__dirname, 'public');

function createLearnerAssertion() {
  return jwt.sign(
    { sub: 'learner@meridian.local', email: 'learner@meridian.local' },
    idpKey,
    {
      algorithm: 'HS256',
      audience: IDP_AUDIENCE,
      expiresIn: '5m',
      issuer: IDP_ISSUER,
    }
  );
}

router.get('/monday-defense', (req, res) => {
  res.sendFile(path.join(publicDirectory, 'monday-defense.html'));
});
router.use('/monday-defense', express.static(publicDirectory));

router.get('/api/monday-defense/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ patchStatus: PATCH_STATUS });
});

router.get('/api/monday-defense/demo/learner-assertion', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ email: 'learner@meridian.local', assertion: createLearnerAssertion() });
});

router.post('/api/monday-defense/sso/validate', (req, res) => {
  try {
    const result = issueSession(req.body || {}, {
      signingKey,
      idpKey,
      roleForSubject: (subject) => trustedRoles.get(subject),
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ...result, patchStatus: PATCH_STATUS });
  } catch (error) {
    const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 400;
    res.status(statusCode).json({ error: error.message });
  }
});

router.get('/api/monday-defense/admin/case', (req, res) => {
  const bearer = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  const claims = bearer ? verifySession(bearer[1], signingKey) : null;
  if (!claims) return res.status(401).json({ error: 'valid signed session required' });
  if (claims.role !== 'admin') return res.status(403).json({ error: 'admin role required' });

  return res.json({
    case: {
      caseId: 'IR-204',
      title: 'Unapproved privileged access',
      evidenceMarker: 'LAB-IR-204-ORCHID',
    },
  });
});

module.exports = router;
