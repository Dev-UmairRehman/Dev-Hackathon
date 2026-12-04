let currentTabId = null;
let lastInspection = null;
let lastResponse = null;

const backendInput = document.getElementById("backendUrl");
const workspaceInput = document.getElementById("workspaceKey");
const saveBackendBtn = document.getElementById("saveBackendBtn");
const inspectBtn = document.getElementById("inspectBtn");
const analyzePageBtn = document.getElementById("analyzePageBtn");
const fillBtn = document.getElementById("fillBtn");
const logBtn = document.getElementById("logBtn");
const statusBox = document.getElementById("statusBox");
const capabilityBox = document.getElementById("capabilityBox");
const captchaBox = document.getElementById("captchaBox");
const summaryCard = document.getElementById("summaryCard");
const fieldsContainer = document.getElementById("fieldsContainer");
const footerBar = document.getElementById("footerBar");
const connBadge = document.getElementById("connBadge");

chrome.storage.local.get(["applyosBackendUrl", "applyosWorkspaceKey"], (res) => {
  if (res.applyosBackendUrl) {
    backendInput.value = res.applyosBackendUrl;
  }
  if (res.applyosWorkspaceKey && workspaceInput) {
    workspaceInput.value = res.applyosWorkspaceKey;
  }
  if (res.applyosBackendUrl && res.applyosWorkspaceKey) {
    connBadge.textContent = "Auto-Paired";
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes.applyosBackendUrl?.newValue) {
    backendInput.value = changes.applyosBackendUrl.newValue;
  }
  if (changes.applyosWorkspaceKey?.newValue && workspaceInput) {
    workspaceInput.value = changes.applyosWorkspaceKey.newValue;
  }
  connBadge.textContent = "Auto-Paired";
});

saveBackendBtn.addEventListener("click", () => {
  const url = backendInput.value.trim().replace(/\/$/, "");
  const ws = workspaceInput ? workspaceInput.value.trim() : "";
  backendInput.value = url;
  chrome.storage.local.set({ applyosBackendUrl: url, applyosWorkspaceKey: ws }, () => {
    showStatus(`Settings saved (${url}${ws ? " · synced workspace" : ""}).`);
  });
});

function apiHeaders() {
  const headers = { "Content-Type": "application/json" };
  const ws = workspaceInput ? workspaceInput.value.trim() : "";
  if (ws) headers["X-ApplyOS-Workspace"] = ws;
  return headers;
}

function showStatus(msg) {
  statusBox.textContent = msg;
  statusBox.classList.remove("hidden");
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0];
}

async function ensureContentScript(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: "APPLYOS_INSPECT" });
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"],
    });
    return await chrome.tabs.sendMessage(tabId, { type: "APPLYOS_INSPECT" });
  }
}

inspectBtn.addEventListener("click", async () => {
  inspectBtn.disabled = true;
  showStatus("Inspecting live page DOM & mapping with ApplyOS Gemini Agent...");
  fieldsContainer.innerHTML = "";
  capabilityBox.classList.add("hidden");
  captchaBox.classList.add("hidden");

  try {
    const tab = await getActiveTab();
    if (!tab || !tab.id) throw new Error("No active browser tab found.");
    currentTabId = tab.id;

    const inspectRes = await ensureContentScript(tab.id);
    if (!inspectRes?.ok) throw new Error("Could not inspect page fields.");
    lastInspection = inspectRes.payload;

    if (!lastInspection.fields || lastInspection.fields.length === 0) {
      showStatus(
        "No active form inputs detected on this page — automatically analyzing job description & preparing tailored Copilot answers..."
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
    lastResponse = data;

    connBadge.textContent = data.mode === "gemini" ? "Gemini Live" : "Offline Mode";

    capabilityBox.textContent = `${data.capability.mode.toUpperCase()}: ${data.capability.reason}`;
    capabilityBox.classList.remove("hidden");

    if (lastInspection.captchaDetected) {
      captchaBox.textContent =
        "Human Verification / CAPTCHA detected on this page. ApplyOS will fill permitted fields and pause so you complete verification manually.";
      captchaBox.classList.remove("hidden");
    }

    document.getElementById("oppTitle").textContent = data.opportunityTitle;
    document.getElementById("oppOrg").textContent = data.organizationName;
    document.getElementById("matchScore").textContent = `${data.matchScore}% Fit`;
    document.getElementById("matchNote").textContent = data.matchNote;

    const mappings = data.mappings || [];
    const matchedCount = mappings.filter((m) => m.source !== "needs_user_input" && m.value).length;
    const attentionCount = mappings.length - matchedCount;

    document.getElementById("statDetected").textContent = `${mappings.length} fields detected`;
    document.getElementById("statMatched").textContent = `${matchedCount} mapped`;
    document.getElementById("statAttention").textContent = `${attentionCount} need input`;
    summaryCard.classList.remove("hidden");

    renderMappings(mappings);

    footerBar.classList.remove("hidden");
    fillBtn.disabled = data.capability.mode === "copilot_only";
    if (data.capability.mode === "copilot_only") {
      fillBtn.textContent = "Autofill Disabled on Restricted Site (Use Copy Buttons)";
    } else {
      fillBtn.textContent = "Fill Permitted Fields on Page";
    }

    showStatus(
      `Analysis complete (${data.modelUsed}). Review answers below before filling.`
    );
  } catch (err) {
    showStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    inspectBtn.disabled = false;
  }
});

async function runJobPageAnalysis(existingInspection) {
  analyzePageBtn.disabled = true;
  showStatus("Reading visible page text in your tab & running Eligibility + Preparation Agents...");
  fieldsContainer.innerHTML = "";
  capabilityBox.classList.add("hidden");

  try {
    let inspection = existingInspection;
    if (!inspection) {
      const tab = await getActiveTab();
      if (!tab || !tab.id) throw new Error("No active browser tab found.");
      currentTabId = tab.id;
      const inspectRes = await ensureContentScript(tab.id);
      if (!inspectRes?.ok) throw new Error("Could not read active tab.");
      inspection = inspectRes.payload;
    }
    lastInspection = inspection;

    const baseUrl = backendInput.value.trim().replace(/\/$/, "");
    const analyzeRes = await fetch(`${baseUrl}/api/agent/analyze`, {
      method: "POST",
      headers: apiHeaders(),
      credentials: "include",
      body: JSON.stringify({
        url: lastInspection.url,
        rawText: lastInspection.pageContextText,
      }),
    });
    const analyzeData = await analyzeRes.json();
    if (!analyzeRes.ok) throw new Error(analyzeData.error || "Analysis failed");

    const opp = analyzeData.opportunity;
    const prepRes = await fetch(`${baseUrl}/api/agent/prepare`, {
      method: "POST",
      headers: apiHeaders(),
      credentials: "include",
      body: JSON.stringify({ opportunity: opp }),
    });
    const prepData = await prepRes.json();
    if (!prepRes.ok) throw new Error(prepData.error || "Preparation failed");

    const app = prepData.application;
    connBadge.textContent = analyzeData.mode === "gemini" ? "Gemini Live" : "Offline Mode";
    capabilityBox.textContent = `${opp.capabilityMode.toUpperCase()}: ${opp.capabilityNote}`;
    capabilityBox.classList.remove("hidden");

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
        evidenceNote: "Saved to your ApplyOS Approval Queue",
        action: "ask_user",
      },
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
      mappings: copyMappings,
    };
    renderMappings(copyMappings);
    footerBar.classList.remove("hidden");
    fillBtn.disabled = true;
    fillBtn.textContent = "Copy Answers Above or Click Apply on Page";

    showStatus(
      `Saved "${opp.title}" (${opp.matchScore}% match) & prepared tailored answers in your ApplyOS Dashboard!`
    );
  } catch (err) {
    showStatus(`Analyze error: ${err instanceof Error ? err.message : String(err)}`);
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
    else input.rows = 3;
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

    const copyBtn = document.createElement("button");
    copyBtn.className = "copy-btn";
    copyBtn.textContent = "Copy Answer";
    copyBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(input.value || "");
      copyBtn.textContent = "Copied!";
      setTimeout(() => (copyBtn.textContent = "Copy Answer"), 1200);
    });

    card.appendChild(head);
    card.appendChild(input);
    card.appendChild(note);
    card.appendChild(copyBtn);
    fieldsContainer.appendChild(card);
  });
}

fillBtn.addEventListener("click", async () => {
  if (!currentTabId || !lastResponse) return;
  try {
    const res = await chrome.tabs.sendMessage(currentTabId, {
      type: "APPLYOS_FILL",
      mappings: lastResponse.mappings,
    });
    if (res?.ok) {
      const { filledCount, verifiedCount, skipped } = res.result;
      showStatus(
        `Filled ${filledCount} fields (${verifiedCount} verified in page DOM).${
          skipped.length ? ` Needs manual attention: ${skipped.join(", ")}.` : " Review on page, complete any verification, and submit when ready!"
        }`
      );
    }
  } catch (err) {
    showStatus(`Fill error: ${err instanceof Error ? err.message : String(err)}`);
  }
});

logBtn.addEventListener("click", async () => {
  if (!lastResponse || !lastInspection) return;
  logBtn.disabled = true;
  try {
    const baseUrl = backendInput.value.trim().replace(/\/$/, "");
    const answers = (lastResponse.mappings || [])
      .filter((m) => m.value)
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
        url: lastInspection.url,
        status: "submitted",
        matchScore: lastResponse.matchScore,
        fieldsTotal: (lastResponse.mappings || []).length,
        fieldsCompleted: answers.length,
        unverifiedCount: (lastResponse.mappings || []).length - answers.length,
        answers,
        notes: "Submitted via ApplyOS Chrome Extension Copilot after human review.",
      }),
    });
    if (!res.ok) throw new Error("Failed to log submission");
    showStatus("Approved submission logged to ApplyOS Dashboard & synced to Smart Memory!");
  } catch (err) {
    showStatus(`Log error: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    logBtn.disabled = false;
  }
});
