import Link from "next/link";

export default function NotFound() {
  return (
    <div>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-400 light:text-orange-700">
        404
      </p>
      <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight text-zinc-50 light:text-zinc-950">
        Page not found.
      </h1>
      <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-zinc-400 light:text-zinc-700">
        The page you are looking for does not exist or was moved. Head back to
        the docs overview to keep reading.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/docs/getting-started"
          className="rounded-md bg-orange-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-orange-300 light:bg-orange-600 light:text-white light:hover:bg-orange-700"
        >
          Back to docs
        </Link>
      </div>
    </div>
  );
}
