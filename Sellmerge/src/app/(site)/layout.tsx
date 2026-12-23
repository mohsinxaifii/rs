import type { Metadata } from "next";
import { SiteFooter, SiteNav } from "@/components/site/site-chrome";
import { getCtx } from "@/lib/auth";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  twitter: { card: "summary_large_image" },
};

/** The public site: landing and pricing. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const signedIn = !!(await getCtx());
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-ink px-4 py-2 text-[14px] text-canvas focus:not-sr-only focus:fixed focus:left-4 focus:top-3"
      >
        Skip to content
      </a>
      <SiteNav signedIn={signedIn} />
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
