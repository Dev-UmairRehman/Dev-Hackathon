"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, FolderOpen, Puzzle, X } from "lucide-react";

export interface ExtensionInfo {
  isLocalHost?: boolean;
  hasLocalFolder: boolean;
  localExtensionPath: string;
  chromeWebStoreUrl: string;
  repoUrl?: string;
  workspaceId?: string;
}

export function useExtensionInfo() {
  const [info, setInfo] = useState<ExtensionInfo | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/extension/info")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setInfo(data as ExtensionInfo);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return info;
}

export function useExtensionConnected() {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const check = () => {
      if (document.documentElement.dataset.applyosExt === "connected") {
        setConnected(true);
      }
    };
    check();
    window.addEventListener("applyos-ext-connected", check);
    window.postMessage({ type: "APPLYOS_PING_EXTENSION" }, "*");
    return () => window.removeEventListener("applyos-ext-connected", check);
  }, []);

  return connected;
}

export async function triggerAddExtension(
  info: ExtensionInfo | null,
  openModal: () => void,
  alreadyConnected = false
) {
  if (!alreadyConnected && info?.chromeWebStoreUrl) {
    window.open(info.chromeWebStoreUrl, "_blank", "noopener,noreferrer");
    return;
  }
  if (info?.localExtensionPath && typeof navigator !== "undefined" && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(info.localExtensionPath);
    } catch {
      // Clipboard write may require focus; Copy Path button remains inside modal.
    }
  }
  openModal();
}

interface ExtensionInstallModalProps {
  open: boolean;
  onClose: () => void;
  targetUrl?: string;
  info?: ExtensionInfo | null;
}

export function ExtensionInstallModal({
  open,
  onClose,
  targetUrl,
  info,
}: ExtensionInstallModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [fetchedInfo, setFetchedInfo] = useState<ExtensionInfo | null>(null);
  const extConnected = useExtensionConnected();

  const resolvedInfo = info || fetchedInfo;

  useEffect(() => {
    if (!open || resolvedInfo) return;
    fetch("/api/extension/info")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setFetchedInfo(data as ExtensionInfo);
      })
      .catch(() => {});
  }, [open, resolvedInfo]);

  if (!open) return null;

  const backendUrl =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const localPath = resolvedInfo?.localExtensionPath || "";
  const repoUrl =
    resolvedInfo?.repoUrl || "https://github.com/Dev-UmairRehman/Dev-Hackathon";
  const workspaceId = resolvedInfo?.workspaceId || "";

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center">
              <Puzzle className="h-5 w-5 text-indigo-600" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Add AutoApply AI Copilot to Chrome
              </h3>
              <p className="text-xs text-slate-600">
                Auto-pairs with your Google Drive session and fills forms dynamically on any website.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-900 p-1 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {extConnected && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-800 flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-600" />
              Extension Installed &amp; Auto-Synced to Your Session
            </span>
            <span className="text-[11px] text-emerald-700">Ready on all tabs</span>
          </div>
        )}

        {localPath ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 text-emerald-800 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <FolderOpen className="h-3.5 w-3.5" />
                Unpacked Extension Folder (Ready to Load)
              </span>
              {copiedKey === "ext_path" && (
                <span className="text-[11px] text-emerald-700">Copied to clipboard!</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-white border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-800">
                {localPath}
              </code>
              <button
                type="button"
                onClick={() => copyValue("ext_path", localPath)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] cursor-pointer shrink-0"
              >
                {copiedKey === "ext_path" ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                Copy Path
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-700">
              Load the <code className="text-indigo-700 font-semibold">extension/</code> folder in Chrome:
            </span>
            <a
              href={repoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shrink-0"
            >
              <span>Open Repo</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-xs text-slate-700">
          <ol className="list-decimal list-inside space-y-2.5 leading-relaxed">
            <li className="space-y-1.5">
              <span>
                Open a new Chrome tab, paste <code className="text-indigo-600 font-semibold">chrome://extensions</code> into the address bar, and turn ON <strong>Developer mode</strong>.
              </span>
              <div className="flex items-center gap-2 mt-1">
                <code className="flex-1 rounded bg-white border border-slate-200 px-2.5 py-1 text-[11px] text-indigo-700">
                  chrome://extensions
                </code>
                <button
                  type="button"
                  onClick={() => copyValue("ext_url", "chrome://extensions")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white hover:bg-slate-100 border border-slate-200 text-[11px] text-slate-700 cursor-pointer"
                >
                  {copiedKey === "ext_url" ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copy
                </button>
              </div>
            </li>
            <li>
              Click <strong>Load unpacked</strong> in Chrome and select the {localPath ? "copied " : ""}
              <code className="text-indigo-600 font-semibold">extension/</code> folder.
            </li>
            <li className="space-y-1.5">
              <span>
                Open any job or scholarship page, click the <strong>AutoApply AI Copilot</strong> icon, and verify Backend URL:
              </span>
              <div className="flex items-center gap-2 mt-1">
                <code className="flex-1 rounded bg-white border border-slate-200 px-2.5 py-1 text-[11px] text-emerald-700">
                  {backendUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyValue("backend", backendUrl)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white hover:bg-slate-100 border border-slate-200 text-[11px] text-slate-700 cursor-pointer"
                >
                  {copiedKey === "backend" ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copy
                </button>
              </div>
              {workspaceId && workspaceId !== "default" && (
                <div className="flex items-center gap-2 mt-1.5">
                  <code className="flex-1 rounded bg-white border border-slate-200 px-2.5 py-1 text-[11px] text-indigo-700">
                    Workspace Key: {workspaceId}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyValue("ws", workspaceId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white hover:bg-slate-100 border border-slate-200 text-[11px] text-slate-700 cursor-pointer"
                  >
                    {copiedKey === "ws" ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy
                  </button>
                </div>
              )}
            </li>
          </ol>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {targetUrl && (
            <a
              href={targetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs"
            >
              <span>Open Job Page &amp; Use Extension</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
