import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Check, Image as ImageIcon, Loader2, Pencil, Plus, Search, Trash2, Upload, X,
} from 'lucide-react';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { EmptyState, ErrorState, Spinner } from '../../components/Common';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost, apiUpload } from '../../lib/api';
import { useApi, useDebouncedValue } from '../../lib/hooks';
import { cn, formatRating, formatRuntime, formatShortDate, getYear, sourceLabel, summaryLine } from '../../lib/utils';
import type { AdminMovie, AdminMovieInput, Genre, SubtitleTrack } from '../../types';

const SOURCE_OPTIONS: Array<{ value: AdminMovieInput['source']; label: string }> = [
  { value: 'manual', label: 'Manual entry' },
  { value: 'tmdb', label: 'TMDB import' },
  { value: 'seed', label: 'Licensed starter catalogue' },
  { value: 'archive', label: 'Internet Archive (auto update)' },
];

function emptyMovie(): AdminMovieInput {
  return {
    title: '', slug: '', tmdbId: null, imdbId: '', overview: '', releaseDate: '', runtime: null, genres: [],
    director: '', cast: [], rating: null, voteCount: null, posterUrl: '', backdropUrl: '', trailerUrl: '',
    videoUrl: '', videoType: 'mp4', subtitles: [], language: 'English', certification: '', source: 'manual',
    sourceUrl: '', license: '', licenseUrl: '', featured: false, featuredOrder: null, isTrending: false,
    isPopular: false, isTopRated: false,
  };
}

function movieToInput(movie: AdminMovie): AdminMovieInput {
  return {
    title: movie.title, slug: movie.slug, tmdbId: movie.tmdbId, imdbId: movie.imdbId || '', overview: movie.overview,
    releaseDate: movie.releaseDate || '', runtime: movie.runtime, genres: movie.genres, director: movie.director || '',
    cast: movie.cast, rating: movie.rating, voteCount: movie.voteCount, posterUrl: movie.posterUrl || '',
    backdropUrl: movie.backdropUrl || '', trailerUrl: movie.trailerUrl || '', videoUrl: movie.videoUrl || '',
    videoType: movie.videoType || 'mp4', subtitles: movie.subtitles || [], language: movie.language || '',
    certification: movie.certification || '', source: (movie.source as AdminMovieInput['source']) || 'manual',
    sourceUrl: movie.sourceUrl || '', license: movie.license || '', licenseUrl: movie.licenseUrl || '',
    featured: movie.featured, featuredOrder: movie.featured ? movie.featuredOrder : null,
    isTrending: movie.isTrending, isPopular: movie.isPopular, isTopRated: movie.isTopRated,
  };
}

function castToText(cast: AdminMovie['cast']): string {
  return (cast || []).map((member) => (member.character ? `${member.name} | ${member.character}` : member.name)).join('\n');
}

function parseCastText(text: string): Array<{ name: string; character?: string }> {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, ...rest] = line.split('|').map((part) => part.trim());
      return { name, character: rest.join(' | ') || '' };
    })
    .filter((member) => member.name);
}

function Field({ label, hint, error, children, className = '' }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="field-label">{label}</span>
      {children}
      {hint && !error && <span className="mt-1.5 block text-[0.7rem] leading-relaxed text-neutral-500">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs font-medium text-brand-soft">{error}</span>}
    </label>
  );
}

function CheckCard({ checked, onChange, label, description }: { checked: boolean; onChange: (value: boolean) => void; label: string; description: string }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition', checked ? 'border-brand/50 bg-brand/8' : 'border-white/10 bg-white/3 hover:border-white/20')}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#e50924]" />
      <span>
        <span className="block text-sm font-bold text-white">{label}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-neutral-500">{description}</span>
      </span>
    </label>
  );
}

function MovieEditor({ movie, onClose, onSaved }: { movie: AdminMovie | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const { data: genreData } = useApi<{ genres: Genre[] }>('/admin/genres');
  const [form, setForm] = useState<AdminMovieInput>(() => (movie ? movieToInput(movie) : emptyMovie()));
  const [castText, setCastText] = useState(() => (movie ? castToText(movie.cast) : ''));
  const [genreInput, setGenreInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<'poster' | 'backdrop' | null>(null);
  const posterInput = useRef<HTMLInputElement>(null);
  const backdropInput = useRef<HTMLInputElement>(null);

  const set = <K extends keyof AdminMovieInput>(key: K, value: AdminMovieInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const allGenres = [...new Set([...(genreData?.genres || []).map((genre) => genre.name), ...form.genres])].sort((a, b) => a.localeCompare(b));

  const toggleGenre = (name: string) => {
    setForm((current) => {
      if (current.genres.includes(name)) return { ...current, genres: current.genres.filter((genre) => genre !== name) };
      if (current.genres.length >= 12) { toast.info('Up to 12 genres per film'); return current; }
      return { ...current, genres: [...current.genres, name] };
    });
  };

  const addGenre = () => {
    const name = genreInput.trim().slice(0, 40);
    if (name.length < 2) return;
    if (form.genres.length >= 12) { toast.info('Up to 12 genres per film'); return; }
    setForm((current) => (current.genres.some((genre) => genre.toLowerCase() === name.toLowerCase()) ? current : { ...current, genres: [...current.genres, name] }));
    setGenreInput('');
  };

  const updateSubtitle = (index: number, patch: Partial<SubtitleTrack>) => {
    setForm((current) => ({ ...current, subtitles: current.subtitles.map((track, i) => (i === index ? { ...track, ...patch } : track)) }));
  };

  const uploadImage = async (kind: 'poster' | 'backdrop', file: File | undefined) => {
    if (!file || uploading) return;
    if (!file.type.startsWith('image/')) { toast.error('Choose an image file', 'JPG, PNG, WebP or GIF up to 8 MB.'); return; }
    setUploading(kind);
    try {
      const data = await apiUpload(file);
      set(kind === 'poster' ? 'posterUrl' : 'backdropUrl', data.url);
      toast.success(`${kind === 'poster' ? 'Poster' : 'Backdrop'} uploaded`, 'Remember to save the film.');
    } catch (error) {
      toast.error('Upload failed', (error as Error).message);
    } finally {
      setUploading(null);
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    const localErrors: Record<string, string> = {};
    if (!form.title.trim()) localErrors.title = 'Title is required.';
    if (form.releaseDate && !/^(\d{4})(-\d{2}-\d{2})?$/.test(form.releaseDate)) localErrors.releaseDate = 'Use YYYY or YYYY-MM-DD.';
    if (form.videoUrl && !/^https?:\/\/.+/i.test(form.videoUrl) && !form.videoUrl.startsWith('/')) localErrors.videoUrl = 'Enter a full https:// video URL or an uploaded path.';
    setErrors(localErrors);
    if (Object.keys(localErrors).length) return;
    setSaving(true);
    const payload: AdminMovieInput = {
      ...form,
      title: form.title.trim(),
      slug: form.slug.trim(),
      cast: parseCastText(castText),
      subtitles: form.subtitles
        .filter((track) => track.url.trim() && track.label.trim())
        .map((track) => ({ label: track.label.trim(), lang: (track.lang || 'en').trim().toLowerCase().slice(0, 12), url: track.url.trim() })),
      featuredOrder: form.featured ? (form.featuredOrder ?? 50) : null,
    };
    try {
      let saved: { movie: AdminMovie };
      if (movie) saved = await apiPatch<{ movie: AdminMovie }>(`/admin/movies/${movie.id}`, payload);
      else saved = await apiPost<{ movie: AdminMovie }>('/admin/movies', payload);
      toast.success(movie ? 'Film updated' : 'Film added', `${saved.movie.title} is in the catalogue.`);
      onSaved();
      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
        if (error.fields) setErrors(error.fields);
      } else setFormError('Could not save this film. Try again.');
      window.setTimeout(() => document.querySelector('[role="dialog"] .overflow-y-auto')?.scrollTo({ top: 0, behavior: 'smooth' }), 20);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={movie ? `Edit ${movie.title}` : 'Add a movie'} eyebrow={movie ? 'Film editor' : 'New catalogue entry'} size="full">
      <form onSubmit={save} noValidate>
        <div className="space-y-7 p-5 sm:p-6">
          {formError && <div className="rounded-xl border border-brand/35 bg-brand/10 px-4 py-3 text-sm text-red-200" role="alert">{formError}</div>}

          <section aria-label="Basic information">
            <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-brand-soft">Basic information</h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Title *" error={errors.title} className="sm:col-span-2">
                <input type="text" value={form.title} onChange={(event) => set('title', event.target.value)} className={`field ${errors.title ? '!border-brand' : ''}`} placeholder="e.g. His Girl Friday" maxLength={160} required />
              </Field>
              <Field label="Slug" hint="Leave blank to generate it from the title." error={errors.slug}>
                <input type="text" value={form.slug} onChange={(event) => set('slug', event.target.value)} className="field" placeholder="his-girl-friday" maxLength={90} />
              </Field>
              <Field label="Overview / synopsis" className="sm:col-span-2 lg:col-span-3">
                <textarea value={form.overview} onChange={(event) => set('overview', event.target.value)} className="field" rows={4} placeholder="What is this film about?" maxLength={6000} />
              </Field>
              <Field label="Release date" hint="YYYY-MM-DD, or just YYYY if the day is unknown." error={errors.releaseDate}>
                <input type="text" value={form.releaseDate} onChange={(event) => set('releaseDate', event.target.value)} className={`field ${errors.releaseDate ? '!border-brand' : ''}`} placeholder="1940-01-11" />
              </Field>
              <Field label="Runtime (minutes)">
                <input type="number" min={0} max={2000} value={form.runtime ?? ''} onChange={(event) => set('runtime', event.target.value === '' ? null : Number(event.target.value))} className="field" placeholder="92" />
              </Field>
              <Field label="Language">
                <input type="text" value={form.language} onChange={(event) => set('language', event.target.value)} className="field" placeholder="English" maxLength={60} />
              </Field>
              <Field label="Certification">
                <input type="text" value={form.certification} onChange={(event) => set('certification', event.target.value)} className="field" placeholder="PG, R, 12A…" maxLength={20} />
              </Field>
              <Field label="IMDb / audience rating" hint="0 to 10, shown to one decimal place.">
                <input type="number" min={0} max={10} step={0.1} value={form.rating ?? ''} onChange={(event) => set('rating', event.target.value === '' ? null : Number(event.target.value))} className="field" placeholder="7.8" />
              </Field>
              <Field label="Vote count">
                <input type="number" min={0} value={form.voteCount ?? ''} onChange={(event) => set('voteCount', event.target.value === '' ? null : Number(event.target.value))} className="field" placeholder="69167" />
              </Field>
              <Field label="TMDB ID">
                <input type="number" min={1} value={form.tmdbId ?? ''} onChange={(event) => set('tmdbId', event.target.value === '' ? null : Number(event.target.value))} className="field" placeholder="3085" />
              </Field>
              <Field label="IMDb ID">
                <input type="text" value={form.imdbId} onChange={(event) => set('imdbId', event.target.value)} className="field" placeholder="tt0032599" maxLength={24} />
              </Field>
            </div>
          </section>

          <section aria-label="Classification and credits">
            <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-brand-soft">Classification & credits</h3>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="lg:col-span-2">
                <p className="field-label">Genres <span className="font-normal normal-case tracking-normal text-neutral-500">({form.genres.length}/12 selected)</span></p>
                <div className="flex flex-wrap gap-2">
                  {allGenres.map((name) => {
                    const active = form.genres.includes(name);
                    return (
                      <button key={name} type="button" onClick={() => toggleGenre(name)} aria-pressed={active} className={cn('chip', active && 'chip-active')}>
                        {active && <Check size={13} aria-hidden="true" />} {name}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex max-w-md gap-2">
                  <input type="text" value={genreInput} onChange={(event) => setGenreInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addGenre(); } }} className="field !min-h-[2.4rem] !py-1.5 !text-sm" placeholder="Create a new genre…" maxLength={40} aria-label="Create a new genre" />
                  <button type="button" onClick={addGenre} disabled={genreInput.trim().length < 2} className="btn btn-outline btn-sm"><Plus size={14} aria-hidden="true" /> Add</button>
                </div>
              </div>
              <Field label="Director(s)" hint="Separate multiple directors with commas.">
                <input type="text" value={form.director} onChange={(event) => set('director', event.target.value)} className="field" placeholder="Howard Hawks" maxLength={200} />
              </Field>
              <Field label="Cast" hint="One person per line. Optionally add a character after a pipe: Cary Grant | Walter Burns">
                <textarea value={castText} onChange={(event) => setCastText(event.target.value)} className="field !min-h-[7rem] !text-sm" rows={4} placeholder={'Cary Grant | Walter Burns\nRosalind Russell | Hildy Johnson'} />
              </Field>
              <Field label="Source">
                <select value={form.source} onChange={(event) => set('source', event.target.value as AdminMovieInput['source'])} className="field">
                  {SOURCE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </Field>
              <Field label="Source page URL" hint="Where the metadata or film listing came from.">
                <input type="url" value={form.sourceUrl} onChange={(event) => set('sourceUrl', event.target.value)} className="field" placeholder="https://archive.org/details/…" maxLength={900} />
              </Field>
              <Field label="Licence name" hint="Shown on the film page, e.g. Public domain or CC BY 3.0.">
                <input type="text" value={form.license} onChange={(event) => set('license', event.target.value)} className="field" placeholder="Public domain" maxLength={200} />
              </Field>
              <Field label="Licence URL">
                <input type="url" value={form.licenseUrl} onChange={(event) => set('licenseUrl', event.target.value)} className="field" placeholder="https://creativecommons.org/…" maxLength={900} />
              </Field>
            </div>
          </section>

          <section aria-label="Artwork">
            <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-brand-soft">Artwork</h3>
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-white/8 bg-white/3 p-4">
                <div className="flex items-start gap-4">
                  <div className="flex aspect-[2/3] w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/8 bg-panel">
                    {form.posterUrl ? <img src={form.posterUrl} alt="Poster preview" className="h-full w-full object-cover" /> : <ImageIcon size={22} className="text-neutral-600" aria-hidden="true" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">Movie poster</p>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-500">Portrait image, recommended 600 × 900 px (2:3).</p>
                    <input ref={posterInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => { uploadImage('poster', event.target.files?.[0]); event.target.value = ''; }} aria-label="Upload poster image" />
                    <button type="button" onClick={() => posterInput.current?.click()} disabled={uploading !== null} className="btn btn-outline btn-sm mt-3">
                      {uploading === 'poster' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Upload size={14} aria-hidden="true" />} {uploading === 'poster' ? 'Uploading…' : 'Upload poster'}
                    </button>
                  </div>
                </div>
                <Field label="Poster URL" className="mt-4" hint="Paste an https:// image URL or upload a file.">
                  <input type="text" value={form.posterUrl} onChange={(event) => set('posterUrl', event.target.value)} className="field !text-xs" placeholder="/images/seed/poster.jpg or https://…" maxLength={900} />
                </Field>
              </div>
              <div className="rounded-xl border border-white/8 bg-white/3 p-4">
                <div className="aspect-video w-full overflow-hidden rounded-lg border border-white/8 bg-panel">
                  {form.backdropUrl ? <img src={form.backdropUrl} alt="Backdrop preview" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center gap-2 text-xs text-neutral-600"><ImageIcon size={18} aria-hidden="true" /> No backdrop yet</div>}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-white">Backdrop artwork</p>
                    <p className="text-xs text-neutral-500">Wide image, recommended 1600 × 900 px (16:9).</p>
                  </div>
                  <input ref={backdropInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(event) => { uploadImage('backdrop', event.target.files?.[0]); event.target.value = ''; }} aria-label="Upload backdrop image" />
                  <button type="button" onClick={() => backdropInput.current?.click()} disabled={uploading !== null} className="btn btn-outline btn-sm">
                    {uploading === 'backdrop' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Upload size={14} aria-hidden="true" />} {uploading === 'backdrop' ? 'Uploading…' : 'Upload backdrop'}
                  </button>
                </div>
                <Field label="Backdrop URL" className="mt-3" hint="Falls back to the poster if left empty.">
                  <input type="text" value={form.backdropUrl} onChange={(event) => set('backdropUrl', event.target.value)} className="field !text-xs" placeholder="/images/seed/backdrop.jpg or https://…" maxLength={900} />
                </Field>
              </div>
            </div>
          </section>

          <section aria-label="Playback">
            <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-brand-soft">Playback</h3>
            <div className="grid gap-4 lg:grid-cols-[1fr_170px]">
              <Field label="Authorised video URL" error={errors.videoUrl} hint="Use only video you own or are licensed to distribute: a direct MP4, or an HLS .m3u8 manifest from your delivery provider. Leave empty to list the film as trailer-only.">
                <input type="text" value={form.videoUrl} onChange={(event) => set('videoUrl', event.target.value)} className={`field ${errors.videoUrl ? '!border-brand' : ''}`} placeholder="https://…/film.mp4 or https://…/master.m3u8" maxLength={900} />
              </Field>
              <Field label="Video type">
                <select value={form.videoType} onChange={(event) => set('videoType', event.target.value as 'mp4' | 'hls')} className="field">
                  <option value="mp4">MP4 (progressive)</option>
                  <option value="hls">HLS (.m3u8)</option>
                </select>
              </Field>
              <Field label="Trailer URL" hint="YouTube links play inside CINOVA. Other URLs open in a new tab." className="lg:col-span-2">
                <input type="url" value={form.trailerUrl} onChange={(event) => set('trailerUrl', event.target.value)} className="field" placeholder="https://www.youtube.com/watch?v=…" maxLength={900} />
              </Field>
            </div>

            <div className="mt-4 rounded-xl border border-white/8 bg-white/3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-white">Subtitles</p>
                  <p className="mt-0.5 text-xs text-neutral-500">WebVTT (.vtt) files. Each track appears in the player's CC menu.</p>
                </div>
                <button type="button" onClick={() => set('subtitles', [...form.subtitles, { label: '', lang: 'en', url: '' }])} disabled={form.subtitles.length >= 12} className="btn btn-outline btn-sm"><Plus size={14} aria-hidden="true" /> Add subtitle</button>
              </div>
              {form.subtitles.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-white/10 px-3 py-4 text-center text-xs text-neutral-500">No subtitle tracks attached.</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {form.subtitles.map((track, index) => (
                    <div key={index} className="grid gap-2 sm:grid-cols-[1fr_84px_1.4fr_auto]">
                      <input type="text" value={track.label} onChange={(event) => updateSubtitle(index, { label: event.target.value })} className="field !min-h-[2.3rem] !py-1.5 !text-xs" placeholder="Label, e.g. English" aria-label={`Subtitle ${index + 1} label`} />
                      <input type="text" value={track.lang} onChange={(event) => updateSubtitle(index, { lang: event.target.value })} className="field !min-h-[2.3rem] !py-1.5 !text-xs" placeholder="en" maxLength={12} aria-label={`Subtitle ${index + 1} language code`} />
                      <input type="text" value={track.url} onChange={(event) => updateSubtitle(index, { url: event.target.value })} className="field !min-h-[2.3rem] !py-1.5 !text-xs" placeholder="/subtitles/english.vtt or https://…" aria-label={`Subtitle ${index + 1} URL`} />
                      <button type="button" onClick={() => set('subtitles', form.subtitles.filter((_, i) => i !== index))} className="btn btn-ghost btn-icon btn-sm !h-[2.3rem] !w-[2.3rem]" aria-label={`Remove subtitle ${index + 1}`}><X size={14} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section aria-label="Homepage placement">
            <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-brand-soft">Homepage placement</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <CheckCard checked={form.featured} onChange={(value) => set('featured', value)} label="Hero carousel" description="Feature this film in the large homepage hero." />
              <CheckCard checked={form.isTrending} onChange={(value) => set('isTrending', value)} label="Trending Now" description="Show in the Trending Now carousel." />
              <CheckCard checked={form.isPopular} onChange={(value) => set('isPopular', value)} label="Popular Movies" description="Show in the Popular Movies carousel." />
              <CheckCard checked={form.isTopRated} onChange={(value) => set('isTopRated', value)} label="Top Rated" description="Show in the Top Rated Movies carousel." />
            </div>
            {form.featured && (
              <Field label="Hero order" hint="Lower numbers appear first in the hero. 1–6 is typical." className="mt-3 max-w-[200px]">
                <input type="number" min={1} max={999} value={form.featuredOrder ?? 50} onChange={(event) => set('featuredOrder', event.target.value === '' ? null : Number(event.target.value))} className="field" />
              </Field>
            )}
          </section>
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t border-white/10 bg-[#131313]/96 px-5 py-4 backdrop-blur-xl sm:px-6">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-outline">Cancel</button>
          <button type="submit" disabled={saving} className="btn btn-primary !min-w-[150px]">
            {saving ? <><Spinner label="Saving film" /> Saving…</> : movie ? 'Save changes' : 'Add film'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function MoviesAdmin({ onChanged, onGoToTab }: { onChanged: () => void; onGoToTab: (tab: string) => void }) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query.trim(), 280);
  const [items, setItems] = useState<AdminMovie[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);
  const [editing, setEditing] = useState<AdminMovie | null | 'new'>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminMovie | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    apiGet<{ items: AdminMovie[]; total: number }>(`/admin/movies?limit=60&q=${encodeURIComponent(debounced)}`, controller.signal)
      .then((data) => { setItems(data.items); setTotal(data.total); })
      .catch((err) => { if ((err as Error).name !== 'AbortError') setError(err); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [debounced, nonce]);

  const refresh = () => { setNonce((value) => value + 1); onChanged(); };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiDelete(`/admin/movies/${deleteTarget.id}`);
      toast.success('Film deleted', `${deleteTarget.title} was removed from the catalogue.`);
      setDeleteTarget(null);
      refresh();
    } catch (err) {
      toast.error('Could not delete film', (err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-white">Film library</h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-400">Add, edit and remove films, upload artwork, attach authorised video URLs and choose where each title appears on the homepage.</p>
        </div>
        <button type="button" onClick={() => setEditing('new')} className="btn btn-primary w-fit"><Plus size={16} aria-hidden="true" /> Add movie</button>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search films by title, cast or director…" className="field !min-h-[2.6rem] !pl-10 !text-sm" aria-label="Search the film library" />
        </div>
        <p className="text-xs font-semibold text-neutral-500">{loading ? 'Loading…' : `${total} ${total === 1 ? 'film' : 'films'}${debounced ? ` matching “${debounced}”` : ' in the catalogue'}`}</p>
      </div>

      {loading && <div className="space-y-2.5">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="skeleton h-[104px] rounded-xl" />)}</div>}

      {!loading && Boolean(error) && <ErrorState title="Could not load the film library" message={(error as Error).message || 'Please try again.'} onRetry={() => setNonce((value) => value + 1)} />}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          icon={Search}
          title={debounced ? 'No films match that search' : 'Your film library is empty'}
          description={debounced ? `No catalogue entries match “${debounced}”. Try a different title or clear the search.` : 'Add a film manually or import real metadata from TMDB.'}
          action={debounced ? <button type="button" className="btn btn-outline" onClick={() => setQuery('')}>Clear search</button> : <><button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>Add a movie</button><button type="button" className="btn btn-outline" onClick={() => onGoToTab('tmdb')}>Import from TMDB</button></>}
        />
      )}

      {!loading && !error && items.length > 0 && (
        <div className="space-y-2.5">
          {items.map((movie) => (
            <article key={movie.id} className="flex flex-col gap-4 rounded-xl border border-white/8 bg-white/3 p-3.5 transition hover:border-white/16 sm:flex-row sm:items-center">
              <div className="h-[98px] w-[66px] shrink-0 self-start overflow-hidden rounded-lg border border-white/8 bg-panel sm:self-center">
                {movie.posterUrl ? <img src={movie.posterUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-sm font-extrabold text-white sm:text-base">{movie.title}</h3>
                  <span className="text-xs font-semibold text-neutral-400">{getYear(movie.releaseDate) || '—'}{movie.runtime ? ` · ${formatRuntime(movie.runtime)}` : ''}</span>
                  <span className="text-xs font-bold text-amber-300">★ {formatRating(movie.rating)}</span>
                </div>
                <p className="mt-1 truncate text-xs text-neutral-500">{movie.genres.join(' · ') || 'No genres'} · {summaryLine(movie).split('  •  ')[2] || '—'}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className={cn('rounded-md border px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider', movie.streamable ? 'border-emerald-400/25 bg-emerald-400/8 text-emerald-300' : 'border-amber-300/25 bg-amber-300/8 text-amber-200')}>
                    {movie.streamable ? (movie.videoType === 'hls' ? 'HLS stream' : 'MP4 stream') : 'Trailer only'}
                  </span>
                  {movie.featured && <span className="rounded-md border border-brand/35 bg-brand/12 px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-brand-soft">Hero #{movie.featuredOrder}</span>}
                  {movie.isTrending && <span className="rounded-md border border-white/12 bg-white/5 px-2 py-0.5 text-[0.62rem] font-bold text-neutral-300">Trending</span>}
                  {movie.isPopular && <span className="rounded-md border border-white/12 bg-white/5 px-2 py-0.5 text-[0.62rem] font-bold text-neutral-300">Popular</span>}
                  {movie.isTopRated && <span className="rounded-md border border-white/12 bg-white/5 px-2 py-0.5 text-[0.62rem] font-bold text-neutral-300">Top rated</span>}
                  <span className="rounded-md border border-white/8 bg-transparent px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-neutral-500">{sourceLabel(movie.source)}</span>
                </div>
                <p className="mt-2 text-[0.68rem] text-neutral-600">Added {formatShortDate((movie.createdAt || '').slice(0, 10))} · {movie.subtitles.length} subtitle {movie.subtitles.length === 1 ? 'track' : 'tracks'} · ID {movie.id}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-stretch lg:flex-row">
                <button type="button" onClick={() => setEditing(movie)} className="btn btn-outline btn-sm flex-1"><Pencil size={14} aria-hidden="true" /> Edit</button>
                <button type="button" onClick={() => setDeleteTarget(movie)} className="btn btn-danger btn-sm flex-1"><Trash2 size={14} aria-hidden="true" /> Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing !== null && (
        <MovieEditor
          key={editing === 'new' ? 'new' : editing.id}
          movie={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={refresh}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this film?"
        message={deleteTarget ? `“${deleteTarget.title}” will be removed from the catalogue, watchlists and watch history. This cannot be undone.` : ''}
        confirmLabel="Delete film"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
