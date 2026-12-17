import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import {
  attachUser,
  csrfProtection,
  authRouter,
  accountRouter,
} from './auth.js';
import { moviesRouter, meRouter } from './movies.js';
import { adminRouter } from './admin.js';
import { feedsRouter, startFeedScheduler } from './feeds.js';
import { seedDatabase } from './seed.js';
import { ROOT, UPLOAD_DIR } from './db.js';
import { tmdbStatus } from './tmdb.js';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const distDir = path.join(ROOT, 'dist');
const isProduction = process.env.NODE_ENV === 'production';

if (process.env.TRUST_PROXY === '1' || isProduction) app.set('trust proxy', 1);
app.disable('x-powered-by');

seedDatabase();

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        fontSrc: ["'self'", 'data:'],
        mediaSrc: ["'self'", 'https:', 'http:', 'blob:'],
        connectSrc: ["'self'", 'https:'],
        frameSrc: ["'self'", 'https://www.youtube-nocookie.com', 'https://www.youtube.com'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        upgradeInsecureRequests: process.env.CSP_UPGRADE_INSECURE === '1' ? [] : null,
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }),
);
app.use(express.json({ limit: '300kb' }));
app.use(express.urlencoded({ extended: false, limit: '300kb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.json({ ok: true, name: 'CINOVA', time: new Date().toISOString() });
});

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', index: false, fallthrough: false }));

app.use('/api', attachUser, csrfProtection);

app.use('/api/auth', authRouter);
app.use('/api/account', accountRouter);
app.use('/api/me', meRouter);
app.use('/api/admin/feeds', feedsRouter);
app.use('/api/admin', adminRouter);
app.use('/api', moviesRouter);

app.get('/api/config', (req, res) => {
  const demoAccounts = process.env.SEED_DEMO_USERS !== 'false';
  res.json({
    name: 'CINOVA',
    tagline: 'Your World of Cinema.',
    tmdb: tmdbStatus(),
    demoAccounts,
    ...(demoAccounts
      ? {
          demo: {
            user: {
              email: (process.env.SEED_USER_EMAIL || 'demo@cinova.example').toLowerCase(),
              password: process.env.SEED_USER_PASSWORD || 'CinovaDemo!2026',
            },
            admin: {
              email: (process.env.SEED_ADMIN_EMAIL || 'admin@cinova.example').toLowerCase(),
              password: process.env.SEED_ADMIN_PASSWORD || 'CinovaAdmin!2026',
            },
          },
        }
      : {}),
  });
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found.', code: 'NOT_FOUND' });
});

// Serve the built single-page app in production.
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: '1h', setHeaders: (res, filePath) => {
    if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
  } }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    if (path.extname(req.path)) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.type('text/plain').send('CINOVA API is running. Run "npm run build" and restart to serve the web app, or use "npm run dev".');
  });
}

// Central error handler. Never leak stack traces or secrets to clients.
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error?.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
  if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request body.' });
  if (error?.status === 404 || error?.statusCode === 404) return res.status(404).json({ error: 'Not found.' });
  console.error('[server]', error);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`CINOVA listening on http://localhost:${PORT}${isProduction ? ' (production)' : ''}`);
  startFeedScheduler();
});
