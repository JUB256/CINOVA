export interface CastMember {
  name: string;
  character?: string;
  profileUrl?: string;
}

export interface SubtitleTrack {
  label: string;
  lang: string;
  url: string;
}

export interface WatchProgress {
  seconds: number;
  duration: number;
  completed: boolean;
  updatedAt: string | null;
}

export interface Movie {
  id: number;
  slug: string;
  tmdbId: number | null;
  imdbId: string | null;
  title: string;
  overview: string;
  releaseDate: string;
  runtime: number | null;
  genres: string[];
  director: string;
  cast: CastMember[];
  rating: number | null;
  voteCount: number | null;
  posterUrl: string;
  backdropUrl: string;
  trailerUrl: string | null;
  videoUrl: string;
  videoType: 'mp4' | 'hls';
  subtitles: SubtitleTrack[];
  language: string;
  certification: string;
  source: string;
  sourceUrl: string | null;
  license: string;
  licenseUrl: string | null;
  featured: boolean;
  featuredOrder: number;
  isTrending: boolean;
  isPopular: boolean;
  isTopRated: boolean;
  streamable: boolean;
  createdAt: string;
  updatedAt: string;
  inWatchlist?: boolean;
  progress?: WatchProgress;
}

export interface MovieDetail extends Movie {
  similar: Movie[];
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
  avatarColor: string;
  createdAt: string;
}

export interface HomeSection {
  key: string;
  title: string;
  items: Movie[];
}

export interface GenreCollection {
  name: string;
  slug: string;
  items: Movie[];
}

export interface HomeData {
  featured: Movie[];
  sections: HomeSection[];
  genreCollections: GenreCollection[];
  continueWatching: Movie[];
}

export interface Genre {
  id: number;
  name: string;
  slug: string;
  count: number;
  backdropUrl?: string;
  posterUrl?: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AppConfig {
  name: string;
  tagline: string;
  tmdb: { configured: boolean; authMode: string | null; language: string };
  demoAccounts: boolean;
  demo?: {
    user: { email: string; password: string };
    admin: { email: string; password: string };
  };
}

export interface AdminStats {
  stats: {
    movies: number;
    streamable: number;
    users: number;
    genres: number;
    watchlistSaves: number;
    featured: number;
    tmdbImports: number;
    viewsTracked: number;
    pendingMovies: number;
  };
  recentUsers: Array<{ id: number; name: string; email: string; role: string; avatarColor: string; createdAt: string }>;
  recentMovies: Array<{ id: number; title: string; slug: string; posterUrl: string; rating: number | null; createdAt: string; source: string }>;
  topMovies: Array<{ id: number; title: string; slug: string; posterUrl: string; saves: number; plays: number }>;
  genreCounts: Array<{ name: string; count: number }>;
  tmdb: { configured: boolean; authMode: string | null; language: string };
}

export interface AdminMovieInput {
  title: string;
  slug: string;
  tmdbId: number | null;
  imdbId: string;
  overview: string;
  releaseDate: string;
  runtime: number | null;
  genres: string[];
  director: string;
  cast: Array<{ name: string; character?: string; profileUrl?: string }>;
  rating: number | null;
  voteCount: number | null;
  posterUrl: string;
  backdropUrl: string;
  trailerUrl: string;
  videoUrl: string;
  videoType: 'mp4' | 'hls';
  subtitles: SubtitleTrack[];
  language: string;
  certification: string;
  source: 'manual' | 'tmdb' | 'seed' | 'archive';
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  featured: boolean;
  featuredOrder: number | null;
  isTrending: boolean;
  isPopular: boolean;
  isTopRated: boolean;
}

export interface AdminMovie extends Movie {}

export interface TmdbSearchItem {
  tmdbId: number;
  title: string;
  overview: string;
  releaseDate: string;
  rating: number | null;
  voteCount: number;
  posterUrl: string;
  backdropUrl: string;
}

export interface TvShow {
  tmdbId: number;
  title: string;
  overview: string;
  firstAirDate?: string;
  lastAirDate?: string;
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
  status?: string;
  genres?: string[];
  creators?: string[];
  cast?: CastMember[];
  rating: number | null;
  voteCount: number;
  posterUrl: string;
  backdropUrl: string;
  trailerUrl?: string | null;
  seasons?: Array<{ seasonNumber: number; name: string; episodeCount: number; airDate: string; posterUrl: string }>;
}
