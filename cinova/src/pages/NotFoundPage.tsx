import { Link } from 'react-router-dom';
import { ArrowLeft, Clapperboard, Home } from 'lucide-react';
import { useDocumentMeta } from '../lib/hooks';

export default function NotFoundPage() {
  useDocumentMeta({ title: 'Page not found | CINOVA', description: 'This scene did not make the final cut.' });
  return (
    <div className="relative flex min-h-[82vh] items-center overflow-hidden pt-24">
      <img src="/images/seed/carnival-of-souls-backdrop.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/80 to-ink/60" aria-hidden="true" />
      <div className="container-cine relative z-10 py-16 text-center">
        <p className="eyebrow text-brand-soft">Error 404</p>
        <p className="font-display mt-2 text-[clamp(6rem,20vw,12rem)] leading-[0.8] text-white">404</p>
        <h1 className="font-display mt-4 text-[clamp(2rem,4.5vw,3.5rem)] leading-none text-white">This scene didn't make the final cut.</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-neutral-400">The page you are looking for has moved, been removed or never existed. The good films are still this way.</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to="/" className="btn btn-primary btn-lg"><Home size={18} aria-hidden="true" /> Back home</Link>
          <Link to="/movies" className="btn btn-ghost btn-lg"><Clapperboard size={18} aria-hidden="true" /> Browse films</Link>
          <button type="button" onClick={() => window.history.back()} className="btn btn-outline btn-lg"><ArrowLeft size={17} aria-hidden="true" /> Go back</button>
        </div>
      </div>
    </div>
  );
}
