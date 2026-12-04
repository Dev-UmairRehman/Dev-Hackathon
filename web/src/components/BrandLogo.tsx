import React from "react";

export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-[10px] bg-[#315c4c] shadow-xs transition-transform duration-200 ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-[62%]">
        <path
          d="M6.5 17.6 L12 6.4 L17.5 17.6"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.0"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="14.7" r="2.05" fill="#c8a96b" />
      </svg>
    </div>
  );
}

export function BrandLogo({ dark = false }: { dark?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 group select-none">
      <BrandMark className="size-9 group-hover:-translate-y-px" />
      <div className="leading-none">
        <div className="display block text-[1.06rem] tracking-tight font-bold">
          <span className={dark ? "text-[#f7f5f0]" : "text-[#171717]"}>AutoApply</span>{" "}
          <span className={dark ? "text-[#d9c29b]" : "text-[#6f7a74]"}>AI</span>
        </div>
        <span
          className={`eyebrow mt-1 block text-[0.5625rem] ${
            dark ? "text-[#9aa39d]" : "text-[#9aa39d]"
          }`}
        >
          Career Automation
        </span>
      </div>
    </div>
  );
}

export function ExtensionIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect
        x="3"
        y="4.5"
        width="18"
        height="15"
        rx="3.2"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path d="M14.5 5 V19" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17.8" cy="9.5" r="1.45" fill="#c8a96b" />
    </svg>
  );
}
