import Link from 'next/link';

export default function RegisterPage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-12">
      <section className="glass-surface w-full max-w-[460px] rounded-[28px] p-8 sm:p-10 space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight text-[#231F36]">Create account</h1>
        <p className="text-sm text-[#665F80]">
          Connect this route to your Supabase Auth handler or Firebase Auth client inside this Next.js project.
        </p>
        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#6B52CC] px-5 text-sm font-semibold text-white"
        >
          Back to sign in
        </Link>
      </section>
    </main>
  );
}
