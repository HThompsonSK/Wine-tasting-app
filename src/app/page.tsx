import Image from "next/image";
import Link from "next/link";

export default function HomePage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
      <div
        className="checker-accent pointer-events-none absolute inset-x-0 top-0 h-28 sm:h-36"
        aria-hidden="true"
      />
      <div
        className="checker-accent pointer-events-none absolute inset-x-0 bottom-0 h-20 sm:h-28"
        aria-hidden="true"
      />

      <section className="relative z-10 w-full max-w-xl animate-rise">
        <div className="wavy-panel overflow-hidden p-5 sm:p-7">
          <div className="relative mx-auto aspect-[4/5] w-full max-w-md overflow-hidden rounded-[1.75rem] border-[3px] border-magenta/20">
            <Image
              src="/invite.png"
              alt="Maddie is Thirtyy invitation"
              fill
              priority
              className="object-cover"
              sizes="(max-width: 768px) 90vw, 420px"
            />
          </div>
          <div className="mt-6 text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.28em] text-magenta/70">
              Join us for
            </p>
            <h1 className="font-display text-5xl text-magenta sm:text-6xl">
              Maddie is Thirtyy
            </h1>
            <p className="mt-3 text-sm font-bold uppercase tracking-[0.16em] text-magenta/75">
              Saturday 8 August · From 6 PM
            </p>
            <p className="mx-auto mt-4 max-w-sm text-base text-muted">
              Blind wine tasting with a twist. Teams join by scanning their QR
              from the host.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link href="/host" className="btn btn-primary">
                Host controls
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
