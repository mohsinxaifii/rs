import type { Metadata } from "next";
import { Mona_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { THEME_SCRIPT } from "@/components/theme";
import "./globals.css";

/** The one typeface, with its width axis: normal to read, wide for figures. */
const ui = Mona_Sans({ variable: "--font-ui", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Sellmerge",
  description: "Run every store, marketplace and ad account from one place.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans">
        {children}
        <Toaster position="bottom-right" toastOptions={{ className: "!font-sans" }} />
      </body>
    </html>
  );
}
