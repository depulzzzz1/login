import { lazy, Suspense, type ReactNode, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ThemeToggle } from './ThemeToggle';
import { sanitizeDracoDecoderPath, sanitizeModelUrl } from './three/glbRigAdapter';
import type { CharacterMood } from './three/types';

const Character3D = lazy(() => import('./three/Character3D'));

interface AuthShellProps {
  mood: CharacterMood;
  lookX: number;
  lookY: number;
  mascotCaption?: string;
  title: string;
  subtitle: string;
  activeRoute: 'login' | 'register' | 'forgot-password' | 'reset-password' | 'verify-email';
  onNavigate: (path: string) => void;
  children: ReactNode;
  shakeKey?: number;
}

export function AuthShell({
  mood,
  lookX,
  lookY,
  mascotCaption,
  title,
  subtitle,
  activeRoute,
  onNavigate,
  children,
  shakeKey = 0,
}: AuthShellProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  // Form reveal & input stagger on route switch
  useLayoutEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = gsap.context(() => {
      if (prefersReduced || !contentRef.current) return;

      gsap.fromTo(
        contentRef.current,
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.38, ease: 'power3.out' },
      );

      const items = contentRef.current.querySelectorAll('.stagger-field');
      if (items.length > 0) {
        gsap.fromTo(
          items,
          { opacity: 0, y: 10 },
          {
            opacity: 1,
            y: 0,
            duration: 0.34,
            stagger: 0.045,
            ease: 'power2.out',
            delay: 0.05,
          },
        );
      }
    }, cardRef);

    return () => ctx.revert();
  }, [activeRoute]);

  // Error shake on failed submit
  useLayoutEffect(() => {
    if (shakeKey === 0) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !cardRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        cardRef.current,
        { x: 0 },
        {
          keyframes: [
            { x: -10, duration: 0.055 },
            { x: 10, duration: 0.055 },
            { x: -7, duration: 0.055 },
            { x: 7, duration: 0.055 },
            { x: -3, duration: 0.045 },
            { x: 0, duration: 0.07 },
          ],
          ease: 'power1.inOut',
        },
      );
    }, cardRef);

    return () => ctx.revert();
  }, [shakeKey]);

  return (
    <div className="lavender-backdrop min-h-screen flex flex-col">
      {/* Clean 3-zone top bar */}
      <header
        ref={headerRef}
        className="w-full max-w-[1160px] mx-auto flex items-center justify-between gap-8 px-6 py-5 sm:px-8"
      >
        <a
          href="/login"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/login');
          }}
          className="font-display text-xl font-bold tracking-tight text-[#231F36] whitespace-nowrap shrink-0"
        >
          Kiriya Auth
        </a>

        <nav className="hidden sm:flex items-center gap-7 text-sm font-medium text-[#665F80]">
          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/login');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#231F36] ${
              activeRoute === 'login' ? 'text-[#5840B5] underline underline-offset-8 decoration-2' : ''
            }`}
          >
            Sign in
          </a>
          <a
            href="/register"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/register');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#231F36] ${
              activeRoute === 'register' ? 'text-[#5840B5] underline underline-offset-8 decoration-2' : ''
            }`}
          >
            Create account
          </a>
          <a
            href="/forgot-password"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/forgot-password');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#231F36] ${
              activeRoute === 'forgot-password'
                ? 'text-[#5840B5] underline underline-offset-8 decoration-2'
                : ''
            }`}
          >
            Reset password
          </a>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => onNavigate(activeRoute === 'register' ? '/login' : '/register')}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#D4C9F2] bg-white/80 px-4 py-2 text-sm font-semibold text-[#3C2F6B] transition-colors hover:bg-white hover:border-[#B9A8EA] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {activeRoute === 'register' ? 'Sign in' : 'Register'}
          </button>
        </div>
      </header>

      {/* Main split showcase */}
      <main className="flex-1 w-full max-w-[1160px] mx-auto px-5 pb-12 pt-2 sm:px-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* 3D Mascot Showcase Column (no backdrop-filter over WebGL canvas) */}
          <section className="lg:col-span-5 flex flex-col items-center justify-center lg:py-4 order-1">
            <Suspense
              fallback={
                <div className="w-full max-w-[400px] h-[348px] sm:h-[428px] lg:h-[458px] flex flex-col items-center justify-center">
                  <div className="h-64 w-64 rounded-full bg-violet-200/55 blur-2xl animate-pulse" />
                  <p className="mt-3 text-sm font-medium text-[#7A7294]">Loading 3D character…</p>
                </div>
              }
            >
              <Character3D
                view={
                  activeRoute === 'reset-password' || activeRoute === 'verify-email'
                    ? 'forgot-password'
                    : activeRoute
                }
                mood={mood}
                lookX={lookX}
                lookY={lookY}
                caption={mascotCaption}
                compact={false}
                modelUrl={sanitizeModelUrl(import.meta.env.VITE_CHARACTER_MODEL_URL)}
                dracoDecoderPath={sanitizeDracoDecoderPath(import.meta.env.VITE_DRACO_DECODER_PATH)}
              />
            </Suspense>
            <div className="mt-4 hidden lg:block max-w-[320px] text-center">
              <p className="text-xs leading-relaxed text-[#7A7294] whitespace-nowrap">
                Accounts &amp; profiles synced in real time.
              </p>
            </div>
          </section>

          {/* Form Glass Card Column */}
          <section className="lg:col-span-7 flex justify-center lg:justify-end order-2">
            <div
              ref={cardRef}
              className="glass-surface w-full max-w-[500px] rounded-[28px] p-6 sm:p-10"
            >
              <div ref={contentRef}>
                <div className="mb-7">
                  <h1 className="text-[1.85rem] sm:text-[2.1rem] font-semibold tracking-tight text-[#231F36] leading-tight">
                    {title}
                  </h1>
                  <p className="mt-2 text-sm sm:text-[15px] text-[#665F80] leading-relaxed">
                    {subtitle}
                  </p>
                </div>

                {children}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
