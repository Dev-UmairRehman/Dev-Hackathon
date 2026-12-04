chrome.runtime.onInstalled.addListener(async () => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }

  // Auto-pair any already-open ApplyOS tabs immediately after install/reload
  try {
    const tabs = await chrome.tabs.query({
      url: ["http://localhost:3000/*", "https://*.vercel.app/*", "https://*.run.app/*"],
    });
    for (const tab of tabs) {
      if (tab.id) {
        chrome.scripting
          .executeScript({ target: { tabId: tab.id }, files: ["applyos-bridge.js"] })
          .catch(() => {});
      }
    }
  } catch {
    // Ignore tab query permission limits
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "APPLYOS_PAIR_SESSION") {
    const backendUrl = String(message.backendUrl || "").trim().replace(/\/$/, "");
    const workspaceId = String(message.workspaceId || "").trim();
    const payload = {};
    if (backendUrl) payload.applyosBackendUrl = backendUrl;
    if (workspaceId && workspaceId !== "default") payload.applyosWorkspaceKey = workspaceId;

    chrome.storage.local.set(payload, () => {
      sendResponse({ ok: true });
    });
    return true;
  }
  return false;
});

chrome.action.onClicked.addListener((tab) => {
  if (chrome.sidePanel && chrome.sidePanel.open && tab.id) {
    chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
  }
});
