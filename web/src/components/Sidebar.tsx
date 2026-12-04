"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Compass,
  LayoutDashboard,
  UserCheck,
} from "lucide-react";
import { BrandLogo, ExtensionIcon } from "./BrandLogo";
import {
  ExtensionInstallModal,
  triggerAddExtension,
  useExtensionConnected,
  useExtensionInfo,
} from "./ExtensionInstallModal";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/profile", label: "Profile", icon: UserCheck },
  { href: "/opportunities", label: "Opportunities", icon: Compass },
  { href: "/applications", label: "Applications", icon: CheckSquare },
  { href: "/docs", label: "Documentation", icon: BookOpen },
];

export function Sidebar() {
  const pathname = usePathname();
  const [showExtModal, setShowExtModal] = useState(false);
  const extInfo = useExtensionInfo();
  const extConnected = useExtensionConnected();

  return (
    <>
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#e4dfd3] bg-[#f7f5f0]/95 backdrop-blur">
        <div className="p-4 sm:p-5 border-b border-[#e4dfd3] flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="inline-block">
            <BrandLogo />
          </Link>
          <button
            type="button"
            onClick={() => triggerAddExtension(extInfo, () => setShowExtModal(true), extConnected)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#d2cbba] bg-white text-[11px] font-semibold text-[#171717]"
          >
            <ExtensionIcon className="h-3.5 w-3.5 text-[#315c4c]" />
            <span>{extConnected ? "Connected" : "Extension"}</span>
          </button>
        </div>

        <nav aria-label="Main navigation" className="max-w-full p-3 flex lg:flex-col gap-1 overflow-x-auto">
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
                aria-current={active ? "page" : undefined}
                className={`shrink-0 flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                  active
                    ? "bg-[#315c4c] text-[#f7f5f0] font-semibold shadow-xs"
                    : "text-[#6f7a74] hover:text-[#171717] hover:bg-[#efebe1]/75"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
                {active && (
                  <span className="hidden lg:inline-block ml-auto h-1.5 w-1.5 rounded-full bg-[#c8a96b]" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:block px-3 mt-3">
          <button
            type="button"
            onClick={() => triggerAddExtension(extInfo, () => setShowExtModal(true), extConnected)}
            className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border text-xs font-semibold transition cursor-pointer ${
              extConnected
                ? "bg-[#efebe1] border-[#315c4c]/35 text-[#14312a]"
                : "bg-white border-[#d2cbba] hover:border-[#315c4c] text-[#171717] hover:text-[#315c4c]"
            }`}
          >
            {extConnected ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#315c4c]" />
            ) : (
              <ExtensionIcon className="h-4 w-4 text-[#315c4c]" />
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
