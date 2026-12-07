import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <h1 className="text-3xl font-semibold">Not found</h1>
        <p className="mt-2 text-muted">That page doesn&apos;t exist, or the record was removed.</p>
        <Link href="/" className="btn btn-quiet mt-6">
          Back to Today
        </Link>
      </div>
    </main>
  );
}
