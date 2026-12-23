import Link from "next/link";
import { Logo } from "@/components/logo";

/** The public site's top bar. Signed-in people get a way back to their dashboard. */
export function SiteNav({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1160px] items-center gap-4 px-5 sm:px-8">
        <Link href="/" aria-label="Sellmerge home" className="rounded-lg">
          <Logo />
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
          <Link href="/#how" className="btn-ghost h-9 px-3">
            How it works
          </Link>
          <Link href="/pricing" className="btn-ghost h-9 px-3">
            Pricing
          </Link>
          <Link href="/#questions" className="btn-ghost h-9 px-3">
            Questions
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {signedIn ? (
            <Link href="/overview" className="btn-primary h-10 px-4">
              Open dashboard
            </Link>
          ) : (
            <>
              <Link href="/login" className="btn-ghost hidden h-10 px-3 sm:inline-flex">
                Log in
              </Link>
              <Link href="/signup" className="btn-primary h-10 px-4">
                Start free trial
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1160px] flex-wrap items-start justify-between gap-8 px-5 pb-8 pt-12 sm:px-8">
        <div>
          <Logo />
          <p className="mt-3 text-[13.5px] text-muted">Every store, marketplace and ad account. One place.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-3 text-[13.5px] text-ink-soft">
          <Link href="/#how" className="hover:text-ink">
            How it works
          </Link>
          <Link href="/pricing" className="hover:text-ink">
            Pricing
          </Link>
          <Link href="/login" className="hover:text-ink">
            Log in
          </Link>
          <Link href="/signup" className="hover:text-ink">
            Start free trial
          </Link>
        </nav>
      </div>
      <p className="mx-auto max-w-[1160px] px-5 pb-10 text-[12px] text-muted sm:px-8">
        © 2026 Sellmerge. Shopify, Amazon, Noon, WooCommerce, Meta and Google are trademarks of their owners.
      </p>
    </footer>
  );
}
