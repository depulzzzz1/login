import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { DEFAULT_AVATAR_PATH } from '../lib/validation';

export type MascotMood =
  | 'idle'
  | 'watching'
  | 'password'
  | 'peek'
  | 'loading'
  | 'error'
  | 'success'
  | 'welcome';

interface ChibiMascotProps {
  mood: MascotMood;
  lookX?: number;
  lookY?: number;
  caption?: string;
  compact?: boolean;
  followPointer?: boolean;
}

const DEFAULT_CAPTIONS: Record<MascotMood, string> = {
  idle: 'Ready whenever you are.',
  watching: 'Checking those details.',
  password: 'Eyes covered. Not peeking.',
  peek: 'Just one quick peek.',
  loading: 'Verifying your session.',
  error: 'Wait—that did not match.',
  success: 'Welcome in!',
  welcome: 'Glad to see you back.',
};

export function ChibiMascot({
  mood,
  lookX = 0,
  lookY = 0,
  caption,
  compact = false,
  followPointer = true,
}: ChibiMascotProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const headTiltRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const leftHandRef = useRef<HTMLDivElement>(null);
  const rightHandRef = useRef<HTMLDivElement>(null);
  const errorGlyphRef = useRef<SVGSVGElement>(null);
  const successStarsRef = useRef<HTMLDivElement>(null);
  const blushRef = useRef<HTMLDivElement>(null);
  const ambientStarsRef = useRef<HTMLDivElement>(null);
  const gazeQuickRef = useRef<{
    x: gsap.QuickToFunc;
    y: gsap.QuickToFunc;
    rotY: gsap.QuickToFunc;
    rotX: gsap.QuickToFunc;
    rotZ: gsap.QuickToFunc;
  } | null>(null);
  const moodRef = useRef<MascotMood>(mood);
  moodRef.current = mood;

  // Entrance & continuous idle float
  useLayoutEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = gsap.context(() => {
      if (prefersReduced) {
        gsap.set(floatRef.current, { opacity: 1, y: 0, scale: 1 });
        return;
      }

      gsap.fromTo(
        floatRef.current,
        { opacity: 0, y: 26, scale: 0.92 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.78,
          ease: 'back.out(1.45)',
        },
      );

      gsap.to(floatRef.current, {
        y: -8,
        rotation: 0.65,
        duration: 2.9,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        delay: 0.75,
      });

      gsap.to(shadowRef.current, {
        scaleX: 0.88,
        opacity: 0.55,
        duration: 2.9,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        delay: 0.75,
      });

      if (headTiltRef.current) {
        gazeQuickRef.current = {
          x: gsap.quickTo(headTiltRef.current, 'x', { duration: 0.35, ease: 'power2.out' }),
          y: gsap.quickTo(headTiltRef.current, 'y', { duration: 0.35, ease: 'power2.out' }),
          rotY: gsap.quickTo(headTiltRef.current, 'rotationY', { duration: 0.35, ease: 'power2.out' }),
          rotX: gsap.quickTo(headTiltRef.current, 'rotationX', { duration: 0.35, ease: 'power2.out' }),
          rotZ: gsap.quickTo(headTiltRef.current, 'rotation', { duration: 0.35, ease: 'power2.out' }),
        };
      }

      if (ambientStarsRef.current) {
        const stars = ambientStarsRef.current.querySelectorAll('.ambient-star');
        stars.forEach((star, idx) => {
          gsap.to(star, {
            y: idx % 2 === 0 ? -9 : 7,
            opacity: idx % 2 === 0 ? 0.9 : 0.45,
            scale: idx % 2 === 0 ? 1.12 : 0.88,
            duration: 2.4 + idx * 0.45,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          });
        });
      }
    }, rootRef);

    return () => {
      gazeQuickRef.current = null;
      ctx.revert();
    };
  }, []);

  // Input-focus gaze tilt tracking
  useLayoutEffect(() => {
    const quick = gazeQuickRef.current;
    if (!quick) return;
    const clampedX = Math.max(-1, Math.min(1, lookX));
    const clampedY = Math.max(-1, Math.min(1, lookY));
    const intensity = mood === 'password' ? 0.25 : 1;

    quick.x(clampedX * 8 * intensity);
    quick.y(clampedY * 4 * intensity);
    quick.rotY(clampedX * 10 * intensity);
    quick.rotX(-clampedY * 6 * intensity);
    quick.rotZ(clampedX * 1.6 * intensity);
  }, [lookX, lookY, mood]);

  // Subtle pointer-following idle animation when no input is focused
  useLayoutEffect(() => {
    if (!followPointer || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const handlePointerMove = (event: PointerEvent) => {
      if (moodRef.current !== 'idle' && moodRef.current !== 'welcome') return;
      const quick = gazeQuickRef.current;
      const container = rootRef.current;
      if (!quick || !container) return;

      const rect = container.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (event.clientX - centerX) / (window.innerWidth * 0.45)));
      const dy = Math.max(-1, Math.min(1, (event.clientY - centerY) / (window.innerHeight * 0.45)));

      quick.x(dx * 6.5);
      quick.y(dy * 3.5);
      quick.rotY(dx * 8.5);
      quick.rotX(-dy * 5);
      quick.rotZ(dx * 1.2);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [followPointer]);

  // Mood reactions: hands covering eyes, peek, error shake, success hop, loading sway
  useLayoutEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = gsap.context(() => {
      const leftHand = leftHandRef.current;
      const rightHand = rightHandRef.current;
      const errorGlyph = errorGlyphRef.current;
      const successStars = successStarsRef.current;
      const blush = blushRef.current;

      if (mood === 'password') {
        gsap.to(leftHand, {
          y: 0,
          x: 0,
          rotation: 0,
          opacity: 1,
          duration: prefersReduced ? 0.01 : 0.36,
          ease: 'back.out(1.5)',
        });
        gsap.to(rightHand, {
          y: 0,
          x: 0,
          rotation: 0,
          opacity: 1,
          duration: prefersReduced ? 0.01 : 0.36,
          ease: 'back.out(1.5)',
        });
        gsap.to(blush, { opacity: 0.72, duration: 0.28 });
      } else if (mood === 'peek') {
        gsap.to(leftHand, {
          y: 0,
          x: -2,
          rotation: -4,
          opacity: 1,
          duration: prefersReduced ? 0.01 : 0.3,
          ease: 'power2.out',
        });
        gsap.to(rightHand, {
          y: 44,
          x: 10,
          rotation: 14,
          opacity: 0.98,
          duration: prefersReduced ? 0.01 : 0.32,
          ease: 'back.out(1.3)',
        });
        gsap.to(blush, { opacity: 0.45, duration: 0.24 });
      } else {
        gsap.to([leftHand, rightHand], {
          y: 220,
          opacity: 0,
          rotation: 0,
          duration: prefersReduced ? 0.01 : 0.28,
          ease: 'power2.in',
        });
        gsap.to(blush, {
          opacity: mood === 'success' || mood === 'welcome' ? 0.85 : 0.12,
          duration: 0.3,
        });
      }

      if (mood === 'error') {
        if (!prefersReduced && headTiltRef.current) {
          gsap.fromTo(
            headTiltRef.current,
            { x: 0 },
            {
              keyframes: [
                { x: -11, duration: 0.06 },
                { x: 11, duration: 0.06 },
                { x: -8, duration: 0.06 },
                { x: 8, duration: 0.06 },
                { x: -4, duration: 0.05 },
                { x: 0, duration: 0.08 },
              ],
              ease: 'power1.inOut',
            },
          );
        }
        gsap.fromTo(
          errorGlyph,
          { opacity: 0, scale: 0.4, rotation: -12 },
          {
            opacity: 1,
            scale: 1,
            rotation: 0,
            duration: 0.28,
            ease: 'back.out(2)',
          },
        );
      } else {
        gsap.to(errorGlyph, { opacity: 0, scale: 0.6, duration: 0.2 });
      }

      if (mood === 'success' || mood === 'welcome') {
        if (!prefersReduced && headTiltRef.current) {
          gsap.fromTo(
            headTiltRef.current,
            { y: 0, scale: 1 },
            {
              keyframes: [
                { y: -15, scale: 1.035, duration: 0.22, ease: 'power2.out' },
                { y: 0, scale: 1, duration: 0.32, ease: 'bounce.out' },
              ],
            },
          );
        }
        if (successStars) {
          const nodes = successStars.querySelectorAll('.spark-burst');
          gsap.fromTo(
            nodes,
            { opacity: 0, scale: 0.3, y: 12 },
            {
              opacity: 1,
              scale: 1,
              y: -14,
              duration: 0.55,
              stagger: 0.07,
              ease: 'back.out(1.8)',
            },
          );
        }
      } else if (successStars) {
        gsap.to(successStars.querySelectorAll('.spark-burst'), {
          opacity: 0,
          scale: 0.5,
          duration: 0.2,
        });
      }

      if (mood === 'loading' && !prefersReduced && headTiltRef.current) {
        const sway = gsap.to(headTiltRef.current, {
          rotationZ: 2.2,
          duration: 0.42,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
        return () => {
          sway.kill();
        };
      }
      return undefined;
    }, rootRef);

    return () => ctx.revert();
  }, [mood]);

  const activeCaption = caption ?? DEFAULT_CAPTIONS[mood];

  return (
    <div
      ref={rootRef}
      data-testid="chibi-mascot"
      data-mood={mood}
      className={`relative flex flex-col items-center justify-center select-none ${
        compact ? 'w-full max-w-[260px]' : 'w-full max-w-[340px]'
      }`}
    >
      {/* Soft lavender aura halo behind the studio frame */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-full blur-3xl transition-colors duration-300 ${
          compact ? 'h-48 w-48' : 'h-72 w-72'
        } ${
          mood === 'error'
            ? 'bg-rose-200/65'
            : mood === 'success' || mood === 'welcome'
              ? 'bg-violet-300/70'
              : 'bg-violet-200/65'
        }`}
      />

      {/* Ambient anime diamond sparkles orbiting outside the portrait */}
      <div ref={ambientStarsRef} aria-hidden="true" className="pointer-events-none absolute -inset-4 z-10">
        <svg
          className="ambient-star absolute left-1 top-6 h-5 w-5 text-[#8F76E5]"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
        </svg>
        <svg
          className="ambient-star absolute right-0 top-14 h-4 w-4 text-[#B4A0F2]"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
        </svg>
        <svg
          className="ambient-star absolute left-0 bottom-24 h-4 w-4 text-[#7358D8]"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
        </svg>
        <svg
          className="ambient-star absolute right-2 bottom-28 h-3.5 w-3.5 text-[#9C84EB]"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
        </svg>
      </div>

      {/* Main animated chibi container */}
      <div
        ref={floatRef}
        className="relative z-20 [perspective:900px]"
        style={{ willChange: 'transform, opacity' }}
      >
        <div
          ref={headTiltRef}
          className={`relative overflow-hidden rounded-[32px] bg-white border transition-colors duration-300 ${
            mood === 'error'
              ? 'border-rose-300/90 shadow-[0_24px_50px_-20px_rgba(225,29,72,0.22)]'
              : mood === 'success' || mood === 'welcome'
                ? 'border-violet-300 shadow-[0_24px_52px_-18px_rgba(107,82,204,0.28)]'
                : 'border-violet-200/80 shadow-[0_24px_56px_-22px_rgba(91,75,138,0.22)]'
          } ${compact ? 'w-[220px] aspect-[8/9]' : 'w-[276px] sm:w-[304px] aspect-[8/9]'}`}
          style={{ willChange: 'transform' }}
        >
          {/* Subtle top lavender rim glow inside white studio frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#ECE6FC]/70 to-transparent z-10"
          />

          {/* Original user-provided chibi reference artwork cropped cleanly to bottom 8/9 */}
          <img
            src={DEFAULT_AVATAR_PATH}
            alt="Lavender-haired chibi anime mascot"
            referrerPolicy="no-referrer"
            draggable={false}
            className="relative z-0 h-full w-full object-cover object-bottom"
          />

          {/* Reactive rosy blush overlay */}
          <div
            ref={blushRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 opacity-10"
          >
            <div className="absolute left-[25%] top-[53%] h-[6%] w-[17%] rounded-full bg-rose-300/75 blur-md" />
            <div className="absolute left-[56%] top-[53%] h-[6%] w-[17%] rounded-full bg-rose-300/75 blur-md" />
          </div>

          {/* Art-matched chibi hands with soft angled white sleeves covering both eyes */}
          <div
            ref={leftHandRef}
            aria-hidden="true"
            data-testid="mascot-left-hand"
            className="pointer-events-none absolute left-[13%] top-[39%] z-20 w-[35%] opacity-0"
            style={{ transform: 'translateY(110px)', willChange: 'transform, opacity' }}
          >
            <svg viewBox="0 0 130 220" className="w-full h-auto drop-shadow-[0_6px_12px_rgba(71,40,42,0.12)]">
              {/* Soft curved white sleeve coming up from left shoulder */}
              <path
                d="M8 220 C12 162 28 118 42 84 L106 86 C96 130 78 175 68 220 Z"
                fill="#FFFFFF"
                stroke="#47282A"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              <path d="M36 112 Q68 106 96 112" stroke="#D9CFF6" strokeWidth="4" fill="none" strokeLinecap="round" />
              {/* Cute rounded chibi palm + fingers covering left eye */}
              <path
                d="M36 96 C32 76 34 52 44 46 C49 43 55 46 56 54 L56 30 C56 18 68 18 69 30 L69 50 C71 14 84 14 85 46 L85 50 C88 20 100 22 100 50 L100 54 C104 34 115 36 114 58 C113 78 104 94 94 98 Z"
                fill="#FCEAE2"
                stroke="#47282A"
                strokeWidth="5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <path d="M56 58 Q60 44 65 58" stroke="#EBC4B5" strokeWidth="3" fill="none" strokeLinecap="round" />
              <path d="M72 56 Q77 42 82 56" stroke="#EBC4B5" strokeWidth="3" fill="none" strokeLinecap="round" />
            </svg>
          </div>

          <div
            ref={rightHandRef}
            aria-hidden="true"
            data-testid="mascot-right-hand"
            className="pointer-events-none absolute right-[13%] top-[39%] z-20 w-[35%] opacity-0"
            style={{ transform: 'translateY(110px)', willChange: 'transform, opacity' }}
          >
            <svg viewBox="0 0 130 220" className="w-full h-auto drop-shadow-[0_6px_12px_rgba(71,40,42,0.12)]">
              {/* Soft curved white sleeve coming up from right shoulder */}
              <path
                d="M122 220 C118 162 102 118 88 84 L24 86 C34 130 52 175 62 220 Z"
                fill="#FFFFFF"
                stroke="#47282A"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              <path d="M34 112 Q62 106 94 112" stroke="#D9CFF6" strokeWidth="4" fill="none" strokeLinecap="round" />
              {/* Cute rounded chibi palm + fingers covering right eye */}
              <path
                d="M94 96 C98 76 96 52 86 46 C81 43 75 46 74 54 L74 30 C74 18 62 18 61 30 L61 50 C59 14 46 14 45 46 L45 50 C42 20 30 22 30 50 L30 54 C26 34 15 36 16 58 C17 78 26 94 36 98 Z"
                fill="#FCEAE2"
                stroke="#47282A"
                strokeWidth="5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <path d="M65 58 Q70 44 74 58" stroke="#EBC4B5" strokeWidth="3" fill="none" strokeLinecap="round" />
              <path d="M48 56 Q53 42 58 56" stroke="#EBC4B5" strokeWidth="3" fill="none" strokeLinecap="round" />
            </svg>
          </div>

          {/* Comic frustration mark shown on auth error */}
          <svg
            ref={errorGlyphRef}
            aria-hidden="true"
            viewBox="0 0 64 64"
            className="pointer-events-none absolute right-5 top-10 z-30 h-11 w-11 opacity-0"
          >
            <path
              d="M28 10 Q32 26 14 28 M36 10 Q32 26 50 28 M14 38 Q32 40 28 54 M50 38 Q32 40 36 54"
              fill="none"
              stroke="#E11D48"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>

          {/* Cheerful sparkle burst on success / welcome */}
          <div
            ref={successStarsRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30"
          >
            <svg
              className="spark-burst absolute left-6 top-12 h-6 w-6 text-[#6B52CC] opacity-0"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2L12 1Z" />
            </svg>
            <svg
              className="spark-burst absolute right-7 top-10 h-7 w-7 text-[#9C7CF0] opacity-0"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2L12 1Z" />
            </svg>
            <svg
              className="spark-burst absolute right-14 top-4 h-4 w-4 text-[#F59E0B] opacity-0"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2L12 1Z" />
            </svg>
          </div>
        </div>

        {/* Breathing soft shadow under the frame */}
        <div
          ref={shadowRef}
          aria-hidden="true"
          className="mx-auto mt-5 h-3.5 w-[72%] rounded-full bg-[#6B52CC]/18 blur-md"
        />
      </div>

      {/* Quiet unboxed reaction line */}
      <p
        aria-live="polite"
        className={`relative z-20 mt-2 text-center text-sm font-medium transition-colors duration-200 ${
          mood === 'error'
            ? 'text-rose-700'
            : mood === 'success' || mood === 'welcome'
              ? 'text-[#5840B5]'
              : 'text-[#665F80]'
        }`}
      >
        {activeCaption}
      </p>
    </div>
  );
}
