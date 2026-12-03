"use client";

import { useEffect, useState } from "react";
import { Brain, Plus, Trash2 } from "lucide-react";
import type { SmartMemoryItem } from "@/lib/types";

export default function SmartMemoryPage() {
  const [items, setItems] = useState<SmartMemoryItem[]>([]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [category, setCategory] = useState<SmartMemoryItem["category"]>("motivation");

  async function loadMemory() {
    const res = await fetch("/api/memory");
    const data = await res.json();
    setItems(data.memory || []);
  }

  useEffect(() => {
    loadMemory();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim() || !answer.trim()) return;
    const res = await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        canonicalQuestion: question.trim(),
        approvedAnswer: answer.trim(),
        category,
      }),
    });
    if (res.ok) {
      setQuestion("");
      setAnswer("");
      loadMemory();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Brain className="h-6 w-6 text-purple-400" />
          Smart Application Memory
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Every answer you approve or refine is remembered here so ApplyOS automatically reuses your preferred phrasing across future applications.
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-3"
      >
        <div className="text-sm font-semibold text-white">Teach ApplyOS a New Approved Answer</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Common question (e.g. Why are you interested in remote AI roles?)"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="sm:col-span-2 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as SmartMemoryItem["category"])}
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
          >
            <option value="motivation">Motivation / Why Us</option>
            <option value="experience">Experience / Projects</option>
            <option value="scholarship">Scholarship / Impact</option>
            <option value="eligibility">Eligibility / Availability</option>
            <option value="other">Other</option>
          </select>
        </div>
        <textarea
          rows={3}
          placeholder="Your approved, verified answer..."
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-slate-950 text-xs font-semibold cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Save to Smart Memory
        </button>
      </form>

      <div className="space-y-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl bg-slate-900/70 border border-slate-800 p-4 flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 text-[10px] font-semibold uppercase">
                  {item.category}
                </span>
                <span className="text-sm font-semibold text-white">{item.canonicalQuestion}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{item.approvedAnswer}</p>
              <div className="text-[11px] text-slate-500">
                Match regex: <code>{item.questionPattern}</code> · Used {item.usageCount} time(s)
              </div>
            </div>
            <button
              onClick={async () => {
                await fetch(`/api/memory?id=${encodeURIComponent(item.id)}`, {
                  method: "DELETE",
                });
                loadMemory();
              }}
              className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
              title="Delete memory item"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
