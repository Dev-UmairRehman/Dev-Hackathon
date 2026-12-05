(() => {
  const elRegistry = new Map();

  function isVisible(el) {
    if (!el || typeof el.getBoundingClientRect !== "function") return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function querySelectorAllDeep(selector, root = document, out = [], seen = new Set()) {
    if (!root || seen.has(root)) return out;
    seen.add(root);

    try {
      const matched = root.querySelectorAll(selector);
      for (const el of matched) out.push(el);
    } catch {
      // Ignore invalid selector edge cases
    }

    try {
      const allNodes = root.querySelectorAll("*");
      for (const node of allNodes) {
        if (node.shadowRoot) {
          querySelectorAllDeep(selector, node.shadowRoot, out, seen);
        }
      }
    } catch {
      // Ignore closed/inaccessible nodes
    }
    return out;
  }

  function cleanNodeText(el) {
    if (!el) return "";
    return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function findLabelText(el) {
    const rootNode = el.getRootNode();
    if (el.id && rootNode && typeof rootNode.querySelector === "function") {
      try {
        const explicit = rootNode.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        const txt = cleanNodeText(explicit);
        if (txt) return txt;
      } catch {
        // ignore CSS.escape edge case
      }
    }

    const parentLabel = el.closest("label");
    if (parentLabel) {
      const clone = parentLabel.cloneNode(true);
      clone.querySelectorAll("input, select, textarea").forEach((n) => n.remove());
      const txt = cleanNodeText(clone);
      if (txt) return txt;
    }

    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();

    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const joined = labelledBy
        .split(/\s+/)
        .map((id) => cleanNodeText((rootNode && rootNode.getElementById ? rootNode.getElementById(id) : null) || document.getElementById(id)))
        .filter(Boolean)
        .join(" ");
      if (joined) return joined;
    }

    let node = el.parentElement;
    for (let depth = 0; depth < 5 && node; depth++, node = node.parentElement) {
      const candidate = node.querySelector(
        "label, legend, [data-test-form-element-label], [data-test-single-line-text-form-component] label, .fb-dash-form-element__label, .artdeco-text-input--label, [data-automation-id='formLabel'], .application-label, [data-qa='label'], [data-testid*='question'], [data-testid*='label'], .field-label, [role='heading'], h3, h4"
      );
      const txt = cleanNodeText(candidate);
      if (txt && txt.length < 180) return txt;
    }

    return el.placeholder || el.getAttribute("data-placeholder") || el.name || el.id || "";
  }

  function extractFormSchema() {
    elRegistry.clear();
    const controls = querySelectorAllDeep("input, textarea, select");
    const fields = [];
    const seenRadioNames = new Set();

    let loginRequired = false;
    let captchaDetected = Boolean(
      querySelectorAllDeep(
        'iframe[src*="recaptcha"], iframe[src*="turnstile"], iframe[src*="hcaptcha"], iframe[src*="arkose"], iframe[src*="funcaptcha"], [data-sitekey], [data-autoapply-captcha="true"]'
      ).length
    );

    if (!captchaDetected) {
      const bodySample = (document.body?.innerText || "").slice(0, 3000);
      if (/verify you are human|complete the captcha|checking your browser before accessing/i.test(bodySample)) {
        captchaDetected = true;
      }
    }

    controls.forEach((el, index) => {
      if (!isVisible(el)) return;
      const tag = el.tagName.toLowerCase();
      const inputType =
        tag === "select"
          ? "select"
          : tag === "textarea"
            ? "textarea"
            : (el.type || "text").toLowerCase();

      if (inputType === "password") {
        loginRequired = true;
        return;
      }

      if (["hidden", "submit", "button", "reset", "image"].includes(inputType)) {
        return;
      }

      // Skip sensitive OTP / payment inputs
      const metaHint = `${el.id} ${el.name} ${el.placeholder} ${el.autocomplete || ""}`.toLowerCase();
      if (/one-time-code|otp|cc-number|cc-csc|cvv|credit.?card|card.?number/i.test(metaHint)) {
        return;
      }

      const isCaptchaField =
        el.getAttribute("data-autoapply-captcha") === "true" ||
        /captcha|human.?check|turnstile/i.test(metaHint);

      if (isCaptchaField) {
        captchaDetected = true;
        return;
      }

      if (inputType === "radio") {
        const groupKey = el.name || `radio_${index}`;
        if (seenRadioNames.has(groupKey)) return;
        seenRadioNames.add(groupKey);

        const groupEls = el.name
          ? querySelectorAllDeep(`input[type="radio"][name="${CSS.escape(el.name)}"]`)
          : [el];

        const options = groupEls.map((r, rIdx) => {
          const rLabel = findLabelText(r) || r.value || `Option ${rIdx + 1}`;
          r.setAttribute("data-autoapply-radio-group", groupKey);
          r.setAttribute("data-autoapply-radio-label", rLabel);
          return rLabel;
        });

        const radioId = `radio_${groupKey}`;
        elRegistry.set(radioId, groupEls);

        const fieldset = el.closest("fieldset, div[role='radiogroup'], .fb-dash-form-element, div");
        const nonRadioLabel = Array.from(
          fieldset?.querySelectorAll(
            "legend, [data-test-form-element-label], .fb-dash-form-element__label, [role='heading'], label"
          ) || []
        ).find((node) => !node.querySelector('input[type="radio"]') && !node.closest('input[type="radio"]'));

        fields.push({
          id: radioId,
          name: groupKey,
          label: cleanNodeText(nonRadioLabel) || el.name || "Choice",
          placeholder: "",
          type: "radio",
          required: groupEls.some((r) => r.required),
          options,
          helperText: "",
          currentValue: groupEls.find((r) => r.checked)?.value || "",
          selectorHint: `input[name="${groupKey}"]`,
        });
        return;
      }

      const fieldId = el.getAttribute("data-autoapply-id") || `autoapply_field_${index}`;
      el.setAttribute("data-autoapply-id", fieldId);
      elRegistry.set(fieldId, el);

      const options =
        tag === "select"
          ? Array.from(el.options)
              .map((o) => o.text.trim() || o.value.trim())
              .filter((t) => t && !/^(--|select|choose)/i.test(t))
          : undefined;

      fields.push({
        id: fieldId,
        name: el.name || "",
        label: findLabelText(el),
        placeholder: el.placeholder || "",
        type: inputType,
        required: Boolean(el.required || el.getAttribute("aria-required") === "true"),
        options,
        helperText:
          inputType === "file" && el.getAttribute("accept")
            ? `Accepts: ${el.getAttribute("accept")}`
            : el.getAttribute("title") || "",
        currentValue: inputType === "checkbox" ? String(el.checked) : el.value || "",
        selectorHint: `${tag}${el.id ? "#" + el.id : ""}`,
      });
    });

    // ARIA radiogroups (Google Forms, Workday, React SPAs)
    querySelectorAllDeep('[role="radiogroup"]').forEach((rg, idx) => {
      if (!isVisible(rg) || rg.querySelector('input[type="radio"]')) return;
      const ariaId = `autoapply_aria_rg_${idx}`;
      rg.setAttribute("data-autoapply-id", ariaId);
      elRegistry.set(ariaId, rg);

      const radioItems = Array.from(rg.querySelectorAll('[role="radio"]'));
      const options = radioItems
        .map((r) => (r.getAttribute("data-value") || r.getAttribute("aria-label") || cleanNodeText(r)).trim())
        .filter(Boolean);
      if (options.length === 0) return;

      fields.push({
        id: ariaId,
        name: ariaId,
        label: findLabelText(rg),
        placeholder: "",
        type: "aria_radiogroup",
        required: rg.getAttribute("aria-required") === "true",
        options,
        helperText: "",
        currentValue: "",
        selectorHint: "[role='radiogroup']",
      });
    });

    // Custom ARIA combobox / listbox triggers (Workday, Ashby, Google Forms dropdowns)
    querySelectorAllDeep('button[aria-haspopup="listbox"], [role="combobox"]').forEach((cb, idx) => {
      if (!isVisible(cb)) return;
      const tag = cb.tagName.toLowerCase();
      if (tag === "input" && cb.getAttribute("data-autoapply-id")) return;
      const cbId = `autoapply_combo_${idx}`;
      cb.setAttribute("data-autoapply-id", cbId);
      elRegistry.set(cbId, cb);

      fields.push({
        id: cbId,
        name: cb.getAttribute("name") || cbId,
        label: findLabelText(cb),
        placeholder: "",
        type: "select",
        required: cb.getAttribute("aria-required") === "true",
        options: [],
        helperText: "Custom dropdown — AutoApply AI will click and match option",
        currentValue: cleanNodeText(cb),
        selectorHint: "[role='combobox']",
      });
    });

    // Contenteditable textboxes
    querySelectorAllDeep(
      '[role="textbox"][contenteditable="true"], [contenteditable="true"]:not([role="button"]):not([aria-hidden="true"])'
    ).forEach((tb, idx) => {
      if (!isVisible(tb) || tb.getAttribute("data-autoapply-id")) return;
      const ariaId = `autoapply_aria_tb_${idx}`;
      tb.setAttribute("data-autoapply-id", ariaId);
      elRegistry.set(ariaId, tb);

      fields.push({
        id: ariaId,
        name: ariaId,
        label: findLabelText(tb),
        placeholder: "",
        type: "textarea",
        required: tb.getAttribute("aria-required") === "true",
        helperText: "",
        currentValue: cleanNodeText(tb),
        selectorHint: "[role='textbox']",
      });
    });

    // Detect multi-step vs final submit actions
    const actionBtns = querySelectorAllDeep('button, input[type="submit"], a[role="button"]').filter(isVisible);
    const hasNextStep = actionBtns.some((b) => /\b(next|continue|save\s*&\s*continue)\b/i.test(cleanNodeText(b) || b.value || ""));

    const focusedSelectors = [
      ".jobs-easy-apply-modal",
      ".top-card-layout",
      ".decorated-job-posting__details",
      ".description__text",
      ".show-more-less-html__markup",
      ".jobs-search__job-details",
      ".job-view-layout",
      ".jobs-description",
      "#jobDescriptionText",
      ".jobsearch-JobComponent",
      "[data-test='job-description']",
      "[data-testid*='job-details']",
      "#application-form",
      "#application_form",
      ".artdeco-modal",
      "[role='dialog'][aria-modal='true']",
      "main",
    ];
    const focusedParts = [];
    for (const sel of focusedSelectors) {
      const node = document.querySelector(sel);
      if (node && isVisible(node)) {
        const txt = cleanNodeText(node);
        const isAuthOverlay =
          (sel.includes("dialog") || sel.includes("modal")) &&
          /sign in to view|join now|cookie policy/i.test(txt.slice(0, 260));
        if (txt && txt.length > 80 && !isAuthOverlay) focusedParts.push(txt);
      }
    }
    const pageContextText = (focusedParts.join("\n\n") || cleanNodeText(document.body))
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 7500);

    return {
      url: window.location.href,
      isTopFrame: window === window.top,
      pageTitle:
        cleanNodeText(document.querySelector("h1")) ||
        document.title ||
        "Application Form",
      pageContextText,
      captchaDetected,
      loginRequired,
      hasNextStep,
      fields,
    };
  }

  function setNativeValue(el, value) {
    const tag = el.tagName.toLowerCase();
    if (el.getAttribute("contenteditable") === "true") {
      el.focus();
      el.innerText = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("blur", { bubbles: true }));
      return;
    }

    const proto =
      tag === "textarea"
        ? window.HTMLTextAreaElement.prototype
        : tag === "select"
          ? window.HTMLSelectElement.prototype
          : window.HTMLInputElement.prototype;

    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }

    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function resolveElement(id) {
    const cached = elRegistry.get(id);
    if (cached) return cached;
    const found = querySelectorAllDeep(`[data-autoapply-id="${CSS.escape(id)}"]`);
    return found[0] || null;
  }

  async function tryFillCustomCombobox(cb, targetValue) {
    if (!targetValue) return false;
    cb.focus();
    cb.click();
    await new Promise((r) => setTimeout(r, 150));

    const options = querySelectorAllDeep('[role="option"], [role="listbox"] li').filter(isVisible);
    const needle = targetValue.toLowerCase();
    const match = options.find((opt) => {
      const t = cleanNodeText(opt).toLowerCase();
      return t === needle || t.includes(needle) || needle.includes(t);
    });
    if (match) {
      match.click();
      return true;
    }
    if (cb.tagName.toLowerCase() === "input") {
      setNativeValue(cb, targetValue);
      return true;
    }
    return false;
  }

  async function applyMappings(mappings) {
    let filledCount = 0;
    let verifiedCount = 0;
    const skipped = [];

    for (const item of mappings) {
      const targetEl = resolveElement(item.id);
      if (item.action === "manual_upload" || item.action === "ask_user" || !item.value) {
        const highlightEl = Array.isArray(targetEl) ? targetEl[0] : targetEl;
        if (highlightEl) {
          highlightEl.style.outline = "2px solid #f59e0b";
          highlightEl.style.outlineOffset = "2px";
        }
        skipped.push(item.label);
        continue;
      }

      if (item.id.startsWith("radio_")) {
        const groupName = item.id.slice("radio_".length);
        const radios = Array.isArray(targetEl)
          ? targetEl
          : querySelectorAllDeep(`[data-autoapply-radio-group="${CSS.escape(groupName)}"]`);
        const match = radios.find((r) => {
          const lbl = (r.getAttribute("data-autoapply-radio-label") || r.value || "").toLowerCase();
          return lbl === item.value.toLowerCase() || lbl.includes(item.value.toLowerCase());
        });
        if (match) {
          match.click();
          filledCount++;
          if (match.checked) verifiedCount++;
          match.style.outline = "2px solid #10b981";
        } else {
          skipped.push(item.label);
        }
        continue;
      }

      const el = Array.isArray(targetEl) ? targetEl[0] : targetEl;
      if (!el) continue;

      if (el.getAttribute("role") === "radiogroup") {
        const options = Array.from(el.querySelectorAll('[role="radio"]'));
        const match = options.find((r) => {
          const text = (
            r.getAttribute("data-value") ||
            r.getAttribute("aria-label") ||
            cleanNodeText(r)
          ).toLowerCase();
          return text === item.value.toLowerCase() || text.includes(item.value.toLowerCase());
        });
        if (match) {
          match.click();
          filledCount++;
          verifiedCount++;
          el.style.outline = "2px solid #10b981";
        } else {
          skipped.push(item.label);
        }
        continue;
      }

      if (
        el.getAttribute("aria-haspopup") === "listbox" ||
        (el.getAttribute("role") === "combobox" && el.tagName.toLowerCase() !== "select")
      ) {
        const ok = await tryFillCustomCombobox(el, item.value);
        if (ok) {
          filledCount++;
          verifiedCount++;
          el.style.outline = "2px solid #10b981";
        } else {
          skipped.push(item.label);
        }
        continue;
      }

      const tag = el.tagName.toLowerCase();
      const inputType = (el.type || "").toLowerCase();

      if (inputType === "file" && item.fileBase64 && item.fileName) {
        try {
          const bin = atob(item.fileBase64);
          const bytes = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
          const fileObj = new File([bytes], item.fileName, {
            type: item.fileMimeType || "application/octet-stream",
          });
          const dt = new DataTransfer();
          dt.items.add(fileObj);
          el.files = dt.files;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
          filledCount++;
          if (el.files && el.files.length > 0) verifiedCount++;
          el.style.outline = "2px solid #10b981";
        } catch {
          skipped.push(`${item.label} (select file manually)`);
          el.style.outline = "2px solid #f59e0b";
        }
        continue;
      }

      if (inputType === "checkbox") {
        const shouldCheck =
          item.value === "true" || item.value === "1" || item.value.toLowerCase() === "yes";
        if (el.checked !== shouldCheck) el.click();
        filledCount++;
        if (el.checked === shouldCheck) verifiedCount++;
        el.style.outline = "2px solid #10b981";
        continue;
      }

      if (tag === "select") {
        const opts = Array.from(el.options);
        const match = opts.find(
          (o) =>
            o.value.toLowerCase() === item.value.toLowerCase() ||
            o.text.trim().toLowerCase() === item.value.toLowerCase() ||
            o.text.trim().toLowerCase().includes(item.value.toLowerCase())
        );
        if (match) {
          setNativeValue(el, match.value);
          filledCount++;
          if (el.value === match.value) verifiedCount++;
          el.style.outline = "2px solid #10b981";
        } else {
          skipped.push(item.label);
        }
        continue;
      }

      setNativeValue(el, item.value);
      filledCount++;
      const actual =
        el.getAttribute("contenteditable") === "true" ? cleanNodeText(el) : el.value;
      if (actual === item.value) {
        verifiedCount++;
        el.style.outline = "2px solid #10b981";
      } else {
        el.style.outline = "2px solid #f59e0b";
      }
    }

    const captchaEl = querySelectorAllDeep('[data-autoapply-captcha="true"]')[0];
    if (captchaEl) {
      captchaEl.style.outline = "2px solid #f59e0b";
    }

    return { filledCount, verifiedCount, skipped };
  }

  function focusField(id) {
    const raw = resolveElement(id);
    const el = Array.isArray(raw) ? raw[0] : raw;
    if (!el) return false;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.focus?.();
    el.style.outline = "3px solid #315c4c";
    el.style.outlineOffset = "3px";
    return true;
  }

  function submitForm() {
    const captchaEl = querySelectorAllDeep(
      'iframe[src*="recaptcha"], iframe[src*="turnstile"], iframe[src*="hcaptcha"], iframe[src*="arkose"], iframe[src*="funcaptcha"], [data-sitekey], [data-autoapply-captcha="true"]'
    )[0];
    const bodySample = (document.body?.innerText || "").slice(0, 3000);
    if (
      captchaEl ||
      /verify you are human|complete the captcha|checking your browser before accessing/i.test(bodySample)
    ) {
      return { submitted: false, reason: "captcha_present" };
    }

    const candidates = querySelectorAllDeep(
      'button[type="submit"], input[type="submit"], button:not([type]), a[role="button"]'
    ).filter(isVisible);

    const submitControl =
      candidates.find((b) => {
        const txt = (cleanNodeText(b) || b.value || "").trim().toLowerCase();
        return (
          txt === "submit" ||
          txt.includes("submit application") ||
          txt.includes("send application") ||
          txt.includes("complete application") ||
          txt.includes("apply now") ||
          (txt.startsWith("submit") && txt.length < 35)
        );
      }) || candidates.find((b) => (b.type || "").toLowerCase() === "submit");

    if (submitControl) {
      submitControl.scrollIntoView({ behavior: "smooth", block: "center" });
      submitControl.click();
      return {
        submitted: true,
        controlText: cleanNodeText(submitControl) || submitControl.value || "Submit",
      };
    }

    const form = querySelectorAllDeep("form").find((f) => isVisible(f));
    if (form) {
      if (typeof form.requestSubmit === "function") {
        form.requestSubmit();
      } else {
        form.submit();
      }
      return { submitted: true, controlText: "form.submit()" };
    }

    return { submitted: false, reason: "no_submit_button" };
  }

  window.__autoapplyCopilot = {
    extractFormSchema,
    applyMappings,
    focusField,
    submitForm,
  };

  if (!window.__autoapplyListenerBound) {
    window.__autoapplyListenerBound = true;
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === "AUTOAPPLY_INSPECT") {
        sendResponse({ ok: true, payload: extractFormSchema() });
        return true;
      }
      if (message?.type === "AUTOAPPLY_FILL") {
        Promise.resolve(applyMappings(message.mappings || [])).then((result) =>
          sendResponse({ ok: true, result })
        );
        return true;
      }
      if (message?.type === "AUTOAPPLY_SUBMIT") {
        sendResponse({ ok: true, result: submitForm() });
        return true;
      }
      return false;
    });
  }
})();
