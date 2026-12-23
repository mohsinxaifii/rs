import { DemoScreen } from "@/components/demo-screen";
import { Logo } from "@/components/logo";

/*
 * One object in the middle of the page, like a device: the screen shows what
 * Sellmerge does, the panel under it is where you sign in.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center px-4 py-10 sm:py-14">
      <Logo />
      <p className="mt-3 text-center text-[14.5px] text-muted">Every store, marketplace and ad account. One place.</p>
      <div className="mt-8 w-full max-w-[460px] rounded-[28px] border border-line bg-paper p-2.5 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.6)]">
        <DemoScreen />
        <div className="px-4 pt-7 pb-5 sm:px-6">{children}</div>
      </div>
    </div>
  );
}
