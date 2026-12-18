import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Sparkles } from 'lucide-react';
import { Logo } from './Logo';

export function AuthLayout({
  image,
  eyebrow,
  quote,
  highlight,
  children,
}: {
  image: string;
  eyebrow: string;
  quote: string;
  highlight: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-screen bg-ink lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden lg:block">
        <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover object-center" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 to-ink/35" aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink/70 via-transparent to-ink/30" aria-hidden="true" />
        <div className="relative z-10 flex h-full flex-col justify-between p-10 xl:p-14">
          <Logo />
          <div className="max-w-xl">
            <p className="eyebrow mb-4 flex items-center gap-2 text-brand-soft"><Sparkles size={14} aria-hidden="true" /> {eyebrow}</p>
            <h1 className="font-display text-[clamp(3.3rem,5.2vw,5.4rem)] leading-[0.88] text-white">
              {quote} <span className="text-gradient-red">{highlight}</span>
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-neutral-300">
              Hand-picked films, beautifully presented. Build a watchlist, pick up where you left off and make every movie night feel like an occasion.
            </p>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-xs font-semibold text-neutral-300">
              <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-emerald-400" aria-hidden="true" /> Licensed streams</span>
              <span className="inline-flex items-center gap-2"><Sparkles size={15} className="text-brand-soft" aria-hidden="true" /> Curated collections</span>
              <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" /> Resume on any device</span>
            </div>
          </div>
          <p className="text-[0.68rem] text-neutral-500">CINOVA · Your World of Cinema.</p>
        </div>
      </aside>

      <main className="relative flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-12 xl:px-20">
        <div className="pointer-events-none absolute -right-32 top-0 h-96 w-96 rounded-full bg-brand/10 blur-3xl" aria-hidden="true" />
        <div className="relative flex items-center justify-between">
          <div className="lg:hidden"><Logo /></div>
          <Link to="/" className="ml-auto inline-flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-2 text-xs font-semibold text-neutral-300 transition hover:border-white/25 hover:text-white">
            <ArrowLeft size={14} aria-hidden="true" /> Back to films
          </Link>
        </div>
        <div className="relative flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[430px]">{children}</div>
        </div>
        <p className="relative text-center text-[0.68rem] text-neutral-600 lg:text-left">Protected by encrypted sessions and secure password hashing.</p>
      </main>
    </div>
  );
}
