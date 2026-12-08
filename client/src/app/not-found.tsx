import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="rounded-2xl border border-[#e4bdbc] bg-white p-8 shadow-sm">
        <p className="font-mono text-xs font-semibold tracking-wider text-[#8f0020] uppercase">
          404 · Page Not Found
        </p>
        <h1 className="mt-2 font-[family-name:var(--font-hanken)] text-2xl font-extrabold text-[#1a1c1c]">
          Resource not found
        </h1>
        <p className="mt-2 text-sm text-[#5c403f]">
          Return to the Thapar PYQ Archive to search by subject code.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-xl bg-[#8f0020] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#bc002d]"
        >
          Back to Search
        </Link>
      </div>
    </div>
  );
}
