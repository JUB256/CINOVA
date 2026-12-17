import express from 'express';
import { z } from 'zod';
import {
  db,
  serializeMovie,
  getHomepageSettings,
  DEFAULT_SECTIONS,
} from './db.js';
import { requireAuth } from './auth.js';
import { TmdbError, tmdbTvList, tmdbTvDetails, tmdbConfigured, tmdbStatus } from './tmdb.js';

export const moviesRouter = express.Router();

function addUserState(movies, userId) {
  if (!userId || movies.length === 0) return movies;
  const watchlist = new Set(
    db.prepare('SELECT movie_id FROM watchlist WHERE user_id = ?').all(userId).map((row) => row.movie_id),
  );
  const progressRows = db.prepare('SELECT * FROM watch_progress WHERE user_id = ?').all(userId);
  const progress = new Map(progressRows.map((row) => [row.movie_id, row]));
  for (const movie of movies) {
    movie.inWatchlist = watchlist.has(movie.id);
    const p = progress.get(movie.id);
    if (p) {
      movie.progress = {
        seconds: p.progress_seconds,
        duration: p.duration_seconds,
        completed: Boolean(p.completed),
        updatedAt: p.updated_at,
      };
    }
  }
  return movies;
}

export function hydrate(rows, userId) {
  return addUserState(rows.map(serializeMovie), userId);
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function queryMovies({
  query = '',
  genre = '',
  sort = 'featured',
  page = 1,
  limit = 24,
  featuredOnly = false,
  streamableOnly = false,
  includeEmptyStreams = true,
} = {}) {
  const where = [];
  const params = [];
  if (query) {
    where.push(`(m.title LIKE ? ESCAPE '\\' OR m.overview LIKE ? ESCAPE '\\' OR m.director LIKE ? ESCAPE '\\' OR m.genres LIKE ? ESCAPE '\\' OR m.cast_list LIKE ? ESCAPE '\\')`);
    const term = `%${escapeLike(query)}%`;
    params.push(term, term, term, term, term);
  }
  if (genre) {
    where.push('EXISTS (SELECT 1 FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id WHERE mg.movie_id = m.id AND g.slug = ?)');
    params.push(genre);
  }
  if (featuredOnly) where.push('m.featured = 1');
  if (streamableOnly || !includeEmptyStreams) where.push("m.video_url != ''");

  const orderBy = {
    featured: 'm.featured DESC, m.featured_order ASC, m.rating DESC',
    trending: 'm.is_trending DESC, m.rating DESC, m.vote_count DESC',
    popular: 'm.is_popular DESC, m.vote_count DESC NULLS LAST, m.rating DESC',
    rating: 'm.rating DESC NULLS LAST, m.vote_count DESC NULLS LAST',
    newest: 'datetime(m.created_at) DESC, m.id DESC',
    oldest: 'datetime(m.created_at) ASC, m.id ASC',
    release: 'm.release_date DESC, m.title ASC',
    runtime: 'm.runtime DESC NULLS LAST, m.title ASC',
    title: 'm.title COLLATE NOCASE ASC',
  }[sort] || 'm.featured DESC, m.featured_order ASC, m.rating DESC';

  const safeLimit = Math.min(Math.max(Number(limit) || 24, 1), 60);
  const safePage = Math.max(Number(page) || 1, 1);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS count FROM movies m ${whereSql}`).get(...params).count;
  const rows = db
    .prepare(`SELECT m.* FROM movies m ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...params, safeLimit, (safePage - 1) * safeLimit);
  return {
    rows,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(Math.ceil(total / safeLimit), 1),
  };
}

function sectionRows(key, limit) {
  const safeLimit = Math.min(Math.max(Number(limit) || 12, 1), 24);
  switch (key) {
    case 'trending':
      return db.prepare('SELECT * FROM movies WHERE is_trending = 1 ORDER BY featured_order ASC, rating DESC LIMIT ?').all(safeLimit);
    case 'popular':
      return db.prepare('SELECT * FROM movies WHERE is_popular = 1 ORDER BY vote_count DESC NULLS LAST, rating DESC LIMIT ?').all(safeLimit);
    case 'recent':
      return db.prepare('SELECT * FROM movies ORDER BY datetime(created_at) DESC, id DESC LIMIT ?').all(safeLimit);
    case 'top_rated':
      return db.prepare('SELECT * FROM movies WHERE is_top_rated = 1 ORDER BY rating DESC NULLS LAST, vote_count DESC LIMIT ?').all(safeLimit);
    default:
      return [];
  }
}

moviesRouter.get('/home', (req, res) => {
  const userId = req.user?.id;
  const { sections, genreCollections } = getHomepageSettings();
  let featuredRows = db.prepare('SELECT * FROM movies WHERE featured = 1 ORDER BY featured_order ASC, rating DESC LIMIT 6').all();
  if (featuredRows.length === 0) {
    featuredRows = db.prepare('SELECT * FROM movies ORDER BY rating DESC NULLS LAST LIMIT 4').all();
  }
  const seen = new Set();
  const rowsByKey = new Map();
  for (const section of sections) {
    if (!section.enabled) continue;
    const rows = sectionRows(section.key, section.limit).filter((row) => {
      if (seen.has(`${section.key}:${row.id}`)) return false;
      seen.add(`${section.key}:${row.id}`);
      return true;
    });
    rowsByKey.set(section.key, rows);
  }
  // Hydrate every row once so user state is consistent across sections.
  const uniqueRows = new Map();
  for (const row of featuredRows) uniqueRows.set(row.id, row);
  for (const rows of rowsByKey.values()) for (const row of rows) if (!uniqueRows.has(row.id)) uniqueRows.set(row.id, row);
  const hydrated = new Map(hydrate([...uniqueRows.values()], userId).map((movie) => [movie.id, movie]));

  const outSections = sections
    .filter((section) => section.enabled)
    .map((section) => ({
      key: section.key,
      title: section.title || DEFAULT_SECTIONS.find((s) => s.key === section.key)?.title || section.key,
      items: (rowsByKey.get(section.key) || []).map((row) => hydrated.get(row.id)),
    }))
    .filter((section) => section.items.length > 0);

  const genreRows = [];
  const genreStmt = db.prepare(`
    SELECT m.* FROM movies m
    JOIN movie_genres mg ON mg.movie_id = m.id
    JOIN genres g ON g.id = mg.genre_id
    WHERE g.name = ? COLLATE NOCASE
    ORDER BY m.rating DESC NULLS LAST, m.vote_count DESC
    LIMIT 12
  `);
  for (const name of genreCollections) {
    const rows = genreStmt.all(name);
    if (rows.length === 0) continue;
    const slugRow = db.prepare('SELECT slug FROM genres WHERE name = ? COLLATE NOCASE').get(name);
    for (const row of rows) if (!uniqueRows.has(row.id)) { uniqueRows.set(row.id, row); }
    genreRows.push({ name, slug: slugRow?.slug || name.toLowerCase(), rows });
  }
  if (genreRows.length) {
    const newOnes = genreRows.flatMap((g) => g.rows).filter((row) => !hydrated.has(row.id));
    for (const movie of hydrate(newOnes, userId)) hydrated.set(movie.id, movie);
  }

  let continueWatching = [];
  if (userId) {
    const rows = db.prepare(`
      SELECT m.*, p.progress_seconds AS __progress, p.duration_seconds AS __duration,
             p.completed AS __completed, p.updated_at AS __progress_at
      FROM watch_progress p JOIN movies m ON m.id = p.movie_id
      WHERE p.user_id = ? AND p.completed = 0 AND p.progress_seconds > 5 AND p.duration_seconds > 0
      ORDER BY datetime(p.updated_at) DESC LIMIT 10
    `).all(userId);
    continueWatching = rows.map(serializeMovie);
  }

  res.json({
    featured: featuredRows.map((row) => hydrated.get(row.id)),
    sections: outSections,
    genreCollections: genreRows.map((g) => ({
      name: g.name,
      slug: g.slug,
      items: g.rows.map((row) => hydrated.get(row.id)),
    })),
    continueWatching,
  });
});

moviesRouter.get('/movies', (req, res) => {
  const result = queryMovies({
    query: String(req.query.q || '').trim().slice(0, 100),
    genre: String(req.query.genre || '').trim().slice(0, 60),
    sort: String(req.query.sort || 'featured'),
    page: req.query.page,
    limit: req.query.limit,
    streamableOnly: req.query.streamable === '1',
  });
  res.json({
    items: hydrate(result.rows, req.user?.id),
    total: result.total,
    page: result.page,
    limit: result.limit,
    totalPages: result.totalPages,
  });
});

moviesRouter.get('/movies/:slug', (req, res) => {
  const row = db.prepare('SELECT * FROM movies WHERE slug = ?').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'This movie is not in the CINOVA catalogue.', code: 'NOT_FOUND' });
  const [movie] = hydrate([row], req.user?.id);
  const similarRows = db.prepare(`
    SELECT DISTINCT m.* FROM movies m
    JOIN movie_genres mg ON mg.movie_id = m.id
    WHERE mg.genre_id IN (SELECT genre_id FROM movie_genres WHERE movie_id = ?)
      AND m.id != ?
    ORDER BY m.rating DESC NULLS LAST, m.vote_count DESC
    LIMIT 10
  `).all(row.id, row.id);
  movie.similar = hydrate(similarRows, req.user?.id);
  res.json({ movie });
});

moviesRouter.get('/genres', (req, res) => {
  const rows = db.prepare(`
    SELECT g.id, g.name, g.slug, COUNT(mg.movie_id) AS count,
      (SELECT m.backdrop_url FROM movie_genres mg2 JOIN movies m ON m.id = mg2.movie_id
        WHERE mg2.genre_id = g.id ORDER BY m.rating DESC NULLS LAST LIMIT 1) AS backdrop_url,
      (SELECT m.poster_url FROM movie_genres mg2 JOIN movies m ON m.id = mg2.movie_id
        WHERE mg2.genre_id = g.id ORDER BY m.rating DESC NULLS LAST LIMIT 1) AS poster_url
    FROM genres g JOIN movie_genres mg ON mg.genre_id = g.id
    GROUP BY g.id HAVING COUNT(mg.movie_id) > 0
    ORDER BY count DESC, g.name ASC
  `).all();
  res.json({
    genres: rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      count: row.count,
      backdropUrl: row.backdrop_url || '',
      posterUrl: row.poster_url || '',
    })),
  });
});

/* ---------------- TV shows (live TMDB proxy) ---------------- */

function sendTmdbError(res, error) {
  if (error instanceof TmdbError) return res.status(error.status).json({ error: error.message, code: error.code });
  console.error('[tmdb]', error);
  return res.status(500).json({ error: 'Could not load series from TMDB.', code: 'TMDB_ERROR' });
}

moviesRouter.get('/tv/status', (req, res) => res.json(tmdbStatus()));

moviesRouter.get('/tv/show/:id', async (req, res) => {
  try {
    const show = await tmdbTvDetails(req.params.id);
    res.json({ show });
  } catch (error) {
    sendTmdbError(res, error);
  }
});

moviesRouter.get('/tv/:category', async (req, res) => {
  try {
    const items = await tmdbTvList(req.params.category);
    res.json({ items, configured: tmdbConfigured() });
  } catch (error) {
    sendTmdbError(res, error);
  }
});

/* ---------------- Watchlist, history and progress (signed-in users) ---------------- */

export const meRouter = express.Router();
meRouter.use(requireAuth);

const movieIdSchema = z.coerce.number().int().positive();

meRouter.get('/watchlist', (req, res) => {
  const rows = db.prepare(`
    SELECT m.*, 1 AS __in_watchlist FROM watchlist w JOIN movies m ON m.id = w.movie_id
    WHERE w.user_id = ? ORDER BY datetime(w.added_at) DESC
  `).all(req.user.id);
  res.json({ items: rows.map(serializeMovie) });
});

meRouter.post('/watchlist/toggle', (req, res) => {
  const parsed = movieIdSchema.safeParse(req.body?.movieId);
  if (!parsed.success) return res.status(400).json({ error: 'A valid movie is required.' });
  const movieId = parsed.data;
  const exists = db.prepare('SELECT 1 FROM movies WHERE id = ?').get(movieId);
  if (!exists) return res.status(404).json({ error: 'Movie not found.' });
  const inList = db.prepare('SELECT 1 FROM watchlist WHERE user_id = ? AND movie_id = ?').get(req.user.id, movieId);
  if (inList) {
    db.prepare('DELETE FROM watchlist WHERE user_id = ? AND movie_id = ?').run(req.user.id, movieId);
    return res.json({ inWatchlist: false, movieId });
  }
  db.prepare('INSERT OR IGNORE INTO watchlist (user_id, movie_id) VALUES (?, ?)').run(req.user.id, movieId);
  res.json({ inWatchlist: true, movieId });
});

meRouter.delete('/watchlist/:movieId', (req, res) => {
  const parsed = movieIdSchema.safeParse(req.params.movieId);
  if (!parsed.success) return res.status(400).json({ error: 'A valid movie is required.' });
  db.prepare('DELETE FROM watchlist WHERE user_id = ? AND movie_id = ?').run(req.user.id, parsed.data);
  res.json({ inWatchlist: false, movieId: parsed.data });
});

meRouter.get('/history', (req, res) => {
  const rows = db.prepare(`
    SELECT m.*, p.progress_seconds AS __progress, p.duration_seconds AS __duration,
           p.completed AS __completed, p.updated_at AS __progress_at
    FROM watch_progress p JOIN movies m ON m.id = p.movie_id
    WHERE p.user_id = ? ORDER BY datetime(p.updated_at) DESC LIMIT 60
  `).all(req.user.id);
  res.json({ items: rows.map(serializeMovie) });
});

meRouter.delete('/history/:movieId', (req, res) => {
  const parsed = movieIdSchema.safeParse(req.params.movieId);
  if (!parsed.success) return res.status(400).json({ error: 'A valid movie is required.' });
  db.prepare('DELETE FROM watch_progress WHERE user_id = ? AND movie_id = ?').run(req.user.id, parsed.data);
  res.json({ ok: true });
});

meRouter.delete('/history', (req, res) => {
  db.prepare('DELETE FROM watch_progress WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

const progressSchema = z.object({
  movieId: z.coerce.number().int().positive(),
  progressSeconds: z.coerce.number().finite().min(0).max(60 * 60 * 24),
  durationSeconds: z.coerce.number().finite().min(0).max(60 * 60 * 24),
  completed: z.boolean().optional(),
});

meRouter.post('/progress', (req, res) => {
  const parsed = progressSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid playback position.' });
  const { movieId, progressSeconds, durationSeconds, completed } = parsed.data;
  const exists = db.prepare('SELECT 1 FROM movies WHERE id = ?').get(movieId);
  if (!exists) return res.status(404).json({ error: 'Movie not found.' });
  const rounded = Math.round(progressSeconds * 100) / 100;
  const duration = Math.round(durationSeconds * 100) / 100;
  const isCompleted = completed === true || (duration > 0 && rounded >= duration * 0.92);
  db.prepare(`
    INSERT INTO watch_progress (user_id, movie_id, progress_seconds, duration_seconds, completed, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, movie_id) DO UPDATE SET
      progress_seconds = excluded.progress_seconds,
      duration_seconds = excluded.duration_seconds,
      completed = excluded.completed,
      updated_at = datetime('now')
  `).run(req.user.id, movieId, isCompleted ? duration : rounded, duration, isCompleted ? 1 : 0);
  res.json({ ok: true, completed: isCompleted, progressSeconds: isCompleted ? duration : rounded });
});
