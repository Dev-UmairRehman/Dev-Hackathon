"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Accessibility,
  Bot,
  Brain,
  CheckSquare,
  Compass,
  Download,
  FolderLock,
  LayoutDashboard,
  Puzzle,
  Sparkles,
} from "lucide-react";
import { ExtensionInstallModal } from "./ExtensionInstallModal";

const NAV_ITEMS = [
  { href: "/", label: "Command Center", icon: LayoutDashboard },
  { href: "/vault", label: "Data Vault & Drive", icon: FolderLock },
  { href: "/opportunities", label: "Opportunities", icon: Compass },
  { href: "/applications", label: "Approval Queue", icon: CheckSquare },
  { href: "/memory", label: "Smart Memory", icon: Brain },
  { href: "/demo-portals", label: "Live Demo Portals", icon: Puzzle },
];

export function Sidebar() {
  const pathname = usePathname();
  const [showExtModal, setShowExtModal] = useState(false);
  const [accessibleMode, setAccessibleMode] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("applyos_a11y") === "1";
    setAccessibleMode(saved);
    document.documentElement.classList.toggle("a11y-accessible", saved);
  }, []);

  function toggleAccessibility() {
    const next = !accessibleMode;
    setAccessibleMode(next);
    localStorage.setItem("applyos_a11y", next ? "1" : "0");
    document.documentElement.classList.toggle("a11y-accessible", next);
  }

  return (
    <>
      <aside className="w-full lg:w-68 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="p-5 flex items-center justify-between lg:justify-start gap-3 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-sky-500/20">
              <Bot className="h-5 w-5 text-slate-950" />
            </div>
            <div>
              <div className="font-bold text-base tracking-tight text-white flex items-center gap-1.5">
                ApplyOS
                <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                  Agent
                </span>
              </div>
              <p className="text-xs text-slate-400">One Profile. Every Opportunity.</p>
            </div>
          </div>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                  active
                    ? "bg-sky-500/15 text-sky-300 border border-sky-500/30 shadow-sm"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-900/80 border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:block px-3 mt-2 space-y-2">
          <button
            type="button"
            onClick={() => setShowExtModal(true)}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-semibold transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Add Chrome Extension
          </button>

          <button
            type="button"
            onClick={toggleAccessibility}
            aria-pressed={accessibleMode}
            className={`w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
              accessibleMode
                ? "bg-purple-500/20 border-purple-500/40 text-purple-200"
                : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white"
            }`}
          >
            <Accessibility className="h-3.5 w-3.5" />
            {accessibleMode ? "Accessible Mode: ON" : "High-Contrast / Large Text"}
          </button>
        </div>

        <div className="hidden lg:block p-4 mt-4 mx-3 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-900/60 border border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 mb-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Human-in-the-Loop Safety</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            ApplyOS grounds every answer in your verified Drive/Vault documents and always waits for your approval before submitting.
          </p>
        </div>
      </aside>

      <ExtensionInstallModal open={showExtModal} onClose={() => setShowExtModal(false)} />
    </>
  );
}
