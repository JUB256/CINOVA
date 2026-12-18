import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clapperboard, Play, Star, Tv } from 'lucide-react';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorState, PageLoader, Spinner } from '../components/Common';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiGet } from '../lib/api';
import { useDocumentMeta } from '../lib/hooks';
import { formatDate, formatRating, getYear } from '../lib/utils';
import type { TvShow } from '../types';

interface TvRow {
  key: string;
  title: string;
  subtitle: string;
  items: TvShow[];
}

function TvCard({ show, onOpen }: { show: TvShow; onOpen: (show: TvShow) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(show)}
      className="group w-[158px] shrink-0 text-left sm:w-[184px] lg:w-[200px]"
      aria-label={`View details for ${show.title}`}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/8 bg-panel shadow-[0_14px_34px_-20px_rgba(0,0,0,0.9)] transition-all duration-300 group-hover:-translate-y-1.5 group-hover:border-brand/50 group-hover:shadow-[0_24px_55px_-22px_rgba(229,9,36,0.6)]">
        {show.posterUrl ? (
          <img src={show.posterUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.06]" />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-brand/25 via-panel to-black"><Tv size={34} className="text-white/50" aria-hidden="true" /></div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-black/20" aria-hidden="true" />
        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/65 px-1.5 py-1 text-[0.7rem] font-extrabold text-white backdrop-blur-md">
          <Star size={11} className="fill-[#f5c518] text-[#f5c518]" aria-hidden="true" /> {formatRating(show.rating)}
        </span>
        <span className="absolute bottom-3 left-3 flex h-9 w-9 translate-y-1 items-center justify-center rounded-full bg-brand text-white opacity-0 shadow-lg transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          <Play size={15} className="ml-0.5 fill-current" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2.5 truncate text-[0.92rem] font-bold text-neutral-100 transition group-hover:text-brand-soft">{show.title}</p>
      <p className="mt-1 text-[0.72rem] font-medium text-neutral-500">{getYear(show.firstAirDate) || 'Series'} · {show.voteCount ? 'TMDB rated' : 'Series'}</p>
    </button>
  );
}

export default function TvShowsPage() {
  const { config, user } = useAuth();
  const configured = Boolean(config?.tmdb.configured);
  const [rows, setRows] = useState<TvRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);
  const [selected, setSelected] = useState<TvShow | null>(null);
  const [showDetail, setShowDetail] = useState<TvShow | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  useDocumentMeta({ title: 'TV Shows | CINOVA', description: 'Discover trending, popular and top-rated series from TMDB on CINOVA.' });

  useEffect(() => {
    if (config === null) return;
    if (!configured) {
      setLoading(false);
      setRows([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const lists: Array<[string, string, string]> = [
      ['trending', 'Trending Series', 'What the world is watching right now.'],
      ['popular', 'Popular Series', 'The most-watched shows on TMDB this week.'],
      ['top_rated', 'Top Rated Series', 'Critically adored, audience approved.'],
    ];
    Promise.all(lists.map(([key]) => apiGet<{ items: TvShow[] }>(`/tv/${key}`, controller.signal)))
      .then((results) => {
        setRows(lists.map(([key, title, subtitle], index) => ({ key, title, subtitle, items: results[index].items })).filter((row) => row.items.length > 0));
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [configured, config, nonce]);

  const openShow = async (show: TvShow) => {
    setSelected(show);
    setShowDetail(null);
    setModalError('');
    setModalLoading(true);
    try {
      const data = await apiGet<{ show: TvShow }>(`/tv/show/${show.tmdbId}`);
      setShowDetail(data.show);
    } catch (err) {
      setModalError((err as Error).message || 'Could not load series details.');
    } finally {
      setModalLoading(false);
    }
  };

  const closeModal = () => {
    setSelected(null);
    setShowDetail(null);
    setModalError('');
  };

  if (config === null) return <div className="pt-24"><PageLoader /></div>;

  return (
    <div className="page-enter">
      <section className="relative overflow-hidden border-b border-white/8 pb-10 pt-[108px] sm:pb-12 sm:pt-[128px]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(229,9,36,0.18),transparent_55%)]" aria-hidden="true" />
        <div className="container-cine relative">
          <p className="eyebrow text-brand-soft">Series</p>
          <h1 className="font-display mt-3 text-[clamp(2.8rem,6.5vw,5rem)] leading-[0.9] text-white">Stories that keep going.</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-neutral-400 sm:text-[0.95rem]">
            CINOVA connects live to TMDB for series discovery. Browse what is trending, popular and top rated, then open a show for cast, seasons and trailers.
          </p>
          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/4 px-3 py-1.5 text-xs font-semibold text-neutral-300">
            <span className={`h-1.5 w-1.5 rounded-full ${configured ? 'bg-emerald-400' : 'bg-amber-400'}`} aria-hidden="true" />
            {configured ? 'TMDB connected · live series data' : 'TMDB not connected'}
          </div>
        </div>
      </section>

      <div className="container-cine pb-16 pt-8">
        {!configured && (
          <EmptyState
            icon={Tv}
            title="Series discovery is one key away"
            description="CINOVA does not invent shows. Add a free TMDB API key on the server (TMDB_API_KEY or TMDB_ACCESS_TOKEN) and restart. Series will appear here automatically — no fabricated listings, ever."
            action={
              <>
                <Link to="/movies" className="btn btn-primary">Browse films instead</Link>
                {user?.role === 'admin' && <Link to="/admin?tab=tmdb" className="btn btn-outline">Open TMDB settings</Link>}
              </>
            }
          />
        )}

        {configured && loading && <PageLoader label="Loading series from TMDB…" />}

        {configured && !loading && Boolean(error) && (
          <ErrorState
            title="Could not load series"
            message={(error as Error).message || 'TMDB did not respond. Please try again.'}
            onRetry={() => setNonce((value) => value + 1)}
          />
        )}

        {configured && !loading && !error && rows.length === 0 && (
          <EmptyState icon={Tv} title="No series found" description="TMDB returned no series for these lists right now. Try again in a moment." action={<button type="button" className="btn btn-primary" onClick={() => setNonce((value) => value + 1)}>Refresh</button>} />
        )}

        {configured && !loading && !error && rows.map((row) => (
          <section key={row.key} className="py-6" aria-label={row.title}>
            <div className="mb-4 flex items-end justify-between gap-4 sm:mb-5">
              <div>
                <div className="mb-2 h-1 w-9 rounded-full bg-brand" aria-hidden="true" />
                <h2 className="section-title">{row.title}</h2>
                <p className="mt-1.5 text-sm text-neutral-400">{row.subtitle}</p>
              </div>
              <span className="hidden items-center gap-1.5 text-xs font-semibold text-neutral-500 sm:inline-flex">Live from TMDB <ArrowRight size={14} aria-hidden="true" /></span>
            </div>
            <div className="no-scrollbar -mx-1 flex gap-3.5 overflow-x-auto px-1 pb-4 pt-1 sm:gap-4.5">
              {row.items.map((show) => <TvCard key={`${row.key}-${show.tmdbId}`} show={show} onOpen={openShow} />)}
            </div>
          </section>
        ))}
      </div>

      <Modal open={Boolean(selected)} onClose={closeModal} title={selected?.title || 'Series'} eyebrow="Series details" size="lg">
        {modalLoading && <div className="flex min-h-[280px] items-center justify-center"><Spinner className="text-white" /><span className="ml-2 text-sm text-neutral-400">Loading details…</span></div>}
        {!modalLoading && modalError && (
          <div className="p-6 text-center">
            <p className="text-sm text-neutral-300">{modalError}</p>
            <button type="button" className="btn btn-outline btn-sm mt-4" onClick={() => selected && openShow(selected)}>Try again</button>
          </div>
        )}
        {!modalLoading && !modalError && showDetail && (
          <div>
            <div className="relative h-48 overflow-hidden sm:h-60">
              {showDetail.backdropUrl && <img src={showDetail.backdropUrl} alt="" className="h-full w-full object-cover" />}
              <div className="absolute inset-0 bg-gradient-to-t from-[#131313] via-[#131313]/30 to-transparent" aria-hidden="true" />
            </div>
            <div className="p-5 pt-0 sm:p-6 sm:pt-0">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-semibold text-neutral-300">
                <span className="inline-flex items-center gap-1.5 text-white"><Star size={15} className="fill-[#f5c518] text-[#f5c518]" aria-hidden="true" /> {formatRating(showDetail.rating)}</span>
                <span>{getYear(showDetail.firstAirDate) || '—'}</span>
                {showDetail.numberOfSeasons ? <span>{showDetail.numberOfSeasons} {showDetail.numberOfSeasons === 1 ? 'season' : 'seasons'}</span> : null}
                {showDetail.numberOfEpisodes ? <span>{showDetail.numberOfEpisodes} episodes</span> : null}
                {showDetail.status && <span>{showDetail.status}</span>}
              </div>
              {showDetail.genres && showDetail.genres.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {showDetail.genres.map((genre) => <span key={genre} className="chip !cursor-default">{genre}</span>)}
                </div>
              )}
              {showDetail.overview && <p className="mt-4 text-sm leading-relaxed text-neutral-200">{showDetail.overview}</p>}
              {showDetail.creators && showDetail.creators.length > 0 && (
                <p className="mt-4 text-xs text-neutral-400"><span className="font-bold text-neutral-200">Created by:</span> {showDetail.creators.join(', ')}</p>
              )}
              {showDetail.cast && showDetail.cast.length > 0 && (
                <div className="mt-4">
                  <p className="eyebrow mb-2 text-neutral-500">Cast</p>
                  <div className="flex flex-wrap gap-2">
                    {showDetail.cast.slice(0, 8).map((member, index) => (
                      <span key={`${member.name}-${index}`} className="rounded-lg border border-white/8 bg-white/4 px-2.5 py-1.5 text-xs font-semibold text-neutral-200">
                        {member.name}{member.character ? <span className="font-normal text-neutral-500"> · {member.character}</span> : null}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {showDetail.seasons && showDetail.seasons.length > 0 && (
                <div className="mt-5">
                  <p className="eyebrow mb-2 text-neutral-500">Seasons</p>
                  <div className="flex flex-wrap gap-2">
                    {showDetail.seasons.map((season) => (
                      <span key={season.seasonNumber} className="rounded-lg border border-white/8 bg-white/4 px-2.5 py-1.5 text-xs text-neutral-300">
                        <span className="font-bold text-white">{season.name}</span> · {season.episodeCount} eps{season.airDate ? ` · ${formatDate(season.airDate)}` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {showDetail.trailerUrl && (
                <div className="mt-6 flex flex-wrap gap-3">
                  <a href={showDetail.trailerUrl} target="_blank" rel="noreferrer noopener" className="btn btn-primary"><Play size={16} className="fill-current" aria-hidden="true" /> Watch trailer</a>
                  <Link to="/movies" className="btn btn-outline"><Clapperboard size={16} aria-hidden="true" /> Browse films</Link>
                </div>
              )}
              <p className="mt-5 text-[0.7rem] leading-relaxed text-neutral-500">Series metadata and artwork via TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Series streaming is not part of the CINOVA film catalogue.</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
