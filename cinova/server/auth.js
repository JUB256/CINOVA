import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { db } from './db.js';

export const SESSION_COOKIE = 'cinova_session';
export const CSRF_COOKIE = 'cinova_csrf';
const SESSION_DAYS = 30;

export function publicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    avatarColor: row.avatar_color,
    createdAt: row.created_at,
  };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function isSecureRequest(req) {
  return req.secure || req.get('x-forwarded-proto') === 'https';
}

function baseCookie(req) {
  return {
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
  };
}

export function createSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    hashToken(token), userId, expiresAt,
  );
  res.cookie(SESSION_COOKIE, token, { ...baseCookie(req), httpOnly: true, maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
}

function clearSession(req, res) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  res.clearCookie(SESSION_COOKIE, baseCookie(req));
}

export function attachUser(req, res, next) {
  // A readable CSRF cookie is paired with the X-CSRF-Token header on state-changing requests.
  let csrf = req.cookies?.[CSRF_COOKIE];
  if (!csrf || !/^[a-f0-9]{32,64}$/.test(csrf)) {
    csrf = crypto.randomBytes(24).toString('hex');
    res.cookie(CSRF_COOKIE, csrf, { ...baseCookie(req), httpOnly: false, maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
  }
  req.csrfToken = csrf;
  req.user = null;
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    const session = db.prepare(`
      SELECT s.expires_at, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?
    `).get(hashToken(token));
    if (session && session.expires_at > Date.now()) {
      req.user = publicUser(session);
      req.sessionTokenHash = hashToken(token);
    } else if (session) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    }
  }
  next();
}

export function csrfProtection(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.get('x-csrf-token');
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return res.status(403).json({ error: 'Security check failed. Refresh the page and try again.', code: 'CSRF_FAILED' });
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.', code: 'UNAUTHENTICATED' });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.', code: 'UNAUTHENTICATED' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access is required.', code: 'FORBIDDEN' });
  next();
}

export function handleValidation(error, res) {
  if (error instanceof z.ZodError) {
    const fields = {};
    for (const issue of error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fields[key]) fields[key] = issue.message;
    }
    return res.status(400).json({ error: Object.values(fields)[0] || 'Please check the form.', fields, code: 'VALIDATION' });
  }
  throw error;
}

const limiterHandler = (message) => (req, res) => res.status(429).json({ error: message, code: 'RATE_LIMITED' });

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: limiterHandler('Too many sign-in attempts. Wait a few minutes and try again.'),
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: limiterHandler('Too many accounts created from this connection. Try again later.'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(60, 'Name is too long.'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(72, 'Password must be 72 characters or fewer.')
    .regex(/[A-Za-z]/, 'Password must include a letter.')
    .regex(/[0-9]/, 'Password must include a number.'),
});

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(60, 'Name is too long.'),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Choose a valid accent colour.'),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(72, 'New password must be 72 characters or fewer.')
    .regex(/[A-Za-z]/, 'New password must include a letter.')
    .regex(/[0-9]/, 'New password must include a number.'),
});

export const authRouter = express.Router();

authRouter.get('/me', (req, res) => {
  res.json({ user: req.user, csrfToken: req.csrfToken });
});

authRouter.post('/register', registerLimiter, async (req, res) => {
  try {
    const data = registerSchema.parse(req.body || {});
    const existing = db.prepare('SELECT 1 FROM users WHERE email = ?').get(data.email);
    if (existing) return res.status(409).json({ error: 'An account with this email already exists.', code: 'EMAIL_TAKEN' });
    const count = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
    const role = count === 0 ? 'admin' : 'user';
    const hash = await bcrypt.hash(data.password, 12);
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, role, avatar_color) VALUES (?, ?, ?, ?, ?)')
      .run(data.name, data.email, hash, role, '#E50924');
    createSession(req, res, Number(info.lastInsertRowid));
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ user: publicUser(row) });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    console.error('[auth/register]', error);
    res.status(500).json({ error: 'Could not create your account. Try again.' });
  }
});

authRouter.post('/login', loginLimiter, async (req, res) => {
  try {
    const schema = z.object({
      email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
      password: z.string().min(1, 'Enter your password.'),
    });
    const data = schema.parse(req.body || {});
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(data.email);
    const ok = row ? await bcrypt.compare(data.password, row.password_hash) : false;
    if (!ok) return res.status(401).json({ error: 'Incorrect email or password.', code: 'INVALID_CREDENTIALS' });
    createSession(req, res, row.id);
    res.json({ user: publicUser(row) });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    console.error('[auth/login]', error);
    res.status(500).json({ error: 'Could not sign you in. Try again.' });
  }
});

authRouter.post('/logout', (req, res) => {
  clearSession(req, res);
  res.json({ ok: true });
});

export const accountRouter = express.Router();
accountRouter.use(requireAuth);

accountRouter.patch('/', (req, res) => {
  try {
    const data = profileSchema.parse(req.body || {});
    db.prepare('UPDATE users SET name = ?, avatar_color = ? WHERE id = ?').run(data.name, data.avatarColor, req.user.id);
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: publicUser(row) });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    throw error;
  }
});

accountRouter.patch('/password', async (req, res) => {
  try {
    const data = passwordSchema.parse(req.body || {});
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const ok = await bcrypt.compare(data.currentPassword, row.password_hash);
    if (!ok) {
      return res.status(400).json({ error: 'Your current password is incorrect.', fields: { currentPassword: 'Incorrect password.' } });
    }
    const hash = await bcrypt.hash(data.newPassword, 12);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user.id);
    createSession(req, res, req.user.id);
    res.json({ ok: true, message: 'Password updated. Other devices have been signed out.' });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    console.error('[account/password]', error);
    res.status(500).json({ error: 'Could not update your password. Try again.' });
  }
});
