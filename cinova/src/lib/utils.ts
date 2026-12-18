import type { Movie } from '../types';

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function getYear(date?: string | null): string {
  if (!date) return '';
  const match = String(date).match(/^(\d{4})/);
  return match ? match[1] : '';
}

export function formatDate(date?: string | null): string {
  if (!date) return 'Release date unknown';
  if (/^\d{4}$/.test(date)) return date;
  const parsed = new Date(`${date.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

export function formatShortDate(date?: string | null): string {
  if (!date) return '';
  if (/^\d{4}$/.test(date)) return date;
  const parsed = new Date(`${date.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatRuntime(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return '—';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  return mins ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const seconds = Math.floor(totalSeconds % 60);
  const minutes = Math.floor((totalSeconds / 60) % 60);
  const hours = Math.floor(totalSeconds / 3600);
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatCount(value?: number | null): string {
  if (!value) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  return String(value);
}

export function formatRating(rating?: number | null): string {
  return rating === null || rating === undefined ? 'NR' : Number(rating).toFixed(1);
}

export function getYouTubeId(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[\w-]{11}$/.test(id) ? id : null;
    }
    if (parsed.hostname.includes('youtube.com') || parsed.hostname.includes('youtube-nocookie.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[\w-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const id = parts[1];
      return id && /^[\w-]{11}$/.test(id) ? id : null;
    }
  } catch {
    return /^[\w-]{11}$/.test(url) ? url : null;
  }
  return null;
}

export function getInitials(name: string): string {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function progressPercent(seconds?: number, duration?: number): number {
  if (!seconds || !duration || duration <= 0) return 0;
  return Math.min(100, Math.max(0, (seconds / duration) * 100));
}

export function summaryLine(movie: Pick<Movie, 'releaseDate' | 'runtime' | 'genres'>): string {
  return [getYear(movie.releaseDate), formatRuntime(movie.runtime), movie.genres.slice(0, 2).join(' · ')]
    .filter(Boolean)
    .join('  •  ');
}

export function sourceLabel(source: string): string {
  if (source === 'tmdb') return 'TMDB';
  if (source === 'seed') return 'Licensed';
  if (source === 'archive') return 'Internet Archive';
  return 'Manual';
}

export function friendlyError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
