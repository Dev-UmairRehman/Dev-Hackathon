(function () {
  if (!document.querySelector('meta[name="autoapply-app"]')) return;

  async function pairWorkspace() {
    try {
      const res = await fetch("/api/extension/info", { credentials: "include" });
      if (!res.ok) return;
      const info = await res.json();
      chrome.runtime.sendMessage(
        {
          type: "AUTOAPPLY_PAIR_SESSION",
          backendUrl: window.location.origin,
          workspaceId: info.workspaceId || "",
        },
        () => {
          document.documentElement.dataset.autoapplyExt = "connected";
          window.dispatchEvent(new CustomEvent("autoapply-ext-connected"));
        }
      );
    } catch {
      // Ignore transient pair errors
    }
  }

  pairWorkspace();

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data) return;
    if (event.data.type === "AUTOAPPLY_PING_EXTENSION") {
      pairWorkspace();
    }
  });
})();
