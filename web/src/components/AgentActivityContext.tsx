"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertCircle, Bot, CheckCircle2, Loader2, X } from "lucide-react";

export interface AgentActivityItem {
  id: string;
  agentName: string;
  detail: string;
  status: "running" | "done" | "error";
  startedAt: number;
}

interface AgentActivityContextValue {
  activities: AgentActivityItem[];
  startAgent: (agentName: string, detail: string) => string;
  completeAgent: (
    id: string,
    agentName: string,
    detail: string,
    status?: "done" | "error",
    autoHideMs?: number
  ) => void;
  dismissAgent: (id: string) => void;
  runWithAgent: <T>(
    opts: {
      agentName: string;
      runningDetail: string;
      completedDetail?: string | ((result: T) => string);
      autoHideMs?: number;
    },
    task: () => Promise<T>
  ) => Promise<T>;
}

const AgentActivityContext = createContext<AgentActivityContextValue | null>(null);

export function AgentActivityProvider({ children }: { children: React.ReactNode }) {
  const [activities, setActivities] = useState<AgentActivityItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissAgent = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setActivities((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const startAgent = useCallback((agentName: string, detail: string) => {
    const id = `agent_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setActivities((prev) => [
      ...prev.slice(-2),
      { id, agentName, detail, status: "running", startedAt: Date.now() },
    ]);
    return id;
  }, []);

  const completeAgent = useCallback(
    (
      id: string,
      agentName: string,
      detail: string,
      status: "done" | "error" = "done",
      autoHideMs = 4500
    ) => {
      const existing = timersRef.current.get(id);
      if (existing) clearTimeout(existing);

      setActivities((prev) => {
        const exists = prev.some((a) => a.id === id);
        if (!exists) {
          return [...prev.slice(-2), { id, agentName, detail, status, startedAt: Date.now() }];
        }
        return prev.map((a) => (a.id === id ? { ...a, agentName, detail, status } : a));
      });

      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setActivities((prev) => prev.filter((a) => a.id !== id));
      }, autoHideMs);
      timersRef.current.set(id, timer);
    },
    []
  );

  const runWithAgent = useCallback(
    async <T,>(
      opts: {
        agentName: string;
        runningDetail: string;
        completedDetail?: string | ((result: T) => string);
        autoHideMs?: number;
      },
      task: () => Promise<T>
    ): Promise<T> => {
      const id = startAgent(opts.agentName, opts.runningDetail);
      try {
        const result = await task();
        const msg =
          typeof opts.completedDetail === "function"
            ? opts.completedDetail(result)
            : opts.completedDetail || `${opts.agentName} completed its work cleanly.`;
        completeAgent(id, opts.agentName, msg, "done", opts.autoHideMs ?? 4500);
        return result;
      } catch (err) {
        completeAgent(
          id,
          opts.agentName,
          err instanceof Error ? err.message : `${opts.agentName} encountered an error.`,
          "error",
          5000
        );
        throw err;
      }
    },
    [startAgent, completeAgent]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  return (
    <AgentActivityContext.Provider
      value={{ activities, startAgent, completeAgent, dismissAgent, runWithAgent }}
    >
      {children}

      {activities.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
        >
          {activities.map((item) => {
            const isRunning = item.status === "running";
            const isError = item.status === "error";
            return (
              <div
                key={item.id}
                className={`pointer-events-auto rounded-[16px] border p-4 shadow-xl transition-all duration-200 ${
                  isError
                    ? "bg-[#fdf4f3] border-[#eccbc6] text-[#8d3329]"
                    : isRunning
                      ? "bg-[#14312a] border-[#315c4c] text-[#f7f5f0]"
                      : "bg-white border-[#c8a96b] text-[#171717]"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`size-8 rounded-[10px] flex items-center justify-center shrink-0 mt-0.5 ${
                      isError
                        ? "bg-[#9f3a2f] text-white"
                        : isRunning
                          ? "bg-[#315c4c] text-[#f7f5f0]"
                          : "bg-[#efebe1] text-[#315c4c]"
                    }`}
                  >
                    {isError ? (
                      <AlertCircle className="h-4 w-4" />
                    ) : isRunning ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#c8a96b]" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-[#315c4c]" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase tracking-[0.14em] flex items-center gap-1 ${
                          isError
                            ? "text-[#9f3a2f]"
                            : isRunning
                              ? "text-[#c8a96b]"
                              : "text-[#315c4c]"
                        }`}
                      >
                        <Bot className="h-3 w-3 shrink-0" />
                        {isError
                          ? "Agent Alert"
                          : isRunning
                            ? "Agent Working"
                            : "Agent Work Complete"}
                      </span>
                      <button
                        type="button"
                        onClick={() => dismissAgent(item.id)}
                        className={`p-0.5 rounded cursor-pointer ${
                          isRunning
                            ? "text-[#d9c29b] hover:text-white"
                            : "text-[#9aa39d] hover:text-[#171717]"
                        }`}
                        aria-label="Dismiss notification"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div
                      className={`text-xs font-bold mt-0.5 ${
                        isRunning ? "text-white" : isError ? "text-[#6e241c]" : "text-[#171717]"
                      }`}
                    >
                      {item.agentName}
                    </div>
                    <p
                      className={`text-[11px] leading-snug mt-0.5 ${
                        isRunning
                          ? "text-[#f7f5f0]/80"
                          : isError
                            ? "text-[#8d3329]"
                            : "text-[#6f7a74]"
                      }`}
                    >
                      {item.detail}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AgentActivityContext.Provider>
  );
}

export function useAgentActivity(): AgentActivityContextValue {
  const ctx = useContext(AgentActivityContext);
  if (!ctx) {
    throw new Error("useAgentActivity must be used inside AgentActivityProvider");
  }
  return ctx;
}
