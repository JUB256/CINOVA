import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bookmark, ChevronDown, Clapperboard, Home, LayoutDashboard, LogOut, Menu, Search, Settings, X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useEscape, useLockBody, useOnClickOutside } from '../lib/hooks';
import { cn, getInitials } from '../lib/utils';
import { Logo } from './Logo';
import { SearchOverlay } from './SearchOverlay';

const links = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/movies', label: 'Movies', icon: Clapperboard },
  { to: '/tv', label: 'TV Shows', icon: null },
  { to: '/genres', label: 'Genres', icon: null },
  { to: '/my-list', label: 'My List', icon: Bookmark },
];

export function Avatar({ name, color, size = 'md' }: { name: string; color: string; size?: 'sm' | 'md' | 'lg' }) {
  const dimensions = size === 'sm' ? 'h-8 w-8 text-[0.68rem]' : size === 'lg' ? 'h-16 w-16 text-xl' : 'h-9 w-9 text-xs';
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white shadow-inner ring-2 ring-white/15', dimensions)}
      style={{ background: `linear-gradient(140deg, ${color}, ${color}99)` }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}

export function Navbar() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const isHome = location.pathname === '/';

  useLockBody(mobileOpen);
  useEscape(() => setMobileOpen(false), mobileOpen);
  useOnClickOutside(profileRef, () => setProfileOpen(false), profileOpen);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if ((event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) || event.key === '/') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogout = async () => {
    await logout();
    setProfileOpen(false);
    setMobileOpen(false);
    toast.success('Signed out', 'See you again soon.');
    navigate('/');
  };

  const solid = scrolled || !isHome || mobileOpen;

  return (
    <>
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-50 transition-all duration-300',
          solid ? 'border-b border-white/8 bg-ink/92 shadow-[0_10px_40px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl' : 'border-b border-transparent bg-gradient-to-b from-black/80 via-black/35 to-transparent',
        )}
      >
        <div className="container-cine flex h-[68px] items-center justify-between gap-3 lg:h-[76px]">
          <div className="flex items-center gap-8 xl:gap-10">
            <Logo onClick={() => setMobileOpen(false)} />
            <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex xl:gap-8">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) => cn('link-underline py-1.5 text-[0.86rem] font-semibold text-neutral-300 transition-colors hover:text-white', isActive && 'text-white')}
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="group flex h-10 items-center gap-2.5 rounded-full border border-white/12 bg-white/6 pl-3.5 pr-2.5 text-sm text-neutral-300 backdrop-blur-md transition hover:border-white/25 hover:bg-white/10 hover:text-white md:w-56 md:justify-between xl:w-64"
              aria-label="Search CINOVA"
            >
              <span className="flex items-center gap-2">
                <Search size={17} aria-hidden="true" />
                <span className="hidden md:inline">Search titles…</span>
              </span>
              <kbd className="hidden rounded-md border border-white/15 bg-black/30 px-1.5 py-0.5 text-[0.62rem] font-semibold text-neutral-400 md:inline">Ctrl K</kbd>
            </button>

            {user ? (
              <div className="relative hidden md:block" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((value) => !value)}
                  className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-2.5 transition hover:border-white/25 hover:bg-white/10"
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  aria-label={`Account menu for ${user.name}`}
                >
                  <Avatar name={user.name} color={user.avatarColor} size="sm" />
                  <span className="hidden max-w-[92px] truncate text-xs font-bold text-white xl:inline">{user.name.split(' ')[0]}</span>
                  <ChevronDown size={14} className={cn('text-neutral-400 transition', profileOpen && 'rotate-180')} aria-hidden="true" />
                </button>
                {profileOpen && (
                  <div className="glass absolute right-0 top-[calc(100%+10px)] w-64 animate-[scale-in_.18s_ease_both] overflow-hidden rounded-xl p-1.5 shadow-2xl" role="menu">
                    <div className="border-b border-white/8 px-3 pb-3 pt-2">
                      <p className="truncate text-sm font-bold text-white">{user.name}</p>
                      <p className="mt-0.5 truncate text-xs text-neutral-400">{user.email}</p>
                      {user.role === 'admin' && <span className="mt-2 inline-flex rounded-md border border-brand/35 bg-brand/12 px-1.5 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-brand-soft">Administrator</span>}
                    </div>
                    <div className="py-1.5">
                      <Link to="/account" role="menuitem" className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-neutral-200 transition hover:bg-white/8 hover:text-white">
                        <Settings size={16} aria-hidden="true" /> Account settings
                      </Link>
                      <Link to="/my-list" role="menuitem" className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-neutral-200 transition hover:bg-white/8 hover:text-white">
                        <Bookmark size={16} aria-hidden="true" /> My list
                      </Link>
                      {user.role === 'admin' && (
                        <Link to="/admin" role="menuitem" className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-neutral-200 transition hover:bg-white/8 hover:text-white">
                          <LayoutDashboard size={16} aria-hidden="true" /> Admin dashboard
                        </Link>
                      )}
                    </div>
                    <div className="border-t border-white/8 pt-1.5">
                      <button type="button" role="menuitem" onClick={handleLogout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-neutral-300 transition hover:bg-brand/12 hover:text-white">
                        <LogOut size={16} aria-hidden="true" /> Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden items-center gap-1.5 md:flex">
                <Link to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} className="rounded-lg px-3 py-2 text-sm font-semibold text-neutral-200 transition hover:text-white">Sign in</Link>
                <Link to="/register" className="btn btn-primary btn-sm !px-4">Join CINOVA</Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((value) => !value)}
              className="btn btn-ghost btn-icon !h-10 !w-10 !rounded-full lg:hidden"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation"
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div id="mobile-navigation" className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-ink/98 pb-8 pt-[84px] backdrop-blur-2xl lg:hidden">
          <div className="container-cine flex flex-1 flex-col">
            <nav aria-label="Mobile" className="flex flex-col">
              {links.map((link, index) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={() => setMobileOpen(false)}
                  style={{ animationDelay: `${index * 45}ms` }}
                  className={({ isActive }) => cn(
                    'rise flex items-center justify-between border-b border-white/8 py-4 font-display text-[2rem] tracking-wide transition-colors',
                    isActive ? 'text-white' : 'text-neutral-400 hover:text-white',
                  )}
                >
                  {link.label}
                  <span className={cn('h-1.5 w-1.5 rounded-full bg-brand transition-opacity', location.pathname === link.to ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                </NavLink>
              ))}
            </nav>
            <div className="mt-8">
              {user ? (
                <div className="card-surface p-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={user.name} color={user.avatarColor} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{user.name}</p>
                      <p className="truncate text-xs text-neutral-400">{user.email}</p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Link to="/account" className="btn btn-ghost btn-sm" onClick={() => setMobileOpen(false)}><Settings size={15} /> Account</Link>
                    <Link to="/my-list" className="btn btn-ghost btn-sm" onClick={() => setMobileOpen(false)}><Bookmark size={15} /> My list</Link>
                    {user.role === 'admin' && <Link to="/admin" className="btn btn-ghost btn-sm col-span-2" onClick={() => setMobileOpen(false)}><LayoutDashboard size={15} /> Admin dashboard</Link>}
                  </div>
                  <button type="button" className="btn btn-outline btn-sm mt-3 w-full" onClick={handleLogout}><LogOut size={15} /> Sign out</button>
                </div>
              ) : (
                <div className="grid gap-2.5">
                  <Link to="/register" className="btn btn-primary btn-lg w-full" onClick={() => setMobileOpen(false)}>Join CINOVA</Link>
                  <Link to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} className="btn btn-outline btn-lg w-full" onClick={() => setMobileOpen(false)}>Sign in</Link>
                </div>
              )}
            </div>
            <p className="mt-auto pt-10 text-center text-xs text-neutral-600">CINOVA · Your World of Cinema.</p>
          </div>
        </div>
      )}

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
