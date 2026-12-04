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
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
        speaking
          ? "bg-[#315c4c] text-white border-[#315c4c]"
          : "bg-white hover:border-[#315c4c] text-[#171717] hover:text-[#315c4c] border-[#d2cbba]"
      }`}
      aria-label={speaking ? "Stop reading aloud" : label}
    >
      {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      <span>{speaking ? "Stop" : label}</span>
    </button>
  );
}
