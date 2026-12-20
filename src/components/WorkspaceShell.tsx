import { type ReactNode, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { LogOut } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface WorkspaceShellProps {
  activePath: '/dashboard' | '/profile' | '/profile?tab=security' | '/settings';
  onNavigate: (path: string) => void;
  children: ReactNode;
}

export function WorkspaceShell({ activePath, onNavigate, children }: WorkspaceShellProps) {
  const { logout } = useAuth();
  const mainRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !mainRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        mainRef.current,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' },
      );
    }, mainRef);

    return () => ctx.revert();
  }, [activePath]);

  const handleLogout = async () => {
    await logout();
    onNavigate('/login');
  };

  return (
    <div className="lavender-backdrop min-h-screen flex flex-col">
      <header className="w-full max-w-[1160px] mx-auto flex items-center justify-between gap-8 px-5 sm:px-8 py-5 border-b border-[#E4DCF5]">
        <a
          href="/dashboard"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/dashboard');
          }}
          className="font-display text-xl font-bold tracking-tight text-[#231F36] whitespace-nowrap shrink-0"
        >
          Kiriya Auth
        </a>

        <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium text-[#665F80]">
          <a
            href="/dashboard"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/dashboard');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#231F36] ${
              activePath === '/dashboard'
                ? 'text-[#5840B5] underline underline-offset-8 decoration-2'
                : ''
            }`}
          >
            Dashboard
          </a>
          <a
            href="/profile"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/profile');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#231F36] ${
              activePath === '/profile'
                ? 'text-[#5840B5] underline underline-offset-8 decoration-2'
                : ''
            }`}
          >
            Profile
          </a>
          <a
            href="/profile?tab=security"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/profile?tab=security');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#231F36] ${
              activePath === '/profile?tab=security'
                ? 'text-[#5840B5] underline underline-offset-8 decoration-2'
                : ''
            }`}
          >
            Security
          </a>
          <a
            href="/settings"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/settings');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#231F36] ${
              activePath === '/settings'
                ? 'text-[#5840B5] underline underline-offset-8 decoration-2'
                : ''
            }`}
          >
            Settings
          </a>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#D4C9F2] bg-white/80 px-4 py-2 text-sm font-semibold text-[#3C2F6B] transition-colors hover:bg-white hover:border-[#B9A8EA] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <main ref={mainRef} className="flex-1 w-full max-w-[1160px] mx-auto px-5 sm:px-8 py-8 sm:py-10">
        {children}
      </main>
    </div>
  );
}
