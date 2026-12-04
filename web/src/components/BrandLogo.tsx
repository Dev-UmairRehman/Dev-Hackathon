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
