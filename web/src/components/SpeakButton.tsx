"use client";

import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

export function SpeakButton({
  text,
  label = "Read Aloud",
}: {
  text: string;
  label?: string;
}) {
  const [speaking, setSpeaking] = useState(false);

  function toggleSpeak() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  }

  return (
    <button
      type="button"
      onClick={toggleSpeak}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer transition ${
        speaking
          ? "bg-purple-500/20 text-purple-200 border-purple-500/40"
          : "bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-slate-700"
      }`}
      aria-label={speaking ? "Stop reading aloud" : label}
    >
      {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      <span>{speaking ? "Stop" : label}</span>
    </button>
  );
}
