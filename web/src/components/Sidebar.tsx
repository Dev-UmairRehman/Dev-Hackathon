"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  Brain,
  CheckCircle2,
  CheckSquare,
  Compass,
  FolderLock,
  LayoutDashboard,
  Puzzle,
} from "lucide-react";
import {
  ExtensionInstallModal,
  triggerAddExtension,
  useExtensionConnected,
  useExtensionInfo,
} from "./ExtensionInstallModal";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/vault", label: "Data Vault", icon: FolderLock },
  { href: "/opportunities", label: "Opportunities", icon: Compass },
  { href: "/applications", label: "Applications", icon: CheckSquare },
  { href: "/memory", label: "Smart Memory", icon: Brain },
];

export function Sidebar() {
  const pathname = usePathname();
  const [showExtModal, setShowExtModal] = useState(false);
  const extInfo = useExtensionInfo();
  const extConnected = useExtensionConnected();

  return (
    <>
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="p-5 flex items-center gap-3 border-b border-slate-800/80">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center">
            <Bot className="h-5 w-5 text-slate-950" />
          </div>
          <div className="font-bold text-base tracking-tight text-white">ApplyOS</div>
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
                    ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-900/80 border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:block px-3 mt-2">
          <button
            type="button"
            onClick={() => triggerAddExtension(extInfo, () => setShowExtModal(true), extConnected)}
            className={`w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              extConnected
                ? "bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300"
                : "bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/30 text-sky-300"
            }`}
          >
            {extConnected ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Puzzle className="h-3.5 w-3.5" />
            )}
            {extConnected ? "Extension Connected" : "Chrome Extension"}
          </button>
        </div>
      </aside>

      <ExtensionInstallModal
        open={showExtModal}
        onClose={() => setShowExtModal(false)}
        info={extInfo}
      />
    </>
  );
}
