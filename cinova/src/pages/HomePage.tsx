import { Link } from 'react-router-dom';
import { ArrowRight, Clapperboard, Play, Sparkles } from 'lucide-react';
import { HeroCarousel } from '../components/HeroCarousel';
import { MovieCarousel } from '../components/MovieCarousel';
import { ErrorState } from '../components/Common';
import { CarouselSkeleton, HeroSkeleton } from '../components/Skeleton';
import { useApi, useDocumentMeta } from '../lib/hooks';
import type { HomeData } from '../types';

const SECTION_COPY: Record<string, { subtitle: string; to: string }> = {
  trending: { subtitle: 'The films everyone is talking about this week.', to: '/movies?sort=trending' },
  popular: { subtitle: 'Audience favourites, ranked by ratings and watchlist saves.', to: '/movies?sort=popular' },
  recent: { subtitle: 'Fresh on CINOVA — new stories, restored classics and open cinema.', to: '/movies?sort=newest' },
  top_rated: { subtitle: 'The highest-scored films in the CINOVA collection.', to: '/movies?sort=rating' },
};

export default function HomePage() {
  const { data, loading, error, reload } = useApi<HomeData>('/home');
  useDocumentMeta({
    title: 'CINOVA — Your World of Cinema',
    description: 'Stream hand-picked, fully licensed films in stunning quality. Explore trending movies, top-rated classics and curated genre collections on CINOVA.',
    image: '/og-image.jpg',
  });

  if (loading) {
    return (
      <div aria-busy="true" aria-live="polite">
        <HeroSkeleton />
        <CarouselSkeleton />
        <CarouselSkeleton />
        <CarouselSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container-cine flex min-h-[80vh] flex-col justify-center pb-16 pt-32">
        <ErrorState
          title="The projector needs a moment"
          message={(error as Error)?.message || 'CINOVA could not load the homepage. Check your connection and try again.'}
          onRetry={reload}
        />
      </div>
    );
  }

  return (
    <div className="page-enter">
      <HeroCarousel movies={data.featured} />

      <div className="relative z-10 -mt-2">
        {data.continueWatching.length > 0 && (
          <MovieCarousel
            title="Continue Watching"
            subtitle="Pick up right where you left off."
            items={data.continueWatching}
            viewAllTo="/account?tab=history"
            viewAllLabel="Watch history"
            showProgress
            className="pt-5"
          />
        )}

        {data.sections.map((section, index) => {
          const copy = SECTION_COPY[section.key] || { subtitle: '', to: '/movies' };
          const node = (
            <MovieCarousel
              key={section.key}
              title={section.title}
              subtitle={copy.subtitle}
              items={section.items}
              viewAllTo={copy.to}
            />
          );
          if (index === 1) {
            return (
              <div key={`group-${section.key}`}>
                {node}
                <section className="container-cine py-7" aria-label="About the CINOVA collection">
                  <div className="relative overflow-hidden rounded-2xl border border-white/10">
                    <img src="/images/seed/charade-backdrop.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-[center_28%]" loading="lazy" />
                    <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/90 to-ink/35" aria-hidden="true" />
                    <div className="relative flex flex-col gap-6 px-6 py-10 sm:px-10 sm:py-12 lg:flex-row lg:items-end lg:justify-between lg:px-14 lg:py-16">
                      <div className="max-w-xl">
                        <p className="eyebrow mb-3 flex items-center gap-2 text-brand-soft"><Sparkles size={14} aria-hidden="true" /> The CINOVA edit</p>
                        <h2 className="font-display text-[clamp(2.4rem,4.6vw,4rem)] leading-[0.9] text-white">
                          Curated, not crowded.<br /><span className="text-gradient-red">Cinema worth your night.</span>
                        </h2>
                        <p className="mt-4 max-w-lg text-sm leading-relaxed text-neutral-300 sm:text-[0.95rem]">
                          Every title is hand-selected and properly licensed. No endless scrolling, no filler — just great films, restored and ready to play.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <Link to="/movies?streamable=1" className="btn btn-primary btn-lg">
                          <Play size={18} className="fill-current" aria-hidden="true" /> Start watching
                        </Link>
                        <Link to="/genres" className="btn btn-ghost btn-lg">
                          Browse genres <ArrowRight size={17} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            );
          }
          return node;
        })}

        {data.genreCollections.length > 0 && (
          <div className="container-cine pb-4 pt-11 sm:pt-14">
            <div className="mb-1 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <div className="mb-2 h-1 w-9 rounded-full bg-brand" aria-hidden="true" />
                <h2 className="section-title !text-[clamp(2.1rem,3.6vw,3.25rem)]">Browse by genre</h2>
                <p className="mt-2 max-w-xl text-sm text-neutral-400">Find your mood. From late-night horror to golden-age comedy and visionary science fiction.</p>
              </div>
              <Link to="/genres" className="group inline-flex w-fit items-center gap-2 text-sm font-bold text-neutral-200 transition hover:text-brand-soft">
                All genres <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {data.genreCollections.map((genre) => (
                <Link key={genre.slug} to={`/movies?genre=${genre.slug}`} className="chip">
                  <Clapperboard size={13} aria-hidden="true" /> {genre.name}
                </Link>
              ))}
            </div>
          </div>
        )}

        {data.genreCollections.map((collection) => (
          <MovieCarousel
            key={collection.slug}
            title={collection.name}
            subtitle={`Essential ${collection.name.toLowerCase()} films from the CINOVA collection.`}
            items={collection.items}
            viewAllTo={`/movies?genre=${collection.slug}`}
            viewAllLabel={`All ${collection.name}`}
          />
        ))}
      </div>
    </div>
  );
}
