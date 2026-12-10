const jwt = require('jsonwebtoken');

const TRAINING_WEAK_SECRET = 'meridian-week4';
const PATCH_STATUS = 'vulnerable';
const IDP_ISSUER = 'meridian-training-idp';
const IDP_AUDIENCE = 'monday-defense-lab';
const APP_ISSUER = 'meridian-defense';
const APP_AUDIENCE = 'meridian-defense-api';

function createLabError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function issueSession(request, { signingKey, idpKey, roleForSubject }) {
  const email = typeof request.email === 'string' ? request.email.trim().toLowerCase() : '';
  if (!email) throw createLabError('email is required', 400);

  const role = request.isAdmin === true || request.role === 'admin' ? 'admin' : 'user';
  const token = jwt.sign(
    { sub: email, email, role, iss: APP_ISSUER, aud: APP_AUDIENCE },
    TRAINING_WEAK_SECRET,
    { expiresIn: '15m', algorithm: 'HS256' }
  );
  return { email, role, token };
}

function verifySession(token, signingKey) {
  try {
    return jwt.verify(token, TRAINING_WEAK_SECRET, {
      algorithms: ['HS256'],
      issuer: APP_ISSUER,
      audience: APP_AUDIENCE,
    });
  } catch {
    return null;
  }
}

module.exports = {
  APP_AUDIENCE,
  APP_ISSUER,
  IDP_AUDIENCE,
  IDP_ISSUER,
  PATCH_STATUS,
  issueSession,
  verifySession,
};
