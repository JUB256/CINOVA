import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new Database(process.env.DB_FILE || path.join(DATA_DIR, 'cinova.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    avatar_color TEXT NOT NULL DEFAULT '#E50924',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS movies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    tmdb_id INTEGER,
    imdb_id TEXT,
    title TEXT NOT NULL,
    overview TEXT NOT NULL DEFAULT '',
    release_date TEXT NOT NULL DEFAULT '',
    runtime INTEGER,
    genres TEXT NOT NULL DEFAULT '[]',
    director TEXT NOT NULL DEFAULT '',
    cast_list TEXT NOT NULL DEFAULT '[]',
    rating REAL,
    vote_count INTEGER,
    poster_url TEXT NOT NULL DEFAULT '',
    backdrop_url TEXT NOT NULL DEFAULT '',
    trailer_url TEXT,
    video_url TEXT NOT NULL DEFAULT '',
    video_type TEXT NOT NULL DEFAULT 'mp4' CHECK (video_type IN ('mp4', 'hls')),
    subtitles TEXT NOT NULL DEFAULT '[]',
    language TEXT NOT NULL DEFAULT 'English',
    certification TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'manual',
    source_url TEXT,
    license TEXT NOT NULL DEFAULT '',
    license_url TEXT,
    featured INTEGER NOT NULL DEFAULT 0,
    featured_order INTEGER NOT NULL DEFAULT 99,
    is_trending INTEGER NOT NULL DEFAULT 0,
    is_popular INTEGER NOT NULL DEFAULT 0,
    is_top_rated INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_movies_rating ON movies(rating DESC);
  CREATE INDEX IF NOT EXISTS idx_movies_created ON movies(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_movies_tmdb ON movies(tmdb_id);

  CREATE TABLE IF NOT EXISTS genres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    slug TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS movie_genres (
    movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    genre_id INTEGER NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
    PRIMARY KEY (movie_id, genre_id)
  );

  CREATE TABLE IF NOT EXISTS watchlist (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    added_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, movie_id)
  );

  CREATE TABLE IF NOT EXISTS watch_progress (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
    progress_seconds REAL NOT NULL DEFAULT 0,
    duration_seconds REAL NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, movie_id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS pending_movies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL DEFAULT 'archive',
    source_key TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

export function slugify(input) {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'movie';
}

export function uniqueSlug(base, excludeId = null) {
  let slug = slugify(base);
  let candidate = slug;
  let n = 2;
  const stmt = excludeId
    ? db.prepare('SELECT 1 FROM movies WHERE slug = ? AND id != ?')
    : db.prepare('SELECT 1 FROM movies WHERE slug = ?');
  while (excludeId ? stmt.get(candidate, excludeId) : stmt.get(candidate)) {
    candidate = `${slug}-${n++}`;
  }
  return candidate;
}

export function parseJson(value, fallback) {
  if (Array.isArray(value) || (value && typeof value === 'object')) return value;
  try {
    const parsed = JSON.parse(value ?? '');
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function normalizeCast(cast) {
  if (!Array.isArray(cast)) return [];
  return cast
    .map((member) => {
      if (typeof member === 'string') return { name: member.trim(), character: '', profileUrl: '' };
      if (member && typeof member === 'object' && member.name) {
        return {
          name: String(member.name).trim(),
          character: String(member.character || '').trim(),
          profileUrl: String(member.profileUrl || member.profile_url || '').trim(),
        };
      }
      return null;
    })
    .filter((member) => member && member.name)
    .slice(0, 24);
}

export function serializeMovie(row) {
  if (!row) return null;
  const movie = {
    id: row.id,
    slug: row.slug,
    tmdbId: row.tmdb_id,
    imdbId: row.imdb_id,
    title: row.title,
    overview: row.overview,
    releaseDate: row.release_date,
    runtime: row.runtime,
    genres: parseJson(row.genres, []),
    director: row.director,
    cast: normalizeCast(parseJson(row.cast_list, [])),
    rating: row.rating,
    voteCount: row.vote_count,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url || row.poster_url,
    trailerUrl: row.trailer_url || null,
    videoUrl: row.video_url || '',
    videoType: row.video_type || 'mp4',
    subtitles: parseJson(row.subtitles, []),
    language: row.language || '',
    certification: row.certification || '',
    source: row.source,
    sourceUrl: row.source_url || null,
    license: row.license || '',
    licenseUrl: row.license_url || null,
    featured: Boolean(row.featured),
    featuredOrder: row.featured_order,
    isTrending: Boolean(row.is_trending),
    isPopular: Boolean(row.is_popular),
    isTopRated: Boolean(row.is_top_rated),
    streamable: Boolean(row.video_url),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (row.__in_watchlist !== undefined) movie.inWatchlist = Boolean(row.__in_watchlist);
  if (row.__progress !== undefined) {
    movie.progress = {
      seconds: Number(row.__progress || 0),
      duration: Number(row.__duration || 0),
      completed: Boolean(row.__completed),
      updatedAt: row.__progress_at || null,
    };
  }
  return movie;
}

export function syncMovieGenres(movieId, genreNames) {
  const clean = [...new Set(
    (genreNames || [])
      .map((g) => String(g || '').trim())
      .filter(Boolean)
      .map((g) => g.slice(0, 40)),
  )];
  db.prepare('DELETE FROM movie_genres WHERE movie_id = ?').run(movieId);
  const insertGenre = db.prepare('INSERT OR IGNORE INTO genres (name, slug) VALUES (?, ?)');
  const findGenre = db.prepare('SELECT id FROM genres WHERE slug = ?');
  const link = db.prepare('INSERT OR IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)');
  for (const name of clean) {
    insertGenre.run(name, slugify(name));
    const genre = findGenre.get(slugify(name));
    if (genre) link.run(movieId, genre.id);
  }
  return clean;
}

export function pruneUnusedGenres() {
  db.prepare('DELETE FROM genres WHERE id NOT IN (SELECT DISTINCT genre_id FROM movie_genres)').run();
}

export function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  if (!row) return fallback;
  return parseJson(row.value, fallback);
}

export function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, JSON.stringify(value));
}

export const DEFAULT_SECTIONS = [
  { key: 'trending', title: 'Trending Now', enabled: true, limit: 12 },
  { key: 'popular', title: 'Popular Movies', enabled: true, limit: 12 },
  { key: 'recent', title: 'Recently Added', enabled: true, limit: 12 },
  { key: 'top_rated', title: 'Top Rated Movies', enabled: true, limit: 12 },
];

export const DEFAULT_GENRE_COLLECTIONS = ['Horror', 'Comedy', 'Sci-Fi', 'Drama'];

export function getHomepageSettings() {
  const sections = getSetting('homepage_sections', DEFAULT_SECTIONS);
  const genreCollections = getSetting('genre_collections', DEFAULT_GENRE_COLLECTIONS);
  return {
    sections: Array.isArray(sections) ? sections : DEFAULT_SECTIONS,
    genreCollections: Array.isArray(genreCollections) ? genreCollections : DEFAULT_GENRE_COLLECTIONS,
  };
}

export function cleanupSessions() {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}
