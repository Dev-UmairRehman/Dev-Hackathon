"use client";

import { useState } from "react";
import { Bot, CheckCircle2, Loader2, Sparkles, Wand2 } from "lucide-react";

export function DemoCopilotBar({ formContainerId = "demo-portal-form" }: { formContainerId?: string }) {
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [missingList, setMissingList] = useState<string[]>([]);

  async function runInPageCopilot() {
    setBusy(true);
    setSummary(null);
    setMissingList([]);
    try {
      const root = document.getElementById(formContainerId) || document.body;
      const controls = Array.from(root.querySelectorAll("input, textarea, select"));
      const fields: Array<Record<string, unknown>> = [];
      let captchaFound = false;

      controls.forEach((node, index) => {
        const el = node as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
        const tag = el.tagName.toLowerCase();
        const type =
          tag === "select"
            ? "select"
            : tag === "textarea"
              ? "textarea"
              : ((el as HTMLInputElement).type || "text").toLowerCase();
        if (["hidden", "submit", "button", "reset"].includes(type)) return;
        if (el.getAttribute("data-applyos-captcha") === "true") {
          captchaFound = true;
          return;
        }

        const aid = `demo_field_${index}`;
        el.setAttribute("data-applyos-demo-id", aid);

        let label = "";
        if (el.id) {
          label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent?.trim() || "";
        }
        if (!label) {
          label = el.closest("label")?.textContent?.trim() || (el as HTMLInputElement).placeholder || el.name || el.id;
        }

        const options =
          tag === "select"
            ? Array.from((el as HTMLSelectElement).options)
                .map((o) => o.text.trim())
                .filter((t) => t && !/^select/i.test(t))
            : undefined;

        fields.push({
          id: aid,
          name: el.name || "",
          label,
          placeholder: (el as HTMLInputElement).placeholder || "",
          type,
          required: Boolean((el as HTMLInputElement).required),
          options,
          selectorHint: `${tag}${el.id ? "#" + el.id : ""}`,
        });
      });

      const res = await fetch("/api/agent/map-form", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: window.location.href,
          pageTitle: document.title,
          pageContextText: (root.textContent || "").replace(/\s+/g, " ").trim().slice(0, 4000),
          fields,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Copilot mapping failed");

      let filled = 0;
      const missing: string[] = [];

      for (const m of data.mappings || []) {
        const target = root.querySelector(`[data-applyos-demo-id="${CSS.escape(m.id)}"]`) as
          | HTMLInputElement
          | HTMLTextAreaElement
          | HTMLSelectElement
          | null;
        if (!target) continue;

        if (m.action === "manual_upload" || m.action === "ask_user" || !m.value) {
          target.style.outline = "2px solid #f59e0b";
          missing.push(m.label);
          continue;
        }

        const tag = target.tagName.toLowerCase();
        if (tag === "input" && (target as HTMLInputElement).type === "checkbox") {
          const want = m.value === "true" || m.value === "1" || m.value.toLowerCase() === "yes";
          if ((target as HTMLInputElement).checked !== want) {
            target.click();
          }
          filled++;
          target.style.outline = "2px solid #10b981";
          continue;
        }

        const proto =
          tag === "textarea"
            ? window.HTMLTextAreaElement.prototype
            : tag === "select"
              ? window.HTMLSelectElement.prototype
              : window.HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;

        let valToSet = m.value;
        if (tag === "select") {
          const opts = Array.from((target as HTMLSelectElement).options);
          const match = opts.find(
            (o) =>
              o.value.toLowerCase() === m.value.toLowerCase() ||
              o.text.trim().toLowerCase().includes(m.value.toLowerCase())
          );
          if (!match) {
            missing.push(m.label);
            continue;
          }
          valToSet = match.value;
        }

        if (setter) setter.call(target, valToSet);
        else target.value = valToSet;

        target.dispatchEvent(new Event("input", { bubbles: true }));
        target.dispatchEvent(new Event("change", { bubbles: true }));
        target.style.outline = "2px solid #10b981";
        filled++;
      }

      if (captchaFound) {
        const cap = root.querySelector('[data-applyos-captcha="true"]') as HTMLElement | null;
        if (cap) cap.style.outline = "2px solid #f59e0b";
        missing.push("Human Verification / CAPTCHA Gate (enter manually)");
      }

      setMissingList(missing);
      setSummary(
        `In-Page Copilot (${data.modelUsed}) mapped ${fields.length} live fields (${data.matchScore}% match) and autofilled ${filled} fields.`
      );
    } catch (err) {
      setSummary(`Error: ${err instanceof Error ? err.message : "Failed"}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-4 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Bot className="h-5 w-5 text-sky-400 shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>Live ApplyOS Copilot Demo Mode</span>
              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Use the ApplyOS Chrome Extension or click this button to preview live dynamic DOM mapping &amp; autofill right here.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={runInPageCopilot}
          disabled={busy}
          className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
          {busy ? "Mapping DOM Fields..." : "Run In-Page Copilot Preview"}
        </button>
      </div>

      {summary && (
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-3 py-2 text-xs text-emerald-300 flex items-start gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <div>{summary}</div>
            {missingList.length > 0 && (
              <div className="text-amber-300 mt-1">
                Flagged for human input (never hallucinated): {missingList.join(", ")}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
