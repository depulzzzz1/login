'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChibiMascot, type MascotMood } from '@/components/ChibiMascot';

export default function LoginPage() {
  const [focused, setFocused] = useState<'none' | 'email' | 'password'>('none');
  const [showPassword, setShowPassword] = useState(false);
  const [lookX, setLookX] = useState(0);

  const mood: MascotMood =
    focused === 'password' ? (showPassword ? 'peek' : 'password') : focused === 'email' ? 'watching' : 'idle';

  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-[1040px] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-5 flex justify-center">
          <ChibiMascot mood={mood} lookX={lookX} lookY={focused === 'email' ? -0.1 : 0} />
        </div>

        <section className="lg:col-span-7 flex justify-center lg:justify-end">
          <div className="glass-surface w-full max-w-[460px] rounded-[28px] p-8 sm:p-10 space-y-6">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-[#231F36]">Welcome back</h1>
              <p className="mt-2 text-sm text-[#665F80]">
                Sign in with your Next.js App Router authentication route.
              </p>
            </div>

            <form className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="email" className="block text-sm font-medium text-[#2E2747]">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  onFocus={() => setFocused('email')}
                  onBlur={() => {
                    setFocused('none');
                    setLookX(0);
                  }}
                  onChange={(e) => setLookX(0.35 + Math.min(1, e.target.value.length / 24) * 0.55)}
                  className="w-full min-h-[46px] rounded-xl border border-[#DDD4F2] bg-white px-4 py-2.5 text-sm focus:outline-none focus:border-[#6B52CC]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-medium text-[#2E2747]">
                    Password
                  </label>
                  <Link href="/forgot-password" className="text-xs font-semibold text-[#6B52CC]">
                    Forgot password?
                  </Link>
                </div>
                <div className="flex gap-2">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    onFocus={() => setFocused('password')}
                    onBlur={() => setFocused('none')}
                    className="flex-1 min-h-[46px] rounded-xl border border-[#DDD4F2] bg-white px-4 py-2.5 text-sm focus:outline-none focus:border-[#6B52CC]"
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="px-4 rounded-xl border border-[#DDD4F2] bg-white text-xs font-semibold text-[#3C2F6B]"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#6B52CC] text-sm font-semibold text-white hover:bg-[#5840B5] transition-colors"
              >
                Sign in
              </button>
            </form>

            <p className="text-center text-sm text-[#665F80]">
              New here?{' '}
              <Link href="/register" className="font-semibold text-[#6B52CC]">
                Create an account
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
