import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import {
  db,
  UPLOAD_DIR,
  slugify,
  uniqueSlug,
  normalizeCast,
  parseJson,
  syncMovieGenres,
  pruneUnusedGenres,
  getHomepageSettings,
  setSetting,
  serializeMovie,
  DEFAULT_SECTIONS,
} from './db.js';
import { requireAdmin, handleValidation } from './auth.js';
import { queryMovies, hydrate } from './movies.js';
import {
  TmdbError,
  tmdbStatus,
  tmdbSearchMovies,
  tmdbMovieDetails,
  tmdbList,
} from './tmdb.js';

export const adminRouter = express.Router();
adminRouter.use(requireAdmin);

/* ---------------- Uploads ---------------- */

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
      const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' }[file.mimetype] || '.img';
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, PNG, WebP or GIF images are allowed.'));
  },
});

adminRouter.post('/upload', (req, res) => {
  upload.single('image')(req, res, (error) => {
    if (error) return res.status(400).json({ error: error.message || 'Upload failed.' });
    if (!req.file) return res.status(400).json({ error: 'Choose an image file to upload.' });
    res.status(201).json({ url: `/uploads/${req.file.filename}` });
  });
});

/* ---------------- Validation helpers ---------------- */

const emptyToNull = (value) => (value === '' || value === undefined ? null : value);
const nullableInt = (min, max) =>
  z.preprocess((value) => (value === '' || value === null || value === undefined ? null : Number(value)),
    z.number().int().min(min).max(max).nullable());
const nullableNumber = (min, max) =>
  z.preprocess((value) => (value === '' || value === null || value === undefined ? null : Number(value)),
    z.number().min(min).max(max).nullable());

function isSafeUrl(value) {
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

const urlField = (label) =>
  z.string().trim().max(900).refine((value) => isSafeUrl(value), `Enter a valid ${label} URL.`).optional().default('');

export const movieSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(160, 'Title is too long.'),
  slug: z.string().trim().max(90).optional().default(''),
  tmdbId: nullableInt(1, 99999999),
  imdbId: z.string().trim().max(24).optional().default(''),
  overview: z.string().trim().max(6000, 'Synopsis is too long.').optional().default(''),
  releaseDate: z.string().trim().regex(/^(\d{4})(-\d{2}-\d{2})?$/, 'Use YYYY or YYYY-MM-DD.').optional().default(''),
  runtime: nullableInt(0, 2000),
  genres: z.array(z.string().trim().min(1).max(40)).max(12).optional().default([]),
  director: z.string().trim().max(200).optional().default(''),
  cast: z.array(z.any()).optional().default([]),
  rating: nullableNumber(0, 10),
  voteCount: nullableInt(0, 100000000),
  posterUrl: urlField('poster'),
  backdropUrl: urlField('backdrop'),
  trailerUrl: urlField('trailer'),
  videoUrl: urlField('video'),
  videoType: z.enum(['mp4', 'hls']).optional().default('mp4'),
  subtitles: z.array(z.object({
    label: z.string().trim().min(1).max(60),
    lang: z.string().trim().min(2).max(12),
    url: z.string().trim().max(900).refine(isSafeUrl, 'Enter a valid subtitle URL.'),
  })).max(12).optional().default([]),
  language: z.string().trim().max(60).optional().default('English'),
  certification: z.string().trim().max(20).optional().default(''),
  source: z.enum(['manual', 'tmdb', 'seed', 'archive']).optional().default('manual'),
  sourceUrl: urlField('source'),
  license: z.string().trim().max(200).optional().default(''),
  licenseUrl: urlField('licence'),
  featured: z.boolean().optional().default(false),
  featuredOrder: nullableInt(1, 999),
  isTrending: z.boolean().optional().default(false),
  isPopular: z.boolean().optional().default(false),
  isTopRated: z.boolean().optional().default(false),
});

function cleanGenres(genres) {
  return [...new Set((genres || []).map((genre) => String(genre).trim()).filter(Boolean).map((genre) => genre.slice(0, 40)))];
}

function toDbParams(data, existing = null) {
  const genres = cleanGenres(data.genres);
  return {
    slug: data.slug ? uniqueSlug(data.slug, existing?.id ?? null) : uniqueSlug(data.title, existing?.id ?? null),
    tmdbId: data.tmdbId ?? null,
    imdbId: data.imdbId || null,
    title: data.title,
    overview: data.overview || '',
    releaseDate: data.releaseDate || '',
    runtime: data.runtime,
    genres,
    director: data.director || '',
    cast: normalizeCast(data.cast),
    rating: data.rating,
    voteCount: data.voteCount,
    posterUrl: data.posterUrl || '',
    backdropUrl: data.backdropUrl || data.posterUrl || '',
    trailerUrl: data.trailerUrl || null,
    videoUrl: data.videoUrl || '',
    videoType: data.videoType || 'mp4',
    subtitles: data.subtitles || [],
    language: data.language || 'English',
    certification: data.certification || '',
    source: data.source || 'manual',
    sourceUrl: data.sourceUrl || null,
    license: data.license || '',
    licenseUrl: data.licenseUrl || null,
    featured: data.featured ? 1 : 0,
    featuredOrder: data.featured ? (data.featuredOrder ?? 50) : 99,
    isTrending: data.isTrending ? 1 : 0,
    isPopular: data.isPopular ? 1 : 0,
    isTopRated: data.isTopRated ? 1 : 0,
  };
}

export function insertMovieRecord(input) {
  const p = toDbParams(input);
  const info = db.prepare(`
    INSERT INTO movies (
      slug, tmdb_id, imdb_id, title, overview, release_date, runtime, genres, director, cast_list,
      rating, vote_count, poster_url, backdrop_url, trailer_url, video_url, video_type, subtitles,
      language, certification, source, source_url, license, license_url,
      featured, featured_order, is_trending, is_popular, is_top_rated
    ) VALUES (
      @slug, @tmdbId, @imdbId, @title, @overview, @releaseDate, @runtime, @genresJson, @director, @castJson,
      @rating, @voteCount, @posterUrl, @backdropUrl, @trailerUrl, @videoUrl, @videoType, @subtitlesJson,
      @language, @certification, @source, @sourceUrl, @license, @licenseUrl,
      @featured, @featuredOrder, @isTrending, @isPopular, @isTopRated
    )
  `).run({
    ...p,
    genresJson: JSON.stringify(p.genres),
    castJson: JSON.stringify(p.cast),
    subtitlesJson: JSON.stringify(p.subtitles),
  });
  syncMovieGenres(Number(info.lastInsertRowid), p.genres);
  return db.prepare('SELECT * FROM movies WHERE id = ?').get(info.lastInsertRowid);
}

/* ---------------- Statistics ---------------- */

adminRouter.get('/stats', (req, res) => {
  const count = (sql) => db.prepare(sql).get().count;
  const stats = {
    movies: count('SELECT COUNT(*) AS count FROM movies'),
    streamable: count("SELECT COUNT(*) AS count FROM movies WHERE video_url != ''"),
    users: count('SELECT COUNT(*) AS count FROM users'),
    genres: count('SELECT COUNT(*) AS count FROM genres'),
    watchlistSaves: count('SELECT COUNT(*) AS count FROM watchlist'),
    featured: count('SELECT COUNT(*) AS count FROM movies WHERE featured = 1'),
    tmdbImports: count("SELECT COUNT(*) AS count FROM movies WHERE source = 'tmdb'"),
    viewsTracked: count('SELECT COUNT(*) AS count FROM watch_progress'),
    pendingMovies: count('SELECT COUNT(*) AS count FROM pending_movies'),
  };
  const recentUsers = db.prepare(`
    SELECT id, name, email, role, avatar_color AS avatarColor, created_at AS createdAt
    FROM users ORDER BY datetime(created_at) DESC, id DESC LIMIT 5
  `).all();
  const recentMovies = db.prepare(`
    SELECT id, title, slug, poster_url AS posterUrl, rating, created_at AS createdAt, source
    FROM movies ORDER BY datetime(created_at) DESC, id DESC LIMIT 5
  `).all();
  const topMovies = db.prepare(`
    SELECT m.id, m.title, m.slug, m.poster_url AS posterUrl,
      (SELECT COUNT(*) FROM watchlist w WHERE w.movie_id = m.id) AS saves,
      (SELECT COUNT(*) FROM watch_progress p WHERE p.movie_id = m.id) AS plays
    FROM movies m
    ORDER BY plays DESC, saves DESC, m.rating DESC NULLS LAST LIMIT 5
  `).all();
  const genreCounts = db.prepare(`
    SELECT g.name, COUNT(mg.movie_id) AS count FROM genres g
    JOIN movie_genres mg ON mg.genre_id = g.id GROUP BY g.id ORDER BY count DESC, g.name ASC
  `).all();
  res.json({ stats, recentUsers, recentMovies, topMovies, genreCounts, tmdb: tmdbStatus() });
});

/* ---------------- Movies ---------------- */

adminRouter.get('/movies', (req, res) => {
  const result = queryMovies({
    query: String(req.query.q || '').trim().slice(0, 100),
    sort: String(req.query.sort || 'newest'),
    page: req.query.page,
    limit: req.query.limit || 60,
  });
  res.json({
    items: result.rows.map(serializeMovie),
    total: result.total,
    page: result.page,
    totalPages: result.totalPages,
  });
});

adminRouter.post('/movies', (req, res) => {
  try {
    const data = movieSchema.parse(req.body || {});
    const row = insertMovieRecord(data);
    res.status(201).json({ movie: serializeMovie(row) });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    if (String(error?.message || '').includes('UNIQUE')) return res.status(409).json({ error: 'A movie with that slug or TMDB ID already exists.' });
    console.error('[admin/movies:create]', error);
    res.status(500).json({ error: 'Could not save the movie.' });
  }
});

adminRouter.patch('/movies/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Movie not found.' });
    const data = movieSchema.parse(req.body || {});
    const p = toDbParams(data, existing);
    db.prepare(`
      UPDATE movies SET
        slug = @slug, tmdb_id = @tmdbId, imdb_id = @imdbId, title = @title, overview = @overview,
        release_date = @releaseDate, runtime = @runtime, genres = @genresJson, director = @director,
        cast_list = @castJson, rating = @rating, vote_count = @voteCount, poster_url = @posterUrl,
        backdrop_url = @backdropUrl, trailer_url = @trailerUrl, video_url = @videoUrl, video_type = @videoType,
        subtitles = @subtitlesJson, language = @language, certification = @certification, source = @source,
        source_url = @sourceUrl, license = @license, license_url = @licenseUrl, featured = @featured,
        featured_order = @featuredOrder, is_trending = @isTrending, is_popular = @isPopular,
        is_top_rated = @isTopRated, updated_at = datetime('now')
      WHERE id = @id
    `).run({
      ...p,
      genresJson: JSON.stringify(p.genres),
      castJson: JSON.stringify(p.cast),
      subtitlesJson: JSON.stringify(p.subtitles),
      id,
    });
    syncMovieGenres(id, p.genres);
    pruneUnusedGenres();
    res.json({ movie: serializeMovie(db.prepare('SELECT * FROM movies WHERE id = ?').get(id)) });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    if (String(error?.message || '').includes('UNIQUE')) return res.status(409).json({ error: 'A movie with that slug or TMDB ID already exists.' });
    console.error('[admin/movies:update]', error);
    res.status(500).json({ error: 'Could not update the movie.' });
  }
});

adminRouter.delete('/movies/:id', (req, res) => {
  const info = db.prepare('DELETE FROM movies WHERE id = ?').run(Number(req.params.id));
  if (info.changes === 0) return res.status(404).json({ error: 'Movie not found.' });
  pruneUnusedGenres();
  res.json({ ok: true });
});

/* ---------------- Genres ---------------- */

adminRouter.get('/genres', (req, res) => {
  const genres = db.prepare(`
    SELECT g.id, g.name, g.slug, COUNT(mg.movie_id) AS count
    FROM genres g LEFT JOIN movie_genres mg ON mg.genre_id = g.id
    GROUP BY g.id ORDER BY g.name COLLATE NOCASE ASC
  `).all();
  res.json({ genres });
});

const genreSchema = z.object({ name: z.string().trim().min(2, 'Genre name is too short.').max(40, 'Genre name is too long.') });

adminRouter.post('/genres', (req, res) => {
  try {
    const { name } = genreSchema.parse(req.body || {});
    const slug = slugify(name);
    if (db.prepare('SELECT 1 FROM genres WHERE slug = ? OR name = ? COLLATE NOCASE').get(slug, name)) {
      return res.status(409).json({ error: 'That genre already exists.' });
    }
    const info = db.prepare('INSERT INTO genres (name, slug) VALUES (?, ?)').run(name, slug);
    res.status(201).json({ genre: db.prepare('SELECT g.id, g.name, g.slug, 0 AS count FROM genres g WHERE g.id = ?').get(info.lastInsertRowid) });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    throw error;
  }
});

adminRouter.patch('/genres/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM genres WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Genre not found.' });
    const { name } = genreSchema.parse(req.body || {});
    const slug = slugify(name);
    const clash = db.prepare('SELECT id FROM genres WHERE (slug = ? OR name = ? COLLATE NOCASE) AND id != ?').get(slug, name, id);
    if (clash) return res.status(409).json({ error: 'Another genre already uses that name.' });
    const rename = db.transaction(() => {
      db.prepare('UPDATE genres SET name = ?, slug = ? WHERE id = ?').run(name, slug, id);
      const movies = db.prepare('SELECT m.id, m.genres FROM movie_genres mg JOIN movies m ON m.id = mg.movie_id WHERE mg.genre_id = ?').all(id);
      const update = db.prepare("UPDATE movies SET genres = ?, updated_at = datetime('now') WHERE id = ?");
      for (const movie of movies) {
        const list = parseJson(movie.genres, []).map((genre) => (String(genre).toLowerCase() === existing.name.toLowerCase() ? name : genre));
        update.run(JSON.stringify(list), movie.id);
      }
    });
    rename();
    res.json({ genre: db.prepare('SELECT g.id, g.name, g.slug, COUNT(mg.movie_id) AS count FROM genres g LEFT JOIN movie_genres mg ON mg.genre_id = g.id WHERE g.id = ? GROUP BY g.id').get(id) });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    throw error;
  }
});

adminRouter.delete('/genres/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM genres WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Genre not found.' });
  const count = db.prepare('SELECT COUNT(*) AS count FROM movie_genres WHERE genre_id = ?').get(id).count;
  if (count > 0) return res.status(409).json({ error: `“${existing.name}” is used by ${count} movie${count === 1 ? '' : 's'}. Remove it from those movies first.` });
  db.prepare('DELETE FROM genres WHERE id = ?').run(id);
  res.json({ ok: true });
});

/* ---------------- Users ---------------- */

adminRouter.get('/users', (req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.avatar_color AS avatarColor, u.created_at AS createdAt,
      (SELECT COUNT(*) FROM watchlist w WHERE w.user_id = u.id) AS watchlistCount,
      (SELECT COUNT(*) FROM watch_progress p WHERE p.user_id = u.id) AS watchedCount
    FROM users u ORDER BY datetime(u.created_at) DESC, u.id DESC
  `).all();
  res.json({ users });
});

adminRouter.patch('/users/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const { role } = z.object({ role: z.enum(['user', 'admin']) }).parse(req.body || {});
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.role === 'admin' && role === 'user') {
      const admins = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get().count;
      if (admins <= 1) return res.status(400).json({ error: 'CINOVA needs at least one administrator.' });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
    res.json({ user: { id, role } });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    throw error;
  }
});

adminRouter.delete('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account here.' });
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ ok: true });
});

/* ---------------- Homepage settings ---------------- */

adminRouter.get('/homepage', (req, res) => {
  const settings = getHomepageSettings();
  const allMovies = db.prepare(`
    SELECT id, title, slug, poster_url AS posterUrl, release_date AS releaseDate, rating,
           featured, featured_order AS featuredOrder
    FROM movies ORDER BY featured DESC, featured_order ASC, title COLLATE NOCASE ASC
  `).all();
  const genres = db.prepare('SELECT name FROM genres ORDER BY name COLLATE NOCASE ASC').all().map((row) => row.name);
  res.json({
    sections: settings.sections,
    genreCollections: settings.genreCollections,
    featuredIds: allMovies.filter((movie) => movie.featured).map((movie) => movie.id),
    movies: allMovies,
    genres,
    defaults: DEFAULT_SECTIONS,
  });
});

adminRouter.put('/homepage', (req, res) => {
  try {
    const schema = z.object({
      sections: z.array(z.object({
        key: z.enum(['trending', 'popular', 'recent', 'top_rated']),
        title: z.string().trim().min(1, 'Section title is required.').max(40),
        enabled: z.boolean(),
        limit: z.coerce.number().int().min(4).max(24),
      })).max(4),
      genreCollections: z.array(z.string().trim().min(1).max(40)).max(8),
      featuredIds: z.array(z.coerce.number().int().positive()).max(6),
    }).parse(req.body || {});

    const canonical = new Map(DEFAULT_SECTIONS.map((section) => [section.key, section]));
    const provided = new Map(schema.sections.map((section) => [section.key, section]));
    const sections = DEFAULT_SECTIONS.map((fallback) => {
      const item = provided.get(fallback.key);
      return item ? { ...item, title: item.title, limit: item.limit } : { ...fallback, enabled: false };
    });
    const genreCollections = [...new Set(schema.genreCollections)];
    const featuredIds = [...new Set(schema.featuredIds)].slice(0, 6);

    const save = db.transaction(() => {
      setSetting('homepage_sections', sections);
      setSetting('genre_collections', genreCollections);
      db.prepare('UPDATE movies SET featured = 0, featured_order = 99').run();
      const update = db.prepare('UPDATE movies SET featured = 1, featured_order = ? WHERE id = ?');
      featuredIds.forEach((id, index) => update.run(index + 1, id));
    });
    save();
    res.json({ ok: true, sections, genreCollections, featuredIds });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    throw error;
  }
});

/* ---------------- TMDB ---------------- */

function sendTmdbError(res, error) {
  if (error instanceof TmdbError) return res.status(error.status).json({ error: error.message, code: error.code });
  console.error('[admin/tmdb]', error);
  return res.status(500).json({ error: 'TMDB request failed.' });
}

adminRouter.get('/tmdb/status', (req, res) => res.json(tmdbStatus()));

adminRouter.get('/tmdb/search', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim().slice(0, 100);
    if (!query) return res.status(400).json({ error: 'Enter a movie title to search TMDB.' });
    res.json(await tmdbSearchMovies(query, req.query.page || 1));
  } catch (error) {
    sendTmdbError(res, error);
  }
});

adminRouter.get('/tmdb/movie/:id', async (req, res) => {
  try {
    res.json({ movie: await tmdbMovieDetails(req.params.id) });
  } catch (error) {
    sendTmdbError(res, error);
  }
});

export function tmdbToInput(details, { videoUrl = '', videoType = 'mp4', flags = {} } = {}) {
  return {
    title: details.title,
    slug: '',
    tmdbId: details.tmdbId,
    imdbId: details.imdbId || '',
    overview: details.overview || '',
    releaseDate: /^\d{4}-\d{2}-\d{2}$/.test(details.releaseDate || '') ? details.releaseDate : '',
    runtime: details.runtime,
    genres: details.genres || [],
    director: details.director || '',
    cast: details.cast || [],
    rating: details.rating,
    voteCount: details.voteCount,
    posterUrl: details.posterUrl || '',
    backdropUrl: details.backdropUrl || details.posterUrl || '',
    trailerUrl: details.trailerUrl || '',
    videoUrl: isSafeUrl(videoUrl) ? videoUrl : '',
    videoType,
    subtitles: [],
    language: details.language || '',
    certification: details.certification || '',
    source: 'tmdb',
    sourceUrl: details.sourceUrl || '',
    license: '',
    licenseUrl: '',
    featured: Boolean(flags.featured),
    featuredOrder: 50,
    isTrending: Boolean(flags.isTrending),
    isPopular: Boolean(flags.isPopular),
    isTopRated: Boolean(flags.isTopRated),
  };
}

adminRouter.post('/tmdb/import', async (req, res) => {
  try {
    const schema = z.object({
      tmdbId: z.coerce.number().int().positive(),
      videoUrl: z.string().trim().max(900).refine(isSafeUrl, 'Enter a valid video URL.').optional().default(''),
      videoType: z.enum(['mp4', 'hls']).optional().default('mp4'),
      isTrending: z.boolean().optional().default(false),
      isPopular: z.boolean().optional().default(false),
      isTopRated: z.boolean().optional().default(false),
    });
    const body = schema.parse(req.body || {});
    const existing = db.prepare('SELECT * FROM movies WHERE tmdb_id = ?').get(body.tmdbId);
    if (existing) return res.status(409).json({ error: 'That TMDB title is already in the catalogue.', code: 'ALREADY_EXISTS', movie: serializeMovie(existing) });
    const details = await tmdbMovieDetails(body.tmdbId);
    const input = tmdbToInput(details, {
      videoUrl: body.videoUrl,
      videoType: body.videoType,
      flags: { isTrending: body.isTrending, isPopular: body.isPopular, isTopRated: body.isTopRated },
    });
    const row = insertMovieRecord(movieSchema.parse(input));
    res.status(201).json({ movie: serializeMovie(row) });
  } catch (error) {
    if (error instanceof z.ZodError) return handleValidation(error, res);
    sendTmdbError(res, error);
  }
});

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

adminRouter.post('/tmdb/sync', async (req, res) => {
  try {
    const lists = [
      ['trending', 'isTrending'],
      ['popular', 'isPopular'],
      ['top_rated', 'isTopRated'],
    ];
    const [trending, popular, topRated] = await Promise.all(lists.map(([kind]) => tmdbList(kind, 1)));
    const wanted = new Map();
    for (const [list, flag] of [[trending, 'isTrending'], [popular, 'isPopular'], [topRated, 'isTopRated']]) {
      for (const item of list.slice(0, 6)) {
        const current = wanted.get(item.tmdbId) || { tmdbId: item.tmdbId, title: item.title, flags: {} };
        current.flags[flag] = true;
        wanted.set(item.tmdbId, current);
      }
    }
    const tasks = [...wanted.values()];
    const results = await runWithConcurrency(tasks, 4, async (task) => {
      try {
        const existing = db.prepare('SELECT id FROM movies WHERE tmdb_id = ?').get(task.tmdbId);
        if (existing) return { status: 'skipped', title: task.title };
        const details = await tmdbMovieDetails(task.tmdbId);
        insertMovieRecord(movieSchema.parse(tmdbToInput(details, { flags: task.flags })));
        return { status: 'imported', title: details.title };
      } catch (error) {
        return { status: 'failed', title: task.title, message: error.message };
      }
    });
    res.json({
      total: tasks.length,
      imported: results.filter((r) => r.status === 'imported').length,
      skipped: results.filter((r) => r.status === 'skipped').length,
      failed: results.filter((r) => r.status === 'failed').length,
      errors: results.filter((r) => r.status === 'failed').slice(0, 6),
    });
  } catch (error) {
    sendTmdbError(res, error);
  }
});
