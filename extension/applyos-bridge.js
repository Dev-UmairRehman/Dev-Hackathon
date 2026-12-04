(function () {
  if (!document.querySelector('meta[name="applyos-app"]')) return;

  async function pairWorkspace() {
    try {
      const res = await fetch("/api/extension/info", { credentials: "include" });
      if (!res.ok) return;
      const info = await res.json();
      chrome.runtime.sendMessage(
        {
          type: "APPLYOS_PAIR_SESSION",
          backendUrl: window.location.origin,
          workspaceId: info.workspaceId || "",
        },
        () => {
          document.documentElement.dataset.applyosExt = "connected";
          window.dispatchEvent(new CustomEvent("applyos-ext-connected"));
        }
      );
    } catch {
      // Ignore transient pair errors
    }
  }

  pairWorkspace();

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data) return;
    if (event.data.type === "APPLYOS_PING_EXTENSION") {
      pairWorkspace();
    }
  });
})();
