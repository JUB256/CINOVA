import express from 'express';
import { db, getSetting, setSetting, serializeMovie } from './db.js';
import { requireAdmin } from './auth.js';
import { TmdbError, tmdbConfigured, tmdbList, tmdbMovieDetails } from './tmdb.js';
import { insertMovieRecord, movieSchema, tmdbToInput } from './admin.js';

/**
 * Automatic catalogue updates.
 *
 * Two jobs run on a timer (default: once per day):
 *  1. archive — adds public-domain / Creative Commons feature films from the
 *     Internet Archive, each with its full, authorised video stream.
 *  2. tmdb — adds new and trending films from TMDB. TMDB supplies metadata and
 *     trailers only, so these titles arrive as "Trailer only" until an
 *     administrator attaches a licensed video URL.
 *
 * The same jobs can be triggered by hand from the admin "Auto updates" tab.
 *
 * New films are never added to the live catalogue directly. Each job stages them
 * in `pending_movies`, and an administrator must approve them before they are
 * loaded into `movies`.
 */

const ARCHIVE_SEARCH = 'https://archive.org/advancedsearch.php';
const ARCHIVE_METADATA = 'https://archive.org/metadata/';
const ARCHIVE_DETAILS = 'https://archive.org/details/';
const CINEMETA = 'https://v3-cinemeta.strem.io';
const STATUS_KEY = 'auto_feed_status';

const running = { archive: false, tmdb: false };

const JOB_DEFAULTS = {
  lastRunAt: null,
  durationMs: null,
  staged: 0,
  skipped: 0,
  failed: 0,
  added: [],
  errors: [],
  error: null,
};

function feedHours() {
  const value = Number(process.env.AUTO_FEED_HOURS);
  return Number.isFinite(value) && value >= 1 ? Math.min(value, 168) : 24;
}

function archiveLimit() {
  const value = Number(process.env.AUTO_FEED_ARCHIVE_LIMIT);
  return Number.isFinite(value) && value >= 1 ? Math.min(value, 20) : 8;
}

function tmdbLimit() {
  const value = Number(process.env.AUTO_FEED_TMDB_LIMIT);
  return Number.isFinite(value) && value >= 1 ? Math.min(value, 30) : 12;
}

async function fetchJson(url, timeout = 15000) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'CINOVA/1.0 (catalogue auto-feed)' },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  return response.json();
}

/* ---------------- Shared helpers ---------------- */

function firstValue(value) {
  if (Array.isArray(value)) return value[0];
  return value;
}

function listValues(value) {
  if (Array.isArray(value)) return value.flatMap((item) => String(item).split(/[;,]/)).map((item) => item.trim()).filter(Boolean);
  if (!value) return [];
  return String(value).split(/[;,]/).map((item) => item.trim()).filter(Boolean);
}

function stripTags(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ');
}

function cleanTitle(value) {
  return stripTags(firstValue(value) || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*[([-]\s*(?:19|20)\d{2}\s*[)\]]?\s*$/, '')
    .slice(0, 150)
    .trim();
}

function cleanText(value, max = 1600) {
  if (!value) return '';
  const raw = Array.isArray(value) ? value.join('\n\n') : String(value);
  let text = raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
  if (text.length > max) text = `${text.slice(0, max - 1).trim()}…`;
  return text;
}

function normalizeTitle(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\(\s*(?:19|20)\d{2}\s*\)\s*$/, '')
    .replace(/\s*[-–]\s*(?:19|20)\d{2}\s*$/, '')
    .replace(/[^a-z0-9]+/g, '');
}

function normalizeUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '').toLowerCase();
}

function errorText(error) {
  if (Array.isArray(error?.issues)) return error.issues.map((issue) => issue.message).join('; ');
  return String(error?.message || 'Import failed');
}

function extractYear(value) {
  const match = String(value || '').match(/(?:19|20)\d{2}/);
  return match ? match[0] : '';
}

const GENRE_MAP = {
  action: 'Action',
  adventure: 'Adventure',
  animated: 'Animation',
  animation: 'Animation',
  cartoon: 'Animation',
  comedy: 'Comedy',
  crime: 'Crime',
  documentary: 'Documentary',
  drama: 'Drama',
  family: 'Family',
  fantasy: 'Fantasy',
  'film-noir': 'Film-Noir',
  'film noir': 'Film-Noir',
  noir: 'Film-Noir',
  horror: 'Horror',
  music: 'Music',
  musical: 'Music',
  mystery: 'Mystery',
  romance: 'Romance',
  romantic: 'Romance',
  'sci-fi': 'Sci-Fi',
  'sci fi': 'Sci-Fi',
  scifi: 'Sci-Fi',
  'science fiction': 'Sci-Fi',
  thriller: 'Thriller',
  war: 'War',
  western: 'Western',
  classic: 'Classic',
  melodrama: 'Drama',
  exploitation: 'Classic',
};

function mapGenres(subjects, year) {
  const found = [];
  for (const subject of subjects || []) {
    const key = String(subject || '').toLowerCase().trim();
    if (!key) continue;
    let mapped = GENRE_MAP[key];
    if (!mapped) {
      const foundKey = Object.keys(GENRE_MAP).find((genre) => key.includes(genre));
      mapped = foundKey ? GENRE_MAP[foundKey] : null;
    }
    if (mapped && !found.includes(mapped)) found.push(mapped);
  }
  if (found.length === 0) found.push(Number(year) && Number(year) <= 1980 ? 'Classic' : 'Drama');
  return found.slice(0, 4);
}

const LANGUAGE_CODES = {
  eng: 'English',
  english: 'English',
  fre: 'French',
  fra: 'French',
  french: 'French',
  spa: 'Spanish',
  spanish: 'Spanish',
  ger: 'German',
  deu: 'German',
  german: 'German',
  ita: 'Italian',
  italian: 'Italian',
  rus: 'Russian',
  russian: 'Russian',
  jpn: 'Japanese',
  japanese: 'Japanese',
  hin: 'Hindi',
  hindi: 'Hindi',
  por: 'Portuguese',
  portuguese: 'Portuguese',
  chi: 'Chinese',
  zho: 'Chinese',
  chinese: 'Chinese',
  kor: 'Korean',
  korean: 'Korean',
};

function languageName(value) {
  const code = String(Array.isArray(value) ? value[0] : value || '').split(/[;,]/)[0].trim().toLowerCase();
  if (!code) return '';
  return LANGUAGE_CODES[code] || code.charAt(0).toUpperCase() + code.slice(1);
}

function licenseLabel(url) {
  if (/publicdomain\/zero/i.test(url)) return 'Public domain (CC0 1.0)';
  if (/publicdomain\/mark/i.test(url)) return 'Public domain (Public Domain Mark)';
  if (/licenses\/publicdomain/i.test(url)) return 'Public domain';
  if (/licenses\/by-sa/i.test(url)) return 'Creative Commons BY-SA';
  if (/licenses\/by/i.test(url)) return 'Creative Commons BY';
  return 'Creative Commons';
}

function parseRuntimeText(value) {
  const text = String(value || '');
  const hours = text.match(/(\d+)\s*h/i);
  const minutes = text.match(/(\d+)\s*min/i);
  if (hours || minutes) return (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0) || null;
  const plain = Number(text);
  return Number.isFinite(plain) && plain > 0 ? Math.round(plain) : null;
}

function parseArchiveRuntime(value, seconds) {
  const clock = String(value || '').match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (clock) {
    if (clock[3] !== undefined) return Number(clock[1]) * 60 + Number(clock[2]);
    return Number(clock[1]) + Math.round(Number(clock[2]) / 60);
  }
  const numericSeconds = Number(seconds);
  if (Number.isFinite(numericSeconds) && numericSeconds > 60) return Math.round(numericSeconds / 60);
  return null;
}

/* ---------------- Duplicate guard ---------------- */

function addToIndex(index, { title, year, imdbId, sourceUrl }) {
  if (imdbId) index.imdb.add(String(imdbId).toLowerCase());
  if (sourceUrl) index.urls.add(normalizeUrl(sourceUrl));
  const key = normalizeTitle(title);
  if (!key) return;
  if (!index.titles.has(key)) index.titles.set(key, new Set());
  index.titles.get(key).add(year || '');
}

function loadExistingIndex({ includePending = true } = {}) {
  const index = { imdb: new Set(), urls: new Set(), titles: new Map(), keys: new Set() };
  const rows = db.prepare('SELECT title, release_date, imdb_id, source_url FROM movies').all();
  for (const row of rows) {
    addToIndex(index, {
      title: row.title,
      year: String(row.release_date || '').slice(0, 4),
      imdbId: row.imdb_id || '',
      sourceUrl: row.source_url || '',
    });
  }
  if (includePending) {
    const pendingRows = db.prepare('SELECT source_key, payload FROM pending_movies').all();
    for (const row of pendingRows) {
      index.keys.add(row.source_key);
      try {
        const item = JSON.parse(row.payload);
        addToIndex(index, {
          title: item.title,
          year: String(item.releaseDate || '').slice(0, 4),
          imdbId: item.imdbId || '',
          sourceUrl: item.sourceUrl || '',
        });
      } catch {
        // Ignore damaged rows. They are removed when an admin reviews the queue.
      }
    }
  }
  return index;
}

/* ---------------- Approval queue ---------------- */

function pendingCount() {
  return db.prepare('SELECT COUNT(*) AS count FROM pending_movies').get().count;
}

function stagePending(sourceKey, input) {
  db.prepare('INSERT INTO pending_movies (source, source_key, title, payload) VALUES (?, ?, ?, ?)').run(
    sourceKey.split(':')[0] || 'archive',
    sourceKey,
    input.title,
    JSON.stringify(input),
  );
}

function isDuplicate(index, { title, year, imdbId, sourceUrl }) {
  if (imdbId && index.imdb.has(String(imdbId).toLowerCase())) return true;
  if (sourceUrl && index.urls.has(normalizeUrl(sourceUrl))) return true;
  const years = index.titles.get(normalizeTitle(title));
  if (!years) return false;
  if (!year) return true;
  return years.has('') || years.has(year);
}

/* ---------------- Internet Archive job ---------------- */

function archiveSearchUrl() {
  const url = new URL(ARCHIVE_SEARCH);
  url.searchParams.set('q', 'collection:feature_films AND mediatype:movies AND format:(MPEG4) AND licenseurl:(*creativecommons*)');
  url.searchParams.append('fl[]', 'identifier');
  url.searchParams.append('sort[]', 'downloads desc');
  url.searchParams.set('rows', '80');
  url.searchParams.set('page', '1');
  url.searchParams.set('output', 'json');
  return url.toString();
}

async function findCinemetaMeta(title, year) {
  if (!title) return null;
  try {
    const search = await fetchJson(`${CINEMETA}/catalog/movie/top/search=${encodeURIComponent(title)}.json`, 12000);
    const wanted = normalizeTitle(title);
    const matches = (search?.metas || []).filter((item) => normalizeTitle(item.name) === wanted);
    const match = (year && matches.find((item) => String(item.releaseInfo || '').startsWith(String(year)))) || (!year ? matches[0] : null);
    if (!match?.imdb_id) return null;
    const details = await fetchJson(`${CINEMETA}/meta/movie/${encodeURIComponent(match.imdb_id)}.json`, 15000);
    return details?.meta || null;
  } catch {
    // Enrichment is optional. Without it, the Internet Archive data is used.
    return null;
  }
}

async function buildArchiveMovie(identifier, index) {
  const meta = await fetchJson(ARCHIVE_METADATA + encodeURIComponent(identifier), 20000);
  const data = meta?.metadata || {};

  // Only films with a real public-domain or Creative Commons licence are accepted.
  const licenseUrl = String(firstValue(data.licenseurl) || '');
  if (!/creativecommons\.org\/(publicdomain|zero|licenses\/(publicdomain|by|by-sa)(\/|$))/i.test(licenseUrl)) return null;

  const files = Array.isArray(meta.files) ? meta.files : [];
  const videos = files.filter(
    (file) =>
      /\.mp4$/i.test(String(file.name || '')) &&
      /mpeg4|h\.264/i.test(String(file.format || '')) &&
      Number(file.size || 0) >= 15 * 1024 * 1024,
  );
  if (videos.length === 0) return null;
  const video = videos.reduce((best, file) => (Number(file.size) > Number(best.size) ? file : best));
  const archiveFiles = Array.isArray(meta.files) ? meta.files : [];
  const videoMeta = archiveFiles.find((file) => file.name === video.name) || video;

  const rawTitle = cleanTitle(data.title) || identifier;
  const year = extractYear(firstValue(data.year) || firstValue(data.date) || '');
  const pageUrl = ARCHIVE_DETAILS + encodeURIComponent(identifier);
  const iaOverview = cleanText(data.description);
  const iaGenres = mapGenres(listValues(data.subject), year);
  const iaDirector = cleanText(firstValue(data.director) || firstValue(data.creator), 200);
  const iaRuntime = parseArchiveRuntime(firstValue(data.runtime), videoMeta.length);
  const iaLanguage = languageName(data.language);

  const cinematic = await findCinemetaMeta(rawTitle, year);
  const title = cleanTitle(cinematic?.name) || rawTitle;
  const imdbId = cinematic?.imdb_id || '';
  const releaseYear = year || extractYear(cinematic?.releaseInfo);
  // Films with no known release year are usually compilations or junk uploads.
  if (!releaseYear) return null;
  if (isDuplicate(index, { title, year: releaseYear, imdbId, sourceUrl: pageUrl })) return null;

  const tmdbIdValue = Number(cinematic?.moviedb_id);
  const trailerId = cinematic?.trailerStreams?.find((stream) => stream?.ytId)?.ytId;
  const posterUrl = imdbId
    ? `https://images.metahub.space/poster/medium/${imdbId}/img`
    : `https://archive.org/services/img/${encodeURIComponent(identifier)}`;
  const backdropUrl = imdbId
    ? `https://images.metahub.space/background/medium/${imdbId}/img`
    : posterUrl;
  const videoUrl = `https://archive.org/download/${encodeURIComponent(identifier)}/${String(video.name).split('/').map(encodeURIComponent).join('/')}`;
  const genres = Array.isArray(cinematic?.genres) && cinematic.genres.length ? cinematic.genres.slice(0, 6) : iaGenres;
  const cast = (Array.isArray(cinematic?.cast) ? cinematic.cast : [])
    .slice(0, 12)
    .map((name) => ({ name: cleanText(name, 120), character: '' }))
    .filter((member) => member.name);
  const ratingValue = Number(cinematic?.imdbRating);

  const input = {
    title,
    slug: '',
    tmdbId: Number.isInteger(tmdbIdValue) && tmdbIdValue > 0 ? tmdbIdValue : null,
    imdbId,
    overview: cleanText(cinematic?.description, 1600) || iaOverview,
    releaseDate: releaseYear,
    runtime: parseRuntimeText(cinematic?.runtime) || iaRuntime,
    genres,
    director: cleanText(Array.isArray(cinematic?.director) ? cinematic.director.join(', ') : cinematic?.director, 200) || iaDirector,
    cast,
    rating: Number.isFinite(ratingValue) && ratingValue > 0 ? Math.min(10, Number(ratingValue.toFixed(1))) : null,
    voteCount: null,
    posterUrl,
    backdropUrl,
    trailerUrl: trailerId ? `https://www.youtube.com/watch?v=${trailerId}` : '',
    videoUrl,
    videoType: 'mp4',
    subtitles: [],
    language: iaLanguage,
    certification: '',
    source: 'archive',
    sourceUrl: pageUrl,
    license: licenseLabel(licenseUrl),
    licenseUrl,
    featured: false,
    featuredOrder: 99,
    isTrending: false,
    isPopular: false,
    isTopRated: false,
  };

  return {
    input,
    keys: { title: input.title, year: input.releaseDate, imdbId: input.imdbId, sourceUrl: input.sourceUrl },
  };
}

async function runArchiveFeed({ limit }) {
  const index = loadExistingIndex();
  const data = await fetchJson(archiveSearchUrl(), 20000);
  const queue = (data?.response?.docs || [])
    .map((doc) => String(doc.identifier || ''))
    .filter(Boolean)
    .slice(0, 70);
  if (queue.length === 0) throw new Error('Internet Archive returned no film results.');

  const result = { staged: 0, skipped: 0, failed: 0, added: [], errors: [] };

  async function worker() {
    while (result.staged < limit && queue.length > 0) {
      const identifier = queue.shift();
      try {
        const built = await buildArchiveMovie(identifier, index);
        if (!built) {
          result.skipped++;
          continue;
        }
        if (result.staged >= limit) break;
        const sourceKey = `archive:${identifier}`;
        // Re-check right before staging so two workers cannot queue the same film.
        if (index.keys.has(sourceKey) || isDuplicate(index, built.keys)) {
          result.skipped++;
          continue;
        }
        const parsed = movieSchema.parse(built.input);
        stagePending(sourceKey, parsed);
        addToIndex(index, built.keys);
        index.keys.add(sourceKey);
        result.staged++;
        result.added.push(parsed.title);
      } catch (error) {
        result.failed++;
        if (result.errors.length < 5) {
          result.errors.push({ title: identifier, message: errorText(error) });
        }
      }
    }
  }

  await Promise.all(Array.from({ length: 3 }, worker));
  return result;
}

/* ---------------- TMDB job ---------------- */

const TMDB_FEED_LISTS = [
  ['trending_day', { isTrending: true }],
  ['now_playing', { isPopular: true }],
  ['upcoming', {}],
  ['trending', { isTrending: true }],
  ['popular', { isPopular: true }],
  ['top_rated', { isTopRated: true }],
];

async function runTmdbFeed({ limit }) {
  if (!tmdbConfigured()) {
    throw new TmdbError(
      'TMDB is not connected. Add TMDB_API_KEY or TMDB_ACCESS_TOKEN to your server environment.',
      503,
      'TMDB_NOT_CONFIGURED',
    );
  }

  const lists = await Promise.all(TMDB_FEED_LISTS.map(([kind]) => tmdbList(kind, 1)));
  const wanted = new Map();
  lists.forEach((items, index) => {
    const flags = TMDB_FEED_LISTS[index][1];
    for (const item of items) {
      if (!item?.tmdbId) continue;
      const current = wanted.get(item.tmdbId) || { tmdbId: item.tmdbId, title: item.title, flags: {} };
      Object.assign(current.flags, flags);
      wanted.set(item.tmdbId, current);
    }
  });

  const existingTmdb = new Set(
    db.prepare('SELECT tmdb_id FROM movies WHERE tmdb_id IS NOT NULL').all().map((row) => row.tmdb_id),
  );
  const existingImdb = new Set(
    db.prepare("SELECT imdb_id FROM movies WHERE imdb_id IS NOT NULL AND imdb_id != ''").all().map((row) => row.imdb_id),
  );
  const pendingTmdb = db.prepare("SELECT payload FROM pending_movies WHERE source = 'tmdb'").all();
  for (const row of pendingTmdb) {
    try {
      const item = JSON.parse(row.payload);
      if (item.tmdbId) existingTmdb.add(item.tmdbId);
      if (item.imdbId) existingImdb.add(item.imdbId);
    } catch {
      // Ignore damaged rows.
    }
  }

  const result = { staged: 0, skipped: 0, failed: 0, added: [], errors: [] };
  const queue = [...wanted.values()];

  async function worker() {
    while (result.staged < limit && queue.length > 0) {
      const task = queue.shift();
      if (existingTmdb.has(task.tmdbId)) {
        result.skipped++;
        continue;
      }
      try {
        const details = await tmdbMovieDetails(task.tmdbId);
        // Trailer-only titles need a real trailer to be useful. Skip titles with no video at all.
        if (!details.trailerUrl) {
          result.skipped++;
          continue;
        }
        if (details.imdbId && existingImdb.has(details.imdbId)) {
          result.skipped++;
          continue;
        }
        const parsed = movieSchema.parse(tmdbToInput(details, { flags: task.flags }));
        stagePending(`tmdb:${task.tmdbId}`, parsed);
        existingTmdb.add(task.tmdbId);
        if (details.imdbId) existingImdb.add(details.imdbId);
        result.staged++;
        result.added.push(parsed.title);
      } catch (error) {
        result.failed++;
        if (result.errors.length < 5) {
          result.errors.push({ title: task.title, message: errorText(error) });
        }
      }
    }
  }

  await Promise.all(Array.from({ length: 3 }, worker));
  return result;
}

/* ---------------- Status, scheduler and admin routes ---------------- */

function storedStatus() {
  const value = getSetting(STATUS_KEY, {});
  return value && typeof value === 'object' ? value : {};
}

function computeNextRun(lastRunAt, intervalHours) {
  if (!lastRunAt) return new Date().toISOString();
  return new Date(new Date(lastRunAt).getTime() + intervalHours * 3600 * 1000).toISOString();
}

export function getFeedStatus() {
  const stored = storedStatus();
  const interval = feedHours();
  const job = (name) => {
    const saved = { ...JOB_DEFAULTS, ...(stored[name] || {}) };
    return {
      ...saved,
      running: Boolean(running[name]),
      nextRunAt: computeNextRun(saved.lastRunAt, interval),
      ...(name === 'tmdb' ? { configured: tmdbConfigured() } : {}),
    };
  };
  return {
    enabled: process.env.AUTO_FEED !== 'false',
    intervalHours: interval,
    tmdbConfigured: tmdbConfigured(),
    pending: pendingCount(),
    archive: job('archive'),
    tmdb: job('tmdb'),
  };
}

function saveJobStatus(job, patch) {
  const stored = storedStatus();
  stored[job] = { ...JOB_DEFAULTS, ...(stored[job] || {}), ...patch };
  setSetting(STATUS_KEY, stored);
}

async function runJob(job) {
  if (running[job]) return null;
  running[job] = true;
  const started = Date.now();
  try {
    const result =
      job === 'archive'
        ? await runArchiveFeed({ limit: archiveLimit() })
        : await runTmdbFeed({ limit: tmdbLimit() });
    saveJobStatus(job, {
      lastRunAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      staged: result.staged,
      skipped: result.skipped,
      failed: result.failed,
      added: result.added.slice(0, 12),
      errors: result.errors.slice(0, 5),
      error: null,
    });
    console.log(`[auto-feed] ${job}: ${result.staged} waiting for approval, ${result.skipped} skipped, ${result.failed} failed`);
    return result;
  } catch (error) {
    const message = error instanceof TmdbError ? error.message : String(error?.message || 'Update failed');
    saveJobStatus(job, {
      lastRunAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      staged: 0,
      skipped: 0,
      failed: 0,
      added: [],
      errors: [],
      error: message,
    });
    console.error(`[auto-feed] ${job} failed: ${message}`);
    throw error;
  } finally {
    running[job] = false;
  }
}

function isDue(lastRunAt) {
  if (!lastRunAt) return true;
  const last = new Date(lastRunAt).getTime();
  if (!Number.isFinite(last)) return true;
  return Date.now() - last >= feedHours() * 3600 * 1000;
}

export async function checkDueFeeds() {
  if (process.env.AUTO_FEED === 'false') return;
  const status = getFeedStatus();
  const tasks = [];
  if (isDue(status.archive.lastRunAt) && !running.archive) {
    tasks.push(runJob('archive').catch((error) => console.error('[auto-feed] archive:', error?.message || error)));
  }
  if (tmdbConfigured() && isDue(status.tmdb.lastRunAt) && !running.tmdb) {
    tasks.push(runJob('tmdb').catch((error) => console.error('[auto-feed] tmdb:', error?.message || error)));
  }
  if (tasks.length > 0) await Promise.all(tasks);
}

export function startFeedScheduler() {
  if (process.env.AUTO_FEED === 'false') {
    console.log('[auto-feed] Automatic catalogue updates are disabled (AUTO_FEED=false).');
    return;
  }
  console.log(
    `[auto-feed] Daily catalogue updates enabled every ${feedHours()}h (Internet Archive${tmdbConfigured() ? ' + TMDB' : '; TMDB not connected yet'}).`,
  );
  const kick = () => {
    checkDueFeeds().catch((error) => console.error('[auto-feed]', error?.message || error));
  };
  // Give the server a moment to finish starting, then check for due jobs and re-check every 15 minutes.
  const kickoff = setTimeout(kick, 8000);
  const timer = setInterval(kick, 15 * 60 * 1000);
  kickoff.unref?.();
  timer.unref?.();
}

export const feedsRouter = express.Router();
feedsRouter.use(requireAdmin);

feedsRouter.get('/status', (req, res) => {
  res.json(getFeedStatus());
});

/* ---------------- Pending approvals ---------------- */

function presentPending(row) {
  let movie = null;
  try {
    movie = JSON.parse(row.payload);
  } catch {
    movie = null;
  }
  return {
    id: row.id,
    source: row.source,
    sourceKey: row.source_key,
    title: row.title,
    createdAt: row.created_at,
    movie,
  };
}

function approvePendingRow(row) {
  let payload;
  try {
    payload = movieSchema.parse(JSON.parse(row.payload));
  } catch {
    db.prepare('DELETE FROM pending_movies WHERE id = ?').run(row.id);
    return { status: 'invalid', message: 'This waiting entry was damaged and has been removed.' };
  }
  const index = loadExistingIndex({ includePending: false });
  if (
    isDuplicate(index, {
      title: payload.title,
      year: String(payload.releaseDate || '').slice(0, 4),
      imdbId: payload.imdbId || '',
      sourceUrl: payload.sourceUrl || '',
    })
  ) {
    db.prepare('DELETE FROM pending_movies WHERE id = ?').run(row.id);
    return { status: 'duplicate', message: 'This film is already in the catalogue. The waiting copy was removed.' };
  }
  const movie = insertMovieRecord(payload);
  db.prepare('DELETE FROM pending_movies WHERE id = ?').run(row.id);
  return { status: 'approved', movie: serializeMovie(movie) };
}

feedsRouter.get('/pending', (req, res) => {
  const rows = db.prepare('SELECT * FROM pending_movies ORDER BY id ASC').all();
  res.json({ items: rows.map(presentPending), total: rows.length });
});

feedsRouter.post('/pending/approve-all', (req, res) => {
  const rows = db.prepare('SELECT * FROM pending_movies ORDER BY id ASC').all();
  let approved = 0;
  let skipped = 0;
  for (const row of rows) {
    try {
      const result = approvePendingRow(row);
      if (result.status === 'approved') approved++;
      else skipped++;
    } catch (error) {
      console.error('[admin/feeds] approve-all:', error?.message || error);
      skipped++;
    }
  }
  res.json({ approved, skipped, pending: pendingCount() });
});

feedsRouter.post('/pending/:id/approve', (req, res) => {
  const row = db.prepare('SELECT * FROM pending_movies WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'This waiting film is no longer in the queue.' });
  try {
    const result = approvePendingRow(row);
    if (result.status === 'approved') return res.json({ movie: result.movie, pending: pendingCount() });
    if (result.status === 'duplicate') {
      return res.status(409).json({ error: result.message, code: 'ALREADY_EXISTS', pending: pendingCount() });
    }
    return res.status(400).json({ error: result.message, pending: pendingCount() });
  } catch (error) {
    console.error('[admin/feeds] approve:', error);
    res.status(500).json({ error: 'Could not add the film to the catalogue.' });
  }
});

feedsRouter.delete('/pending/:id', (req, res) => {
  const info = db.prepare('DELETE FROM pending_movies WHERE id = ?').run(Number(req.params.id));
  if (info.changes === 0) return res.status(404).json({ error: 'This waiting film is no longer in the queue.' });
  res.json({ ok: true, pending: pendingCount() });
});

feedsRouter.post('/run', async (req, res) => {
  const requested = req.body?.job === 'tmdb' || req.body?.job === 'archive' ? req.body.job : 'all';
  if (requested === 'tmdb' && !tmdbConfigured()) {
    return res.status(400).json({
      error: 'TMDB is not connected. Add TMDB_API_KEY or TMDB_ACCESS_TOKEN on the server first.',
      code: 'TMDB_NOT_CONFIGURED',
    });
  }
  try {
    if (requested === 'all') {
      const [archive, tmdb] = await Promise.all([
        runJob('archive'),
        tmdbConfigured() ? runJob('tmdb') : Promise.resolve(null),
      ]);
      return res.json({ archive, tmdb, status: getFeedStatus() });
    }
    const result = await runJob(requested);
    if (!result) return res.status(409).json({ error: 'This update is already running. Wait for it to finish.' });
    res.json({ [requested]: result, status: getFeedStatus() });
  } catch (error) {
    if (error instanceof TmdbError) return res.status(error.status).json({ error: error.message, code: error.code });
    console.error('[admin/feeds]', error);
    res.status(500).json({ error: error?.message || 'The update job failed.' });
  }
});
