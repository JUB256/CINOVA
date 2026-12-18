import { Link } from 'react-router-dom';
import { ArrowUpRight, Clapperboard, Film } from 'lucide-react';
import { ErrorState, EmptyState } from '../components/Common';
import { useApi, useDocumentMeta } from '../lib/hooks';
import type { Genre } from '../types';

export default function GenresPage() {
  const { data, loading, error, reload } = useApi<{ genres: Genre[] }>('/genres');
  useDocumentMeta({ title: 'Browse by genre | CINOVA', description: 'Explore CINOVA films by genre — horror, comedy, drama, science fiction and more.' });

  return (
    <div className="page-enter">
      <section className="relative overflow-hidden border-b border-white/8 pb-10 pt-[108px] sm:pb-12 sm:pt-[128px]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(229,9,36,0.2),transparent_55%)]" aria-hidden="true" />
        <div className="container-cine relative">
          <p className="eyebrow text-brand-soft">Genres & collections</p>
          <h1 className="font-display mt-3 text-[clamp(2.8rem,6.5vw,5rem)] leading-[0.9] text-white">Find your mood.</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-neutral-400 sm:text-[0.95rem]">
            From late-night chills to screwball comedy and visionary science fiction. Pick a lane and dive into the collection.
          </p>
          {data && data.genres.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {data.genres.slice(0, 12).map((genre) => (
                <Link key={genre.slug} to={`/movies?genre=${genre.slug}`} className="chip">
                  <Clapperboard size={13} aria-hidden="true" /> {genre.name} <span className="text-neutral-500">{genre.count}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="container-cine pb-16 pt-8">
        {loading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 9 }).map((_, index) => (
              <div key={index} className="skeleton aspect-[16/9] rounded-2xl" />
            ))}
          </div>
        )}

        {!loading && Boolean(error) && (
          <ErrorState title="Could not load genres" message={(error as Error).message || 'Please try again.'} onRetry={reload} />
        )}

        {!loading && !error && data && data.genres.length === 0 && (
          <EmptyState icon={Film} title="No genres yet" description="Genres appear here as soon as films are added to the catalogue." />
        )}

        {!loading && !error && data && data.genres.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {data.genres.map((genre, index) => (
              <Link
                key={genre.id}
                to={`/movies?genre=${genre.slug}`}
                className="group relative aspect-[16/10] overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-[0_18px_45px_-25px_rgba(0,0,0,0.9)] transition-all duration-300 hover:-translate-y-1 hover:border-brand/45 hover:shadow-[0_26px_55px_-25px_rgba(229,9,36,0.55)]"
                style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
              >
                {genre.backdropUrl && (
                  <img src={genre.backdropUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.06]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/15 transition-opacity group-hover:from-black/95" aria-hidden="true" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5 sm:p-6">
                  <div>
                    <p className="text-[0.66rem] font-bold uppercase tracking-[0.18em] text-brand-soft">{genre.count} {genre.count === 1 ? 'film' : 'films'}</p>
                    <h2 className="font-display mt-1 text-[2.2rem] leading-none text-white sm:text-[2.5rem]">{genre.name}</h2>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-md transition-all group-hover:border-brand group-hover:bg-brand">
                    <ArrowUpRight size={18} aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
