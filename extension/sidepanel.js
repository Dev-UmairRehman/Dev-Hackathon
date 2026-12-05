let currentTabId = null;
let lastInspection = null;
let lastResponse = null;

const backendInput = document.getElementById("backendUrl");
const workspaceInput = document.getElementById("workspaceKey");
const saveBackendBtn = document.getElementById("saveBackendBtn");
const syncBtn = document.getElementById("syncBtn");
const workspaceHint = document.getElementById("workspaceHint");
const inspectBtn = document.getElementById("inspectBtn");
const analyzePageBtn = document.getElementById("analyzePageBtn");
const fillBtn = document.getElementById("fillBtn");
const logBtn = document.getElementById("logBtn");
const openAppsBtn = document.getElementById("openAppsBtn");
const statusBox = document.getElementById("statusBox");
const agentBanner = document.getElementById("agentBanner");
const agentBadge = document.getElementById("agentBadge");
const agentNameEl = document.getElementById("agentName");
const agentDetailEl = document.getElementById("agentDetail");
const agentCloseBtn = document.getElementById("agentCloseBtn");
let agentHideTimer = null;
const capabilityBox = document.getElementById("capabilityBox");
const captchaBox = document.getElementById("captchaBox");
const missingBox = document.getElementById("missingBox");
const summaryCard = document.getElementById("summaryCard");
const fieldsContainer = document.getElementById("fieldsContainer");
const footerBar = document.getElementById("footerBar");
const connBadge = document.getElementById("connBadge");

function updateWorkspaceUi(ws) {
  if (ws && ws !== "default") {
    connBadge.textContent = "Auto-Paired";
    if (workspaceHint) {
      workspaceHint.textContent = `Connected to Profile workspace: ${ws}`;
    }
  } else if (workspaceHint) {
    workspaceHint.textContent = "Not paired yet — open AutoApply Profile tab or click Sync";
  }
}

async function syncWorkspaceSession(quiet = false) {
  try {
    let baseUrl = backendInput.value.trim().replace(/\/$/, "");
    if (chrome.tabs?.query) {
      const openAppTabs = await chrome.tabs
        .query({
          url: ["https://autoapply-ai-agent.vercel.app/*", "http://localhost:3000/*"],
        })
        .catch(() => []);
      if (openAppTabs && openAppTabs[0]?.url) {
        const origin = new URL(openAppTabs[0].url).origin;
        if (!quiet || !baseUrl) {
          baseUrl = origin;
          backendInput.value = baseUrl;
        }
      }
    }

    const res = await fetch(`${baseUrl}/api/extension/info`, {
      credentials: "include",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const info = await res.json();
    const fetchedWs = String(info.workspaceId || "").trim();
    const currentWs = workspaceInput ? workspaceInput.value.trim() : "";

    if (fetchedWs && fetchedWs !== "default") {
      if (workspaceInput) workspaceInput.value = fetchedWs;
      chrome.storage.local.set({
        autoapplyBackendUrl: baseUrl,
        autoapplyWorkspaceKey: fetchedWs,
      });
      updateWorkspaceUi(fetchedWs);
      if (!quiet) showStatus(`Synced AutoApply AI workspace (${fetchedWs}).`);
    } else if (currentWs) {
      updateWorkspaceUi(currentWs);
      if (!quiet) showStatus(`Using saved workspace key (${currentWs}).`);
    } else if (!quiet) {
      showStatus("Open your AutoApply AI Profile tab once so Chrome pairs your session key, then click Sync.");
    }
  } catch (err) {
    if (!quiet) {
      showStatus(`Sync error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

chrome.storage.local.get(["autoapplyBackendUrl", "autoapplyWorkspaceKey"], (res) => {
  if (res.autoapplyBackendUrl) {
    backendInput.value = res.autoapplyBackendUrl;
  }
  if (res.autoapplyWorkspaceKey && workspaceInput) {
    workspaceInput.value = res.autoapplyWorkspaceKey;
  }
  updateWorkspaceUi(res.autoapplyWorkspaceKey || "");
  syncWorkspaceSession(true);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes.autoapplyBackendUrl?.newValue) {
    backendInput.value = changes.autoapplyBackendUrl.newValue;
  }
  if (changes.autoapplyWorkspaceKey?.newValue && workspaceInput) {
    workspaceInput.value = changes.autoapplyWorkspaceKey.newValue;
  }
  updateWorkspaceUi(workspaceInput ? workspaceInput.value.trim() : "");
});

saveBackendBtn.addEventListener("click", () => {
  const url = backendInput.value.trim().replace(/\/$/, "");
  const ws = workspaceInput ? workspaceInput.value.trim() : "";
  backendInput.value = url;
  chrome.storage.local.set({ autoapplyBackendUrl: url, autoapplyWorkspaceKey: ws }, () => {
    updateWorkspaceUi(ws);
    showStatus(`Settings saved (${url}${ws ? " · synced workspace" : ""}).`);
  });
});

if (syncBtn) {
  syncBtn.addEventListener("click", () => syncWorkspaceSession(false));
}

if (openAppsBtn) {
  openAppsBtn.addEventListener("click", () => {
    const baseUrl = backendInput.value.trim().replace(/\/$/, "");
    const target = lastResponse?.applicationId
      ? `${baseUrl}/applications?selected=${encodeURIComponent(lastResponse.applicationId)}`
      : `${baseUrl}/applications`;
    chrome.tabs.create({ url: target });
  });
}

function renderMissingBox(missingItems, baseUrl) {
  if (!missingBox) return;
  const cleaned = Array.from(
    new Set((missingItems || []).map((s) => String(s || "").trim()).filter(Boolean))
  );
  if (cleaned.length === 0) {
    missingBox.classList.add("hidden");
    missingBox.innerHTML = "";
    return;
  }
  missingBox.innerHTML = "";
  const msgDiv = document.createElement("div");
  msgDiv.textContent = `Missing in Profile: ${cleaned.join(", ")} — upload this file in your Profile tab so AutoApply AI can attach it.`;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "link-btn";
  btn.textContent = "Open Profile to Upload →";
  btn.addEventListener("click", () => {
    chrome.tabs.create({ url: `${baseUrl}/profile` });
  });
  missingBox.appendChild(msgDiv);
  missingBox.appendChild(btn);
  missingBox.classList.remove("hidden");
}

function apiHeaders() {
  const headers = { "Content-Type": "application/json" };
  const ws = workspaceInput ? workspaceInput.value.trim() : "";
  if (ws) headers["X-AutoApply-Workspace"] = ws;
  return headers;
}

function showStatus(msg) {
  statusBox.textContent = msg;
  statusBox.classList.remove("hidden");
}

function hideAgentBanner() {
  if (agentHideTimer) {
    clearTimeout(agentHideTimer);
    agentHideTimer = null;
  }
  if (agentBanner) {
    agentBanner.classList.add("hidden");
    agentBanner.classList.remove("is-running", "is-done", "is-error");
  }
}

if (agentCloseBtn) {
  agentCloseBtn.addEventListener("click", hideAgentBanner);
}

function startAgentBanner(name, detail) {
  if (!agentBanner) return;
  if (agentHideTimer) {
    clearTimeout(agentHideTimer);
    agentHideTimer = null;
  }
  agentBanner.classList.remove("hidden", "is-done", "is-error");
  agentBanner.classList.add("is-running");
  if (agentBadge) agentBadge.textContent = "Agent Working";
  if (agentNameEl) agentNameEl.textContent = name;
  if (agentDetailEl) agentDetailEl.textContent = detail || "Executing agent task...";
}

function completeAgentBanner(name, detail, isError = false, autoHideMs = 4500) {
  if (!agentBanner) return;
  if (agentHideTimer) {
    clearTimeout(agentHideTimer);
    agentHideTimer = null;
  }
  agentBanner.classList.remove("hidden", "is-running", "is-done", "is-error");
  agentBanner.classList.add(isError ? "is-error" : "is-done");
  if (agentBadge) {
    agentBadge.textContent = isError ? "Agent Issue" : "Agent Work Complete";
  }
  if (agentNameEl) agentNameEl.textContent = name;
  if (agentDetailEl) {
    agentDetailEl.textContent =
      detail || (isError ? "Agent stopped with an error." : `${name} completed its work.`);
  }
  agentHideTimer = setTimeout(hideAgentBanner, autoHideMs);
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const active = tabs.find((t) => t.active);
  if (
    active &&
    active.url &&
    !/^(chrome|edge|about|devtools|chrome-extension):/i.test(active.url)
  ) {
    return active;
  }
  const webTab = tabs
    .filter((t) => t.url && /^https?:\/\//i.test(t.url))
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
  if (webTab) return webTab;
  throw new Error(
    "Open a regular job or application webpage tab (http/https) first, then click Inspect again."
  );
}

function parseFrameFieldId(compositeId) {
  const match = String(compositeId || "").match(/^f(\d+)::(.*)$/);
  if (match) {
    return { frameId: Number(match[1]), localId: match[2] };
  }
  return { frameId: 0, localId: String(compositeId || "") };
}

async function inspectAllFrames(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["content.js"],
    });
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"],
    });
  }

  let frameResults = [];
  try {
    frameResults = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => (window.__autoapplyCopilot ? window.__autoapplyCopilot.extractFormSchema() : null),
    });
  } catch {
    frameResults = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => (window.__autoapplyCopilot ? window.__autoapplyCopilot.extractFormSchema() : null),
    });
  }

  const valid = frameResults.filter((r) => r && r.result);
  if (valid.length === 0) {
    throw new Error("Could not read this browser tab. Make sure it is a standard web page.");
  }

  const topFrame = valid.find((r) => r.frameId === 0 || r.result.isTopFrame) || valid[0];
  const mergedFields = [];
  const contextParts = [];
  let captchaDetected = false;
  let loginRequired = false;
  let hasNextStep = false;

  for (const fr of valid) {
    const data = fr.result;
    if (data.captchaDetected) captchaDetected = true;
    if (data.loginRequired) loginRequired = true;
    if (data.hasNextStep) hasNextStep = true;
    if (data.pageContextText) contextParts.push(data.pageContextText);

    for (const f of data.fields || []) {
      mergedFields.push({
        ...f,
        id: `f${fr.frameId}::${f.id}`,
      });
    }
  }

  return {
    url: topFrame.result.url,
    pageTitle: topFrame.result.pageTitle,
    pageContextText: contextParts.join("\n").slice(0, 7500),
    captchaDetected,
    loginRequired,
    hasNextStep,
    fields: mergedFields,
  };
}

inspectBtn.addEventListener("click", async () => {
  inspectBtn.disabled = true;
  startAgentBanner(
    "Dynamic Form Copilot Agent",
    "Scanning open browser tab & frames to detect inputs and map verified Profile data..."
  );
  showStatus("Dynamic Form Copilot Agent inspecting live page & embedded frames...");
  fieldsContainer.innerHTML = "";
  capabilityBox.classList.add("hidden");
  capabilityBox.classList.remove("restricted");
  captchaBox.classList.add("hidden");
  if (missingBox) missingBox.classList.add("hidden");
  if (openAppsBtn) openAppsBtn.classList.add("hidden");

  try {
    const tab = await getActiveTab();
    if (!tab || !tab.id) throw new Error("No active browser tab found.");
    currentTabId = tab.id;

    lastInspection = await inspectAllFrames(tab.id);

    if (lastInspection.loginRequired && lastInspection.fields.length === 0) {
      completeAgentBanner(
        "Dynamic Form Copilot Agent",
        "Login gate detected — sign in manually first, then run inspect again.",
        false,
        4500
      );
      showStatus(
        "Login screen detected (AutoApply AI never reads passwords). Sign in inside this tab first, then click Inspect again."
      );
      return;
    }

    if (!lastInspection.fields || lastInspection.fields.length === 0) {
      showStatus(
        "No active form inputs detected on this page — switching to Eligibility & Application Prep Agents..."
      );
      await runJobPageAnalysis(lastInspection);
      return;
    }

    const baseUrl = backendInput.value.trim().replace(/\/$/, "");
    const apiRes = await fetch(`${baseUrl}/api/agent/map-form`, {
      method: "POST",
      headers: apiHeaders(),
      credentials: "include",
      body: JSON.stringify(lastInspection),
    });

    const data = await apiRes.json();
    if (!apiRes.ok) throw new Error(data.error || "Mapping failed");
    lastResponse = { ...data, url: lastInspection.url };

    connBadge.textContent = data.mode === "gemini" ? "Gemini Live" : "Fallback Mode";

    const isRestrictedSite =
      data.capability.mode === "copilot_only" || data.capability.automationAllowed === false;
    if (isRestrictedSite) {
      capabilityBox.classList.add("restricted");
      capabilityBox.textContent = `SAFE COPILOT MODE (${data.capability.domain}): ${data.capability.reason}`;
    } else {
      capabilityBox.textContent = `${data.capability.mode.toUpperCase()} (${data.capability.domain}): ${data.capability.reason}`;
    }
    capabilityBox.classList.remove("hidden");

    const warnings = [];
    if (lastInspection.loginRequired) {
      warnings.push("Password / Auth field ignored for security.");
    }
    if (lastInspection.captchaDetected) {
      warnings.push(
        "Human Verification / CAPTCHA detected — AutoApply AI will fill permitted fields and pause so you complete verification manually."
      );
    }
    if (lastInspection.hasNextStep) {
      warnings.push(
        "Multi-step form detected — after filling this step, click Next on the page and click Inspect again."
      );
    }
    if (warnings.length > 0) {
      captchaBox.textContent = warnings.join(" ");
      captchaBox.classList.remove("hidden");
    }

    document.getElementById("oppTitle").textContent = data.opportunityTitle;
    document.getElementById("oppOrg").textContent = data.organizationName;
    document.getElementById("matchScore").textContent = `${data.matchScore}% Fit`;
    document.getElementById("matchNote").textContent = data.matchNote;

    const mappings = data.mappings || [];
    const matchedCount = mappings.filter((m) => m.source !== "needs_user_input" && m.value).length;
    const attentionCount = mappings.length - matchedCount;
    const missingUploadLabels = mappings
      .filter((m) => m.action === "manual_upload")
      .map((m) => m.label);
    renderMissingBox(missingUploadLabels, baseUrl);

    document.getElementById("statDetected").textContent = `${mappings.length} fields detected`;
    document.getElementById("statMatched").textContent = `${matchedCount} mapped`;
    document.getElementById("statAttention").textContent = `${attentionCount} need input`;
    summaryCard.classList.remove("hidden");

    renderMappings(mappings);

    footerBar.classList.remove("hidden");
    fillBtn.disabled = isRestrictedSite;
    if (isRestrictedSite) {
      fillBtn.textContent = "Restricted Platform Safe Mode (Use Copy / Focus Buttons)";
      logBtn.textContent = "I Submitted Manually — Log to Dashboard";
    } else {
      fillBtn.textContent = "Fill Permitted Fields on Page";
      logBtn.textContent = lastInspection.captchaDetected
        ? "Verify CAPTCHA & Log Submission"
        : "Approve, Submit Form & Log Submission";
    }

    completeAgentBanner(
      "Dynamic Form Copilot Agent",
      `Completed work: mapped ${matchedCount} of ${mappings.length} form fields (${data.modelUsed}).`,
      false,
      4500
    );
    showStatus(
      `Dynamic Form Copilot Agent completed work (${data.modelUsed}). Review answers below before filling.`
    );
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    completeAgentBanner("Dynamic Form Copilot Agent", errMsg, true, 5000);
    showStatus(`Error: ${errMsg}`);
  } finally {
    inspectBtn.disabled = false;
  }
});

async function runJobPageAnalysis(existingInspection) {
  analyzePageBtn.disabled = true;
  startAgentBanner(
    "Eligibility & Application Prep Agents",
    "Reading visible opportunity text from your active tab and drafting tailored CV & answers..."
  );
  showStatus("Eligibility & Application Prep Agents reading active tab & preparing tailored package...");
  fieldsContainer.innerHTML = "";
  capabilityBox.classList.add("hidden");
  capabilityBox.classList.remove("restricted");
  if (missingBox) missingBox.classList.add("hidden");
  if (openAppsBtn) openAppsBtn.classList.add("hidden");

  try {
    let inspection = existingInspection;
    if (!inspection) {
      const tab = await getActiveTab();
      if (!tab || !tab.id) throw new Error("No active browser tab found.");
      currentTabId = tab.id;
      inspection = await inspectAllFrames(tab.id);
    }
    lastInspection = inspection;

    const baseUrl = backendInput.value.trim().replace(/\/$/, "");
    const res = await fetch(`${baseUrl}/api/agent/apply-link`, {
      method: "POST",
      headers: apiHeaders(),
      credentials: "include",
      body: JSON.stringify({
        url: lastInspection.url,
        rawText: lastInspection.pageContextText,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Analysis failed");

    const opp = data.opportunity;
    const app = data.application;
    const isRestricted = opp.capabilityMode === "copilot_only";
    connBadge.textContent = data.mode === "gemini" ? "Gemini Live" : "Fallback Mode";
    if (isRestricted) {
      capabilityBox.classList.add("restricted");
      capabilityBox.textContent = `SAFE COPILOT MODE (${opp.domain}): ${opp.capabilityNote}`;
    } else {
      capabilityBox.textContent = `${opp.capabilityMode.toUpperCase()}: ${opp.capabilityNote}`;
    }
    capabilityBox.classList.remove("hidden");

    const combinedMissing = [
      ...(opp.missingRequiredUploads || []),
      ...(app.missingRequiredUploads || []),
    ];
    renderMissingBox(combinedMissing, baseUrl);

    document.getElementById("oppTitle").textContent = opp.title;
    document.getElementById("oppOrg").textContent = opp.organization;
    document.getElementById("matchScore").textContent = `${opp.matchScore}% Fit`;
    document.getElementById("matchNote").textContent = opp.matchSummary;
    document.getElementById("statDetected").textContent = `${opp.requirements?.length || 0} reqs checked`;
    document.getElementById("statMatched").textContent = `${app.answers?.length || 0} answers ready`;
    document.getElementById("statAttention").textContent = `${app.unverifiedCount || 0} gaps`;
    summaryCard.classList.remove("hidden");

    const copyMappings = [
      {
        id: "cover_letter",
        label: "Tailored Cover Letter",
        value: app.coverLetter,
        source: "ai_generated",
        confidence: 0.9,
        evidenceNote: "Saved to your AutoApply AI Applications Queue",
        action: "ask_user",
      },
      ...(app.tailoredCv
        ? [
            {
              id: "tailored_cv",
              label: "ATS Tailored CV / Resume",
              value: app.tailoredCv,
              source: "verified_profile",
              confidence: 0.95,
              evidenceNote: "Tailored exclusively from your verified Profile facts",
              action: "ask_user",
            },
          ]
        : []),
      ...(app.answers || []).map((a, idx) => ({
        id: `ans_${idx}`,
        label: a.question,
        value: a.answer,
        source: a.source,
        confidence: a.confidence,
        evidenceNote: a.evidenceNote,
        action: "ask_user",
      })),
    ];
    lastResponse = {
      opportunityTitle: opp.title,
      organizationName: opp.organization,
      matchScore: opp.matchScore,
      applicationId: app.id,
      url: lastInspection.url,
      capability: {
        mode: opp.capabilityMode,
        automationAllowed: !isRestricted,
        domain: opp.domain,
      },
      mappings: copyMappings,
    };
    renderMappings(copyMappings);
    footerBar.classList.remove("hidden");
    fillBtn.disabled = true;
    fillBtn.textContent = "Copy Answers Above & Apply on Page";
    logBtn.textContent = "I Submitted Manually — Log to Dashboard";
    if (openAppsBtn) openAppsBtn.classList.remove("hidden");

    completeAgentBanner(
      "Eligibility & Application Prep Agents",
      `Completed work: prepared "${opp.title}" (${opp.matchScore}% fit, ${data.modelUsed}).`,
      false,
      4500
    );
    showStatus(
      `Prepared "${opp.title}" (${opp.matchScore}% fit) with Tailored CV & Cover Letter (${data.modelUsed})!`
    );
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    completeAgentBanner("Eligibility & Application Prep Agents", errMsg, true, 5000);
    showStatus(`Analyze error: ${errMsg}`);
  } finally {
    analyzePageBtn.disabled = false;
  }
}

analyzePageBtn.addEventListener("click", () => runJobPageAnalysis(null));

function renderMappings(mappings) {
  fieldsContainer.innerHTML = "";
  mappings.forEach((item, idx) => {
    const card = document.createElement("div");
    card.className = "field-card";

    const head = document.createElement("div");
    head.className = "field-head";

    const nameSpan = document.createElement("span");
    nameSpan.className = "field-name";
    nameSpan.textContent = item.label || item.id;

    const tagSpan = document.createElement("span");
    tagSpan.className = `src-tag src-${item.source}`;
    tagSpan.textContent = item.source.replace(/_/g, " ");

    head.appendChild(nameSpan);
    head.appendChild(tagSpan);

    const input =
      (item.value && item.value.length > 75) || item.action === "ask_user"
        ? document.createElement("textarea")
        : document.createElement("input");
    if (input.tagName === "INPUT") input.type = "text";
    else input.rows = item.id === "tailored_cv" ? 5 : 3;
    input.value = item.value || "";
    input.placeholder =
      item.action === "manual_upload"
        ? "Upload document manually on page"
        : "Enter value if needed...";
    input.addEventListener("input", (e) => {
      lastResponse.mappings[idx].value = e.target.value;
      if (e.target.value.trim() && lastResponse.mappings[idx].action === "ask_user") {
        lastResponse.mappings[idx].action = "fill";
      }
    });

    const note = document.createElement("div");
    note.className = "evidence-note";
    note.textContent = item.evidenceNote;

    const actionsRow = document.createElement("div");
    actionsRow.className = "card-actions";

    const copyBtn = document.createElement("button");
    copyBtn.className = "copy-btn";
    copyBtn.textContent = "Copy Answer";
    copyBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(input.value || "");
      copyBtn.textContent = "Copied!";
      setTimeout(() => (copyBtn.textContent = "Copy Answer"), 1200);
    });
    actionsRow.appendChild(copyBtn);

    if (/^f\d+::/.test(item.id || "") && currentTabId) {
      const focusBtn = document.createElement("button");
      focusBtn.className = "copy-btn";
      focusBtn.textContent = "Focus Field";
      focusBtn.addEventListener("click", () => {
        const { frameId, localId } = parseFrameFieldId(item.id);
        chrome.scripting
          .executeScript({
            target: { tabId: currentTabId, frameIds: [frameId] },
            func: (fid) => window.__autoapplyCopilot && window.__autoapplyCopilot.focusField(fid),
            args: [localId],
          })
          .catch(() => {});
      });
      actionsRow.appendChild(focusBtn);
    }

    card.appendChild(head);
    card.appendChild(input);
    card.appendChild(note);
    card.appendChild(actionsRow);
    fieldsContainer.appendChild(card);
  });
}

fillBtn.addEventListener("click", async () => {
  if (!currentTabId || !lastResponse) return;
  if (lastResponse.capability?.automationAllowed === false || lastResponse.capability?.mode === "copilot_only") {
    showStatus("This platform supports copy-ready answers only. Complete the application manually.");
    return;
  }
  fillBtn.disabled = true;
  startAgentBanner(
    "Form Autofill & Attachment Agent",
    "Filling permitted fields and attaching matched Profile files onto this page..."
  );
  try {
    const baseUrl = backendInput.value.trim().replace(/\/$/, "");
    const missingUploads = (lastResponse.mappings || [])
      .filter((m) => m.action === "manual_upload")
      .map((m) => m.label);

    const enriched = await Promise.all(
      (lastResponse.mappings || []).map(async (m) => {
        if (!m.vaultDocId) return m;
        try {
          const docRes = await fetch(
            `${baseUrl}/api/vault/documents?downloadId=${encodeURIComponent(m.vaultDocId)}`,
            { headers: apiHeaders(), credentials: "include" }
          );
          if (docRes.ok) {
            const docJson = await docRes.json();
            if (docJson.document?.rawBase64) {
              return {
                ...m,
                fileBase64: docJson.document.rawBase64,
                fileMimeType: docJson.document.mimeType,
                fileName: docJson.document.name,
              };
            }
          }
        } catch {
          // ignore doc download error
        }
        return m;
      })
    );

    const byFrame = new Map();
    for (const m of enriched) {
      const { frameId, localId } = parseFrameFieldId(m.id);
      if (!byFrame.has(frameId)) byFrame.set(frameId, []);
      byFrame.get(frameId).push({ ...m, id: localId });
    }

    let totalFilled = 0;
    let totalVerified = 0;
    const allSkipped = [];

    for (const [frameId, frameMappings] of byFrame.entries()) {
      const execRes = await chrome.scripting.executeScript({
        target: { tabId: currentTabId, frameIds: [frameId] },
        func: (items) =>
          window.__autoapplyCopilot
            ? window.__autoapplyCopilot.applyMappings(items)
            : { filledCount: 0, verifiedCount: 0, skipped: [] },
        args: [frameMappings],
      });
      const r = execRes?.[0]?.result;
      if (r) {
        totalFilled += r.filledCount || 0;
        totalVerified += r.verifiedCount || 0;
        if (Array.isArray(r.skipped)) allSkipped.push(...r.skipped);
      }
    }

    if (missingUploads.length > 0) {
      completeAgentBanner(
        "Form Autofill & Attachment Agent",
        `Filled ${totalFilled} fields (${totalVerified} verified). Missing in Profile: ${missingUploads.join(", ")}.`,
        false,
        4500
      );
      showStatus(
        `Filled ${totalFilled} fields (${totalVerified} verified). Missing in Profile: ${missingUploads.join(", ")} — upload it in your Profile tab so AutoApply AI can attach it.`
      );
    } else {
      completeAgentBanner(
        "Form Autofill & Attachment Agent",
        `Completed work: filled ${totalFilled} fields (${totalVerified} DOM-verified).`,
        false,
        4500
      );
      showStatus(
        `Filled ${totalFilled} fields (${totalVerified} verified in DOM).${
          allSkipped.length
            ? ` Needs input: ${allSkipped.join(", ")}.`
            : " Review page, complete any verification, and submit manually!"
        }`
      );
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    completeAgentBanner("Form Autofill & Attachment Agent", errMsg, true, 5000);
    showStatus(`Fill error: ${errMsg}`);
  } finally {
    fillBtn.disabled = lastResponse?.capability?.automationAllowed === false || lastResponse?.capability?.mode === "copilot_only";
  }
});

logBtn.addEventListener("click", async () => {
  if (!lastResponse || !lastInspection) return;
  logBtn.disabled = true;

  const isRestrictedSite =
    lastResponse.capability?.mode === "copilot_only" ||
    lastResponse.capability?.automationAllowed === false;
  const canSubmitPageForm =
    !isRestrictedSite &&
    Boolean(currentTabId) &&
    Array.isArray(lastInspection.fields) &&
    lastInspection.fields.length > 0 &&
    !lastInspection.captchaDetected;

  startAgentBanner(
    "Application Submission Agent",
    canSubmitPageForm
      ? `Submitting approved application form & logging "${lastResponse.opportunityTitle}"...`
      : `Logging approved application submission for "${lastResponse.opportunityTitle}"...`
  );

  try {
    let submitSummary = "Manual submission confirmed by user";
    if (canSubmitPageForm) {
      const frameIds = Array.from(
        new Set(
          (lastResponse.mappings || [])
            .map((m) => parseFrameFieldId(m.id).frameId)
            .filter((n) => Number.isFinite(n))
        )
      );
      if (frameIds.length === 0) frameIds.push(0);

      let submittedResult = null;
      let captchaBlocked = false;
      for (const frameId of frameIds) {
        const execRes = await chrome.scripting
          .executeScript({
            target: { tabId: currentTabId, frameIds: [frameId] },
            func: () =>
              window.__autoapplyCopilot && window.__autoapplyCopilot.submitForm
                ? window.__autoapplyCopilot.submitForm()
                : { submitted: false, reason: "copilot_not_injected" },
          })
          .catch(() => null);
        const resObj = execRes?.[0]?.result;
        if (resObj?.reason === "captcha_present") {
          captchaBlocked = true;
          break;
        }
        if (resObj?.submitted) {
          submittedResult = resObj;
          break;
        }
      }

      if (captchaBlocked) {
        captchaBox.textContent =
          "Human verification / CAPTCHA is present on this form. Complete it on the page, then click submit manually and log to Dashboard.";
        captchaBox.classList.remove("hidden");
        completeAgentBanner(
          "Application Submission Agent",
          "Paused for human CAPTCHA verification before submitting.",
          false,
          4500
        );
        showStatus("Paused for CAPTCHA — complete verification manually, then click submit on page.");
        return;
      }

      if (submittedResult?.submitted) {
        submitSummary = `Submitted application form (${submittedResult.controlText}) after human approval`;
      } else {
        submitSummary = "Logged approved application (submit button not auto-triggered or already submitted)";
      }
    }

    const baseUrl = backendInput.value.trim().replace(/\/$/, "");
    const answers = (lastResponse.mappings || [])
      .filter((m) => m.value && m.id !== "tailored_cv")
      .map((m) => ({
        question: m.label,
        answer: m.value,
        source: m.source,
        confidence: m.confidence,
        evidenceNote: m.evidenceNote,
      }));

    const res = await fetch(`${baseUrl}/api/applications`, {
      method: "POST",
      headers: apiHeaders(),
      credentials: "include",
      body: JSON.stringify({
        title: lastResponse.opportunityTitle,
        organization: lastResponse.organizationName,
        url: lastResponse.url || lastInspection.url,
        status: "submitted",
        matchScore: lastResponse.matchScore,
        fieldsTotal: (lastResponse.mappings || []).length,
        fieldsCompleted: answers.length,
        unverifiedCount: Math.max(0, (lastResponse.mappings || []).length - answers.length),
        answers,
        notes: `${submitSummary} via AutoApply AI Chrome Extension Copilot.`,
      }),
    });
    if (!res.ok) {
      const failure = await res.json().catch(() => ({}));
      throw new Error(failure.error || "Failed to log submission");
    }
    completeAgentBanner(
      "Application Submission Agent",
      `Completed work: ${canSubmitPageForm ? "submitted form & logged" : "logged"} "${lastResponse.opportunityTitle}".`,
      false,
      4500
    );
    showStatus(
      canSubmitPageForm
        ? `Application submitted & logged to AutoApply AI Dashboard (${submitSummary})!`
        : "Approved submission logged to AutoApply AI Applications!"
    );
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    completeAgentBanner("Application Submission Agent", errMsg, true, 5000);
    showStatus(`Log error: ${errMsg}`);
  } finally {
    logBtn.disabled = false;
  }
});
