"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, FolderOpen, X } from "lucide-react";
import { BrandMark } from "./BrandLogo";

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
      if (document.documentElement.dataset.autoapplyExt === "connected") {
        setConnected(true);
      }
    };
    check();
    window.addEventListener("autoapply-ext-connected", check);
    window.postMessage({ type: "AUTOAPPLY_PING_EXTENSION" }, "*");
    return () => window.removeEventListener("autoapply-ext-connected", check);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14312a]/45 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-label="Install Chrome extension" className="w-full min-w-0 max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[16px] bg-white border border-[#e4dfd3] p-4 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandMark className="size-10" />
            <div>
              <h3 className="display text-lg text-[#171717]">
                Add AutoApply AI Copilot to Chrome
              </h3>
              <p className="text-xs text-[#6f7a74]">
                Auto-pairs with your AutoApply AI Profile and fills forms dynamically on any website.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#9aa39d] hover:text-[#171717] p-1 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {extConnected && (
          <div className="rounded-xl bg-[#efebe1] border border-[#315c4c]/30 p-3.5 text-xs text-[#14312a] flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-2">
              <Check className="h-4 w-4 text-[#315c4c]" />
              Extension Installed &amp; Auto-Synced to Your Session
            </span>
            <span className="eyebrow text-[10px] text-[#315c4c]">Ready</span>
          </div>
        )}

        {localPath ? (
          <div className="rounded-xl bg-[#efebe1] border border-[#d2cbba] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 text-[#14312a] font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <FolderOpen className="h-3.5 w-3.5 text-[#315c4c]" />
                Unpacked Extension Folder (Ready to Load)
              </span>
              {copiedKey === "ext_path" && (
                <span className="text-[11px] text-[#315c4c]">Copied to clipboard</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate rounded-lg bg-white border border-[#e4dfd3] px-2.5 py-1.5 font-mono text-[11px] text-[#171717]">
                {localPath}
              </code>
              <button
                type="button"
                onClick={() => copyValue("ext_path", localPath)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white font-semibold text-[11px] cursor-pointer shrink-0 transition"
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
          <div className="rounded-xl bg-[#efebe1] border border-[#e4dfd3] p-3.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#171717]">
              Load the <code className="font-mono text-[#315c4c] font-semibold">extension/</code> folder in Chrome:
            </span>
            <a
              href={repoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white font-semibold shrink-0 transition"
            >
              <span>Open Repo</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        <div className="rounded-xl bg-[#f7f5f0] border border-[#e4dfd3] p-4 space-y-3 text-xs text-[#6f7a74]">
          <ol className="list-decimal list-inside space-y-2.5 leading-relaxed">
            <li className="space-y-1.5">
              <span>
                Open a new Chrome tab, paste <code className="font-mono text-[#315c4c] font-semibold">chrome://extensions</code> into the address bar, and turn ON <strong className="text-[#171717]">Developer mode</strong>.
              </span>
              <div className="flex items-center gap-2 mt-1">
                <code className="flex-1 rounded-lg bg-white border border-[#e4dfd3] px-2.5 py-1 font-mono text-[11px] text-[#315c4c]">
                  chrome://extensions
                </code>
                <button
                  type="button"
                  onClick={() => copyValue("ext_url", "chrome://extensions")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[11px] text-[#171717] cursor-pointer"
                >
                  {copiedKey === "ext_url" ? (
                    <Check className="h-3 w-3 text-[#315c4c]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copy
                </button>
              </div>
            </li>
            <li>
              Click <strong className="text-[#171717]">Load unpacked</strong> in Chrome and select the {localPath ? "copied " : ""}
              <code className="font-mono text-[#315c4c] font-semibold">extension/</code> folder.
            </li>
            <li className="space-y-1.5">
              <span>
                Open any job or scholarship page, click the <strong className="text-[#171717]">AutoApply AI Copilot</strong> icon, and verify Backend URL:
              </span>
              <div className="flex items-center gap-2 mt-1">
                <code className="flex-1 rounded-lg bg-white border border-[#e4dfd3] px-2.5 py-1 font-mono text-[11px] text-[#315c4c]">
                  {backendUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyValue("backend", backendUrl)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[11px] text-[#171717] cursor-pointer"
                >
                  {copiedKey === "backend" ? (
                    <Check className="h-3 w-3 text-[#315c4c]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copy
                </button>
              </div>
              {workspaceId && workspaceId !== "default" && (
                <div className="flex items-center gap-2 mt-1.5">
                  <code className="flex-1 rounded-lg bg-white border border-[#e4dfd3] px-2.5 py-1 font-mono text-[11px] text-[#171717]">
                    Workspace Key: {workspaceId}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyValue("ws", workspaceId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:border-[#315c4c] border border-[#d2cbba] text-[11px] text-[#171717] cursor-pointer"
                  >
                    {copiedKey === "ws" ? (
                      <Check className="h-3 w-3 text-[#315c4c]" />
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#315c4c] hover:bg-[#14312a] text-white font-semibold text-xs transition"
            >
              <span>Open Job Page &amp; Use Extension</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-[#efebe1] hover:bg-[#e4dfd3] text-[#171717] text-xs font-semibold cursor-pointer transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
