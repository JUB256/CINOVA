import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import {
  DATA_DIR,
  ROOT,
  db,
  getSetting,
  setSetting,
  syncMovieGenres,
  pruneUnusedGenres,
  DEFAULT_SECTIONS,
  DEFAULT_GENRE_COLLECTIONS,
  cleanupSessions,
} from './db.js';

const SEED_FILE = path.join(ROOT, 'server', 'data', 'seed-movies.json');

function insertMovie(movie, createdAt) {
  const info = db.prepare(`
    INSERT INTO movies (
      slug, tmdb_id, imdb_id, title, overview, release_date, runtime, genres, director, cast_list,
      rating, vote_count, poster_url, backdrop_url, trailer_url, video_url, video_type, subtitles,
      language, certification, source, source_url, license, license_url,
      featured, featured_order, is_trending, is_popular, is_top_rated, created_at, updated_at
    ) VALUES (
      @slug, @tmdb_id, @imdb_id, @title, @overview, @release_date, @runtime, @genres, @director, @cast_list,
      @rating, @vote_count, @poster_url, @backdrop_url, @trailer_url, @video_url, @video_type, @subtitles,
      @language, @certification, @source, @source_url, @license, @license_url,
      @featured, @featured_order, @is_trending, @is_popular, @is_top_rated, @created_at, @created_at
    )
  `).run({
    slug: movie.slug,
    tmdb_id: movie.tmdb_id ?? null,
    imdb_id: movie.imdb_id ?? null,
    title: movie.title,
    overview: movie.overview || '',
    release_date: movie.release_date || '',
    runtime: movie.runtime || null,
    genres: JSON.stringify(movie.genres || []),
    director: movie.director || '',
    cast_list: JSON.stringify(movie.cast || []),
    rating: movie.rating ?? null,
    vote_count: movie.vote_count ?? null,
    poster_url: movie.poster_url || '',
    backdrop_url: movie.backdrop_url || movie.poster_url || '',
    trailer_url: movie.trailer_url || null,
    video_url: movie.video_url || '',
    video_type: movie.video_type || 'mp4',
    subtitles: JSON.stringify(movie.subtitles || []),
    language: movie.language || 'English',
    certification: movie.certification || '',
    source: movie.source || 'manual',
    source_url: movie.source_url || null,
    license: movie.license || '',
    license_url: movie.license_url || null,
    featured: movie.featured ? 1 : 0,
    featured_order: movie.featured_order ?? 99,
    is_trending: movie.is_trending ? 1 : 0,
    is_popular: movie.is_popular ? 1 : 0,
    is_top_rated: movie.is_top_rated ? 1 : 0,
    created_at: createdAt,
  });
  syncMovieGenres(info.lastInsertRowid, movie.genres || []);
}

export function seedDatabase() {
  cleanupSessions();
  const movieCount = db.prepare('SELECT COUNT(*) AS count FROM movies').get().count;
  if (movieCount === 0 && fs.existsSync(SEED_FILE)) {
    const movies = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
    const now = Date.now();
    const insertAll = db.transaction(() => {
      movies.forEach((movie, index) => {
        // Each film gets a slightly older timestamp than the previous, so the last entries are "Recently Added".
        const createdAt = new Date(now - (movies.length - index) * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
        insertMovie(movie, createdAt);
      });
    });
    insertAll();
    pruneUnusedGenres();
    console.log(`[seed] Imported ${movies.length} licensed films.`);
  }

  if (getSetting('homepage_sections', null) === null) setSetting('homepage_sections', DEFAULT_SECTIONS);
  if (getSetting('genre_collections', null) === null) setSetting('genre_collections', DEFAULT_GENRE_COLLECTIONS);

  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0 && process.env.SEED_DEMO_USERS !== 'false') {
    const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@cinova.example').toLowerCase();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'CinovaAdmin!2026';
    const userEmail = (process.env.SEED_USER_EMAIL || 'demo@cinova.example').toLowerCase();
    const userPassword = process.env.SEED_USER_PASSWORD || 'CinovaDemo!2026';
    const insertUser = db.prepare(
      'INSERT INTO users (name, email, password_hash, role, avatar_color) VALUES (?, ?, ?, ?, ?)',
    );
    insertUser.run('Cinova Admin', adminEmail, bcrypt.hashSync(adminPassword, 12), 'admin', '#E50924');
    insertUser.run('Alex Carter', userEmail, bcrypt.hashSync(userPassword, 12), 'user', '#7C3AED');
    console.log(`[seed] Demo accounts ready: ${adminEmail} (admin), ${userEmail} (user).`);
  } else if (userCount === 0) {
    console.log('[seed] SEED_DEMO_USERS=false and no users exist. Register the first account to get admin access.');
  }
}

export function ensureDemoDataPath() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
