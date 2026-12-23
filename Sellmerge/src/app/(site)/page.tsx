import { ArrowRight, History, Megaphone, PackageX, ShieldCheck, Tag, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PlatformIcon } from "@/components/platform-icon";
import { Faq } from "@/components/site/faq";
import {
  ApproveFragment,
  AskFragment,
  AutopilotFragment,
  ConnectFragment,
  MarginFragment,
  RulesFragment,
  RunFragment,
} from "@/components/site/fragments";
import { HeroConsole } from "@/components/site/hero-console";
import { PlanCards } from "@/components/site/plan-cards";
import { PLATFORMS } from "@/lib/platforms/registry";

export const metadata: Metadata = {
  title: "Sellmerge: find the money your stores are losing",
  description:
    "Sellmerge connects Shopify, Amazon, Noon, WooCommerce, Meta Ads and Google Ads, shows what each sale really leaves you, and fixes leaks on every platform once you approve.",
  openGraph: {
    title: "Sellmerge: find the money your stores are losing",
    description: "One place to run every store, marketplace and ad account. Ask in plain words, approve, and every platform updates.",
    type: "website",
  },
};

const STEPS: { title: string; text: string; fragment: React.ReactNode }[] = [
  {
    title: "Connect your platforms",
    text: "Sign in to each one and approve Sellmerge. Your products and ads sync on their own.",
    fragment: <ConnectFragment />,
  },
  {
    title: "Ask in plain words",
    text: "Type what you want changed, the way you'd tell your operations manager.",
    fragment: <AskFragment />,
  },
  {
    title: "Approve the plan",
    text: "Every change is listed and checked against your rules. Anything that breaks one is blocked.",
    fragment: <ApproveFragment />,
  },
  {
    title: "It runs everywhere at once",
    text: "Each platform updates in parallel, and every step goes into your activity log.",
    fragment: <RunFragment />,
  },
];

const FAQ = [
  {
    q: "Do I need a developer to set it up?",
    a: "No. Connecting a store takes a sign-in and an approval, and you can start on demo data before connecting anything.",
  },
  {
    q: "Will the AI change things without asking?",
    a: "No. It drafts a plan, checks it against your rules and waits for your approval. Autopilot only acts if you switch a job on, and only inside your rules.",
  },
  {
    q: "What counts as real profit?",
    a: "Sales minus product cost, platform fees, ad spend and delivery, for each product on each platform. You enter your product costs once.",
  },
  {
    q: "Can I try it before connecting my store?",
    a: "Yes. The 14-day trial starts on realistic demo data, so you can see everything Sellmerge does first.",
  },
  {
    q: "What happens after the trial?",
    a: "Pick a plan to keep making changes. Your data stays, and you can still look around until you do.",
  },
  {
    q: "Which currencies does it work in?",
    a: "Your business's own currency: AED, SAR, USD, EUR or GBP.",
  },
  {
    q: "How is access to my platforms kept safe?",
    a: "Sellmerge never sees your platform passwords. The access each platform grants is stored encrypted, and you can disconnect any platform at any time.",
  },
];

const H2 = "font-display text-balance text-[32px] leading-[1.06] sm:text-[44px]";
const WRAP = "mx-auto max-w-[1160px] px-5 sm:px-8";

export default function LandingPage() {
  return (
    <>
      {/* Hero: what it is, for whom, one action, and the product itself. */}
      <section className={`${WRAP} pt-14 sm:pt-20`}>
        <h1 className="font-display max-w-[17ch] text-balance text-[42px] leading-[1.02] tracking-[-0.03em] sm:text-[60px] lg:text-[68px]">
          Find the money your stores are losing. Fix it in one sentence.
        </h1>
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <p className="max-w-[56ch] text-[16.5px] leading-relaxed text-ink-soft sm:text-[17.5px]">
            Sellmerge connects Shopify, Amazon, Noon, WooCommerce, Meta Ads and Google Ads. It shows what each sale really
            leaves you, finds where money leaks, and makes the fix on every platform once you approve.
          </p>
          <div>
            <div className="flex flex-wrap gap-3">
              <Link href="/signup" className="btn-primary h-12 px-4 sm:px-5 text-[15px]">
                Start free trial <ArrowRight size={16} />
              </Link>
              <Link href="#how" className="btn-outline h-12 px-4 sm:px-5 text-[15px]">
                See how it works
              </Link>
            </div>
            <p className="mt-3 text-[13px] text-muted">
              14 days free. Starts on demo data, so you can look before you connect.{" "}
              <Link href="/login" className="text-ink underline underline-offset-4 sm:hidden">
                Log in
              </Link>
            </p>
          </div>
        </div>
        <div className="mt-12 sm:mt-14">
          <HeroConsole />
        </div>
      </section>

      {/* The platforms it connects. */}
      <section aria-labelledby="works-with" className={`${WRAP} pt-16`}>
        <div className="flex flex-wrap items-center gap-x-9 gap-y-5 border-y border-line py-7">
          <h2 id="works-with" className="w-full text-[13.5px] text-muted sm:w-auto">
            Works with
          </h2>
          {PLATFORMS.map((p) => (
            <span key={p.id} className="flex items-center gap-2.5 text-[15px] font-medium">
              <PlatformIcon platform={p.id} size={30} /> {p.name}
            </span>
          ))}
        </div>
      </section>

      {/* Real profit and leaks. */}
      <section id="profit" className={`${WRAP} scroll-mt-20 py-20 sm:py-28`}>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-16">
          <div>
            <h2 className={H2}>See what each sale really leaves you.</h2>
            <p className="mt-5 max-w-[52ch] text-[16.5px] leading-relaxed text-ink-soft">
              Every platform reports its own sales. Sellmerge takes off fees, ad spend, product cost and delivery, product
              by product, and puts your platforms side by side. Then it shows where money leaks:
            </p>
            <ul className="mt-7 space-y-4">
              <Point icon={PackageX}>Products selling out while their ads keep spending</Point>
              <Point icon={Tag}>Prices that slipped under your margin after fees</Point>
              <Point icon={Megaphone}>Ads that cost more than they bring in</Point>
            </ul>
          </div>
          <MarginFragment />
        </div>
      </section>

      {/* How it works: a real sequence, so the steps are numbered. */}
      <section id="how" className="scroll-mt-16 border-y border-line bg-paper py-20 sm:py-28">
        <div className={WRAP}>
          <div className="max-w-[640px]">
            <h2 className={H2}>From one sentence to every platform.</h2>
            <p className="mt-5 text-[16.5px] leading-relaxed text-ink-soft">
              No exports, no copying prices between dashboards, no logging in six times.
            </p>
          </div>
          <ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex flex-col">
                <span className="readout flex h-8 w-8 items-center justify-center rounded-full bg-ink text-[13px] text-canvas">
                  {i + 1}
                </span>
                <h3 className="font-display mt-5 text-[19px] leading-tight">{s.title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{s.text}</p>
                <div className="mt-6">{s.fragment}</div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Control: rules and approval. */}
      <section id="rules" className={`${WRAP} scroll-mt-20 py-20 sm:py-28`}>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-16">
          <div className="order-2 lg:order-1">
            <RulesFragment />
          </div>
          <div className="order-1 lg:order-2">
            <h2 className={H2}>Nothing changes until you say so.</h2>
            <p className="mt-5 max-w-[52ch] text-[16.5px] leading-relaxed text-ink-soft">
              Set your limits once: the lowest margin you accept, how far a price may move, when stock counts as low. Every
              plan is checked against them, and a change that breaks one is blocked, even after you approve.
            </p>
            <ul className="mt-7 space-y-4">
              <Point icon={ShieldCheck}>The AI proposes, you approve</Point>
              <Point icon={History}>Every change logged with who made it and when</Point>
            </ul>
          </div>
        </div>
      </section>

      {/* Autopilot. */}
      <section id="autopilot" className={`${WRAP} scroll-mt-20 pb-20 sm:pb-28`}>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-16">
          <div>
            <h2 className={H2}>Let routine fixes run themselves.</h2>
            <p className="mt-5 max-w-[52ch] text-[16.5px] leading-relaxed text-ink-soft">
              Switch on only the jobs you trust. Each one checks your business every few minutes, acts inside your rules and
              writes down what it did. Anything outside your rules waits for you.
            </p>
          </div>
          <AutopilotFragment />
        </div>
      </section>

      {/* Plans. */}
      <section id="pricing" className="scroll-mt-16 border-t border-line py-20 sm:py-28">
        <div className={WRAP}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-[640px]">
              <h2 className={H2}>One monthly price. 14 days free.</h2>
              <p className="mt-5 text-[16.5px] leading-relaxed text-ink-soft">
                Every plan includes merged products, real profit and the Sellmerge AI. No fees per order or per platform.
              </p>
            </div>
            <Link href="/pricing" className="btn-outline h-11 px-4">
              Compare every plan
            </Link>
          </div>
          <div className="mt-12">
            <PlanCards />
          </div>
        </div>
      </section>

      {/* Objections. */}
      <section id="questions" className={`${WRAP} scroll-mt-20 pb-20 sm:pb-28`}>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-16">
          <div>
            <h2 className={H2}>Questions</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">
              Something else on your mind? Start the trial and look around on demo data.
            </p>
          </div>
          <Faq items={FAQ} />
        </div>
      </section>

      {/* Close: repeat the one action. */}
      <section className={`${WRAP} pb-20 sm:pb-28`}>
        <div className="rounded-[30px] border border-line bg-paper p-2 sm:p-2.5">
          <div className="screen flex flex-col items-start gap-6 rounded-[22px] px-6 py-12 sm:px-12 sm:py-16 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="font-display text-balance text-[32px] leading-[1.06] text-screen-ink sm:text-[46px]">
                See what your stores are losing.
              </h2>
              <p className="mt-4 text-[16px] text-screen-soft">Start on demo data. Connect your platforms when you&apos;re ready.</p>
            </div>
            <Link href="/signup" className="btn-primary h-12 shrink-0 px-6 text-[15px]">
              Start free trial <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Point({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3.5 text-[15.5px]">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-line-strong text-ink-soft">
        <Icon size={16} strokeWidth={1.75} />
      </span>
      {children}
    </li>
  );
}
