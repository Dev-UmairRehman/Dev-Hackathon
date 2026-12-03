"use client";

import { useState } from "react";
import { Check, Copy, Download, ExternalLink, Puzzle, X } from "lucide-react";

interface ExtensionInstallModalProps {
  open: boolean;
  onClose: () => void;
  targetUrl?: string;
}

export function ExtensionInstallModal({
  open,
  onClose,
  targetUrl,
}: ExtensionInstallModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const backendUrl =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  function copyValue(key: string, value: string) {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
              <Puzzle className="h-5 w-5 text-sky-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Add ApplyOS Copilot to Google Chrome
              </h3>
              <p className="text-xs text-slate-400">
                Works inside your own authenticated browser tab — even when sites block scraping.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <a
          href="/api/extension/download"
          download="applyos-copilot-extension.zip"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition"
        >
          <Download className="h-4 w-4" />
          Download ApplyOS Extension (.zip)
        </a>

        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3 text-xs text-slate-300">
          <div className="font-semibold text-white">3-Step Quick Load in Chrome:</div>
          <ol className="list-decimal list-inside space-y-2 leading-relaxed">
            <li>
              Extract the downloaded <code className="text-sky-300">applyos-copilot-extension.zip</code>{" "}
              (or select your local <code className="text-sky-300">extension/</code> folder).
            </li>
            <li className="space-y-1.5">
              <span>
                Open a new Chrome tab and go to{" "}
                <code className="text-sky-300">chrome://extensions</code>, enable{" "}
                <strong>Developer mode</strong>, click <strong>Load unpacked</strong>, and select the folder.
              </span>
              <div className="flex items-center gap-2 mt-1">
                <code className="flex-1 rounded bg-slate-900 border border-slate-800 px-2.5 py-1 text-[11px] text-sky-300">
                  chrome://extensions
                </code>
                <button
                  type="button"
                  onClick={() => copyValue("ext_url", "chrome://extensions")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-white cursor-pointer"
                >
                  {copiedKey === "ext_url" ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copy
                </button>
              </div>
            </li>
            <li className="space-y-1.5">
              <span>
                Open any job or scholarship page, click the <strong>ApplyOS Copilot</strong> icon,
                and confirm Backend URL:
              </span>
              <div className="flex items-center gap-2 mt-1">
                <code className="flex-1 rounded bg-slate-900 border border-slate-800 px-2.5 py-1 text-[11px] text-emerald-300">
                  {backendUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyValue("backend", backendUrl)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-white cursor-pointer"
                >
                  {copiedKey === "backend" ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copy
                </button>
              </div>
            </li>
          </ol>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {targetUrl && (
            <a
              href={targetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs"
            >
              <span>Open Job Page &amp; Use Extension</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
