import { Link } from 'react-router-dom';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FooterLogo } from './Logo';

export function Footer() {
  const { user } = useAuth();
  const year = new Date().getFullYear();
  return (
    <footer className="mt-20 border-t border-white/8 bg-[#060606]">
      <div className="container-cine grid gap-10 py-12 lg:grid-cols-[1.45fr_.7fr_.7fr_1.15fr] lg:gap-12 lg:py-16">
        <div>
          <FooterLogo />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-neutral-400">
            A premium home for timeless cinema. Hand-picked films, beautifully presented and ready to stream whenever the mood strikes.
          </p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/8 px-3 py-1.5 text-xs font-semibold text-emerald-300">
            <ShieldCheck size={14} aria-hidden="true" /> Licensed and public-domain streams only
          </div>
        </div>

        <div>
          <p className="eyebrow mb-4 text-neutral-500">Explore</p>
          <ul className="space-y-3 text-sm text-neutral-300">
            <li><Link to="/" className="transition hover:text-brand-soft">Home</Link></li>
            <li><Link to="/movies" className="transition hover:text-brand-soft">All movies</Link></li>
            <li><Link to="/movies?sort=trending" className="transition hover:text-brand-soft">Trending now</Link></li>
            <li><Link to="/movies?sort=top_rated" className="transition hover:text-brand-soft">Top rated</Link></li>
            <li><Link to="/genres" className="transition hover:text-brand-soft">Browse genres</Link></li>
            <li><Link to="/tv" className="transition hover:text-brand-soft">TV shows</Link></li>
          </ul>
        </div>

        <div>
          <p className="eyebrow mb-4 text-neutral-500">Your account</p>
          <ul className="space-y-3 text-sm text-neutral-300">
            {user ? (
              <>
                <li><Link to="/account" className="transition hover:text-brand-soft">Profile & settings</Link></li>
                <li><Link to="/my-list" className="transition hover:text-brand-soft">My list</Link></li>
                <li><Link to="/account?tab=history" className="transition hover:text-brand-soft">Watch history</Link></li>
                {user.role === 'admin' && <li><Link to="/admin" className="transition hover:text-brand-soft">Admin dashboard</Link></li>}
              </>
            ) : (
              <>
                <li><Link to="/login" className="transition hover:text-brand-soft">Sign in</Link></li>
                <li><Link to="/register" className="transition hover:text-brand-soft">Create an account</Link></li>
                <li><Link to="/my-list" className="transition hover:text-brand-soft">My list</Link></li>
              </>
            )}
          </ul>
        </div>

        <div>
          <p className="eyebrow mb-4 text-neutral-500">About the catalogue</p>
          <p className="text-xs leading-relaxed text-neutral-500">
            Starter films are public-domain or Creative Commons works, streamed from the Internet Archive and the Blender Foundation. Metadata and artwork come from Cinemeta.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-neutral-500">
            Additional metadata and artwork via TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.
          </p>
          <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer noopener" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-neutral-300 transition hover:text-brand-soft">
            themoviedb.org <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="border-t border-white/6">
        <div className="container-cine flex flex-col items-center justify-between gap-3 py-5 text-xs text-neutral-600 sm:flex-row">
          <p>© {year} CINOVA. Your World of Cinema.</p>
          <p>Built for film lovers. Streams are provided by their respective authorised hosts.</p>
        </div>
      </div>
    </footer>
  );
}
