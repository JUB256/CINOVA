import { getSetting, serializeMovie } from './db.js';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMG_BASE = 'https://image.tmdb.org/t/p';
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

export class TmdbError extends Error {
  constructor(message, status = 502, code = 'TMDB_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function tmdbConfigured() {
  return Boolean(process.env.TMDB_ACCESS_TOKEN || process.env.TMDB_API_KEY);
}

export function tmdbStatus() {
  return {
    configured: tmdbConfigured(),
    authMode: process.env.TMDB_ACCESS_TOKEN ? 'bearer' : process.env.TMDB_API_KEY ? 'api_key' : null,
    language: process.env.TMDB_LANGUAGE || 'en-US',
  };
}

async function tmdbFetch(path, params = {}) {
  if (!tmdbConfigured()) {
    throw new TmdbError(
      'TMDB is not connected. Add TMDB_API_KEY or TMDB_ACCESS_TOKEN to your server environment.',
      503,
      'TMDB_NOT_CONFIGURED',
    );
  }
  const url = new URL(TMDB_BASE + path);
  url.searchParams.set('language', process.env.TMDB_LANGUAGE || 'en-US');
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  const headers = { Accept: 'application/json' };
  if (process.env.TMDB_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.TMDB_ACCESS_TOKEN}`;
  else url.searchParams.set('api_key', process.env.TMDB_API_KEY);

  const cacheKey = url.toString();
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.value;

  let response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  } catch (error) {
    throw new TmdbError('TMDB could not be reached. Check the server connection and try again.', 504, 'TMDB_UNREACHABLE');
  }
  if (!response.ok) {
    if (response.status === 401) {
      throw new TmdbError('TMDB rejected the server credentials. Check TMDB_API_KEY or TMDB_ACCESS_TOKEN.', 502, 'TMDB_AUTH');
    }
    if (response.status === 404) {
      throw new TmdbError('This title was not found on TMDB.', 404, 'TMDB_NOT_FOUND');
    }
    if (response.status === 429) {
      throw new TmdbError('TMDB rate limit reached. Wait a moment and try again.', 429, 'TMDB_RATE_LIMIT');
    }
    throw new TmdbError(`TMDB request failed (status ${response.status}).`, 502, 'TMDB_ERROR');
  }
  const value = await response.json();
  if (cache.size > 300) cache.clear();
  cache.set(cacheKey, { value, expires: Date.now() + CACHE_TTL });
  return value;
}

function image(path, size) {
  return path ? `${IMG_BASE}/${size}${path}` : '';
}

function pickTrailer(videos = []) {
  const youtube = videos.filter((video) => video.site === 'YouTube');
  const trailer =
    youtube.find((video) => video.type === 'Trailer' && video.official) ||
    youtube.find((video) => video.type === 'Trailer') ||
    youtube.find((video) => video.type === 'Teaser') ||
    youtube[0];
  return trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null;
}

function pickCertification(releaseDates = [], country = 'US') {
  const entry =
    releaseDates.results?.find((item) => item.iso_3166_1 === country) ||
    releaseDates.results?.find((item) => item.iso_3166_1 === 'GB');
  const certifications = (entry?.release_dates || []).map((item) => item.certification).filter(Boolean);
  return certifications[0] || '';
}

export function normalizeTmdbMovie(details) {
  const crew = details.credits?.crew || [];
  const directors = crew.filter((person) => person.job === 'Director').map((person) => person.name);
  const cast = (details.credits?.cast || []).slice(0, 12).map((person) => ({
    name: person.name,
    character: person.character || '',
    profileUrl: image(person.profile_path, 'w185'),
  }));
  return {
    tmdbId: details.id,
    imdbId: details.imdb_id || '',
    title: details.title || details.original_title || '',
    overview: details.overview || '',
    releaseDate: details.release_date || '',
    runtime: details.runtime || null,
    genres: (details.genres || []).map((genre) => genre.name),
    director: directors.join(', '),
    cast,
    rating: details.vote_average ? Number(details.vote_average.toFixed(1)) : null,
    voteCount: details.vote_count || 0,
    posterUrl: image(details.poster_path, 'w780'),
    backdropUrl: image(details.backdrop_path, 'w1280') || image(details.poster_path, 'w780'),
    trailerUrl: pickTrailer(details.videos?.results),
    language: (details.spoken_languages?.[0]?.english_name || details.original_language || '').toUpperCase(),
    certification: pickCertification(details.release_dates),
    source: 'tmdb',
    sourceUrl: `https://www.themoviedb.org/movie/${details.id}`,
    license: '',
    licenseUrl: null,
  };
}

export function normalizeTmdbShow(details) {
  const creators = details.created_by?.map((person) => person.name) || [];
  const cast = (details.credits?.cast || []).slice(0, 10).map((person) => ({
    name: person.name,
    character: person.character || '',
    profileUrl: image(person.profile_path, 'w185'),
  }));
  return {
    tmdbId: details.id,
    title: details.name || '',
    overview: details.overview || '',
    firstAirDate: details.first_air_date || '',
    lastAirDate: details.last_air_date || '',
    numberOfSeasons: details.number_of_seasons || 0,
    numberOfEpisodes: details.number_of_episodes || 0,
    status: details.status || '',
    genres: (details.genres || []).map((genre) => genre.name),
    creators,
    cast,
    rating: details.vote_average ? Number(details.vote_average.toFixed(1)) : null,
    voteCount: details.vote_count || 0,
    posterUrl: image(details.poster_path, 'w500'),
    backdropUrl: image(details.backdrop_path, 'w1280') || image(details.poster_path, 'w780'),
    trailerUrl: pickTrailer(details.videos?.results),
    seasons: (details.seasons || []).slice(0, 12).map((season) => ({
      seasonNumber: season.season_number,
      name: season.name,
      episodeCount: season.episode_count,
      airDate: season.air_date,
      posterUrl: image(season.poster_path, 'w342'),
    })),
  };
}

export async function tmdbSearchMovies(query, page = 1) {
  const data = await tmdbFetch('/search/movie', { query, page, include_adult: false });
  return {
    page: data.page,
    totalPages: Math.min(data.total_pages || 0, 500),
    totalResults: data.total_results || 0,
    results: (data.results || []).map((movie) => ({
      tmdbId: movie.id,
      title: movie.title,
      overview: movie.overview || '',
      releaseDate: movie.release_date || '',
      rating: movie.vote_average ? Number(movie.vote_average.toFixed(1)) : null,
      voteCount: movie.vote_count || 0,
      posterUrl: image(movie.poster_path, 'w342'),
      backdropUrl: image(movie.backdrop_path, 'w780') || image(movie.poster_path, 'w500'),
    })),
  };
}

export async function tmdbMovieDetails(tmdbId) {
  const details = await tmdbFetch(`/movie/${Number(tmdbId)}`, {
    append_to_response: 'credits,videos,release_dates,external_ids',
  });
  return normalizeTmdbMovie(details);
}

export async function tmdbList(kind, page = 1) {
  const paths = {
    trending: '/trending/movie/week',
    trending_day: '/trending/movie/day',
    popular: '/movie/popular',
    top_rated: '/movie/top_rated',
    now_playing: '/movie/now_playing',
    upcoming: '/movie/upcoming',
  };
  if (!paths[kind]) throw new TmdbError('Unknown TMDB list.', 400, 'BAD_REQUEST');
  const data = await tmdbFetch(paths[kind], { page });
  return (data.results || []).map((movie) => ({
    tmdbId: movie.id,
    title: movie.title,
    overview: movie.overview || '',
    releaseDate: movie.release_date || '',
    rating: movie.vote_average ? Number(movie.vote_average.toFixed(1)) : null,
    voteCount: movie.vote_count || 0,
    posterUrl: image(movie.poster_path, 'w342'),
    backdropUrl: image(movie.backdrop_path, 'w780') || image(movie.poster_path, 'w500'),
  }));
}

export async function tmdbTvList(kind, page = 1) {
  const paths = {
    trending: '/trending/tv/week',
    popular: '/tv/popular',
    top_rated: '/tv/top_rated',
    on_the_air: '/tv/on_the_air',
  };
  if (!paths[kind]) throw new TmdbError('Unknown TMDB list.', 400, 'BAD_REQUEST');
  const data = await tmdbFetch(paths[kind], { page });
  return (data.results || []).map((show) => ({
    tmdbId: show.id,
    title: show.name,
    overview: show.overview || '',
    firstAirDate: show.first_air_date || '',
    rating: show.vote_average ? Number(show.vote_average.toFixed(1)) : null,
    voteCount: show.vote_count || 0,
    posterUrl: image(show.poster_path, 'w500'),
    backdropUrl: image(show.backdrop_path, 'w1280') || image(show.poster_path, 'w780'),
  }));
}

export async function tmdbTvDetails(tmdbId) {
  const details = await tmdbFetch(`/tv/${Number(tmdbId)}`, {
    append_to_response: 'credits,videos',
  });
  return normalizeTmdbShow(details);
}

export function getStoredTmdbIdForMovie(row) {
  return row?.tmdb_id || getSetting('tmdb_id_' + row?.slug, null);
}

export function decorateMovie(movie) {
  return serializeMovie(movie);
}
