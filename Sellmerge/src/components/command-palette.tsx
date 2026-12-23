"use client";

import { Command } from "cmdk";
import { Bot, History, House, Moon, Package, Plug, Search, Settings, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAssistant } from "./assistant";
import { SUGGESTIONS } from "./chat-thread";
import { toggleTheme } from "./theme";

const PAGES = [
  { href: "/overview", label: "Home", icon: House },
  { href: "/chat", label: "Ask AI", icon: Sparkles },
  { href: "/products", label: "Products", icon: Package },
  { href: "/platforms", label: "Platforms", icon: Plug },
  { href: "/autopilot", label: "Autopilot", icon: Bot },
  { href: "/activity", label: "Activity", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** ⌘K: jump anywhere, find a product, or ask the AI. */
export function CommandPalette({ products }: { products: { id: string; name: string; sku: string }[] }) {
  const router = useRouter();
  const { open: openAssistant } = useAssistant();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("sm:command", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("sm:command", onOpen);
    };
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    setQuery("");
    fn();
  };
  const item =
    "flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-[14px] text-ink-soft data-[selected=true]:bg-panel data-[selected=true]:text-ink";
  const group =
    "px-1 pb-1.5 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:text-muted";

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-[12vh] backdrop-blur-sm" onClick={() => setOpen(false)}>
      <Command
        label="Search Sellmerge"
        className="animate-rise w-full max-w-[600px] overflow-hidden rounded-[22px] border border-line-strong bg-paper shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={17} className="text-muted" />
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Find a product or page, or ask Sellmerge"
            className="h-14 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted focus-visible:outline-none"
          />
          <span className="kbd">esc</span>
        </div>
        <Command.List className="max-h-[52vh] overflow-y-auto p-1.5">
          <Command.Empty className="px-3 py-8 text-center text-[14px] text-muted">No matches. Type a question to ask Sellmerge.</Command.Empty>
          {query.trim().length > 2 && (
            <Command.Group heading="Ask Sellmerge" className={group}>
              <Command.Item
                value={`ask ${query}`}
                className={item}
                onSelect={() => run(() => openAssistant({ prompt: query, send: true }))}
              >
                <Sparkles size={15} /> <span className="truncate">{query}</span>
                <span className="kbd ml-auto">↵</span>
              </Command.Item>
            </Command.Group>
          )}
          <Command.Group heading="Go to" className={group}>
            {PAGES.map((p) => (
              <Command.Item key={p.href} value={p.label} className={item} onSelect={() => run(() => router.push(p.href))}>
                <p.icon size={15} /> {p.label}
              </Command.Item>
            ))}
          </Command.Group>
          {products.length > 0 && (
            <Command.Group heading="Products" className={group}>
              {products.map((p) => (
                <Command.Item
                  key={p.id}
                  value={`${p.name} ${p.sku}`}
                  className={item}
                  onSelect={() => run(() => router.push(`/products/${p.id}`))}
                >
                  <Package size={15} /> <span className="truncate">{p.name}</span>
                  <span className="ml-auto shrink-0 text-[12px] text-muted">{p.sku}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          <Command.Group heading="Try asking" className={group}>
            {SUGGESTIONS.slice(0, 3).map((s) => (
              <Command.Item key={s} value={s} className={item} onSelect={() => run(() => openAssistant({ prompt: s, send: true }))}>
                <Sparkles size={15} /> {s}
              </Command.Item>
            ))}
          </Command.Group>
          <Command.Group heading="Look" className={group}>
            <Command.Item value="toggle dark mode theme" className={item} onSelect={() => run(toggleTheme)}>
              <Moon size={15} /> Switch light or dark mode
            </Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}
