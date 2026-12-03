(() => {
  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findLabelText(el) {
    if (el.id) {
      const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (explicit) return explicit.innerText.trim();
    }
    const parentLabel = el.closest("label");
    if (parentLabel) {
      return parentLabel.innerText.trim();
    }
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel && ariaLabel.trim()) {
      return ariaLabel.trim();
    }
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const joined = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText?.trim())
        .filter(Boolean)
        .join(" ");
      if (joined) return joined;
    }
    let node = el.parentElement;
    for (let depth = 0; depth < 3 && node; depth++, node = node.parentElement) {
      const prev = node.querySelector("label, legend, [role='heading'], h3, h4");
      if (prev && prev.innerText.trim().length < 180) {
        return prev.innerText.trim();
      }
    }
    return el.placeholder || el.name || el.id || "";
  }

  function extractFormSchema() {
    const controls = Array.from(document.querySelectorAll("input, textarea, select"));
    const fields = [];
    const seenRadioNames = new Set();

    let captchaDetected = Boolean(
      document.querySelector(
        'iframe[src*="recaptcha"], iframe[src*="turnstile"], iframe[src*="hcaptcha"], [data-applyos-captcha="true"]'
      )
    );

    controls.forEach((el, index) => {
      if (!isVisible(el)) return;
      const tag = el.tagName.toLowerCase();
      const inputType =
        tag === "select"
          ? "select"
          : tag === "textarea"
            ? "textarea"
            : (el.type || "text").toLowerCase();

      if (["hidden", "submit", "button", "reset", "image"].includes(inputType)) {
        return;
      }

      const isCaptchaField =
        el.getAttribute("data-applyos-captcha") === "true" ||
        /captcha|human.?check|turnstile/i.test(`${el.id} ${el.name} ${el.placeholder}`);

      if (isCaptchaField) {
        captchaDetected = true;
        return;
      }

      // Group radio inputs by name
      if (inputType === "radio") {
        const groupKey = el.name || `radio_${index}`;
        if (seenRadioNames.has(groupKey)) return;
        seenRadioNames.add(groupKey);

        const groupEls = el.name
          ? Array.from(document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`))
          : [el];
        const options = groupEls.map((r, rIdx) => {
          const rLabel = findLabelText(r) || r.value || `Option ${rIdx + 1}`;
          r.setAttribute("data-applyos-radio-group", groupKey);
          r.setAttribute("data-applyos-radio-label", rLabel);
          return rLabel;
        });

        const fieldset = el.closest("fieldset, div[role='radiogroup'], .fb-dash-form-element, div");
        const nonRadioLabel = Array.from(
          fieldset?.querySelectorAll("legend, [data-test-form-element-label], .fb-dash-form-element__label, [role='heading'], label") || []
        ).find((node) => !node.querySelector('input[type="radio"]') && !node.closest('input[type="radio"]'));
        const groupLabel =
          nonRadioLabel?.innerText?.trim() ||
          el.name ||
          "Choice";

        fields.push({
          id: `radio_${groupKey}`,
          name: groupKey,
          label: groupLabel,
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

      const applyosId = el.getAttribute("data-applyos-id") || `applyos_field_${index}`;
      el.setAttribute("data-applyos-id", applyosId);

      const options =
        tag === "select"
          ? Array.from(el.options)
              .map((o) => o.text.trim() || o.value.trim())
              .filter((t) => t && !/^select/i.test(t))
          : undefined;

      fields.push({
        id: applyosId,
        name: el.name || "",
        label: findLabelText(el),
        placeholder: el.placeholder || "",
        type: inputType,
        required: Boolean(el.required || el.getAttribute("aria-required") === "true"),
        options,
        helperText: el.getAttribute("title") || "",
        currentValue: inputType === "checkbox" ? String(el.checked) : el.value || "",
        selectorHint: `${tag}${el.id ? "#" + el.id : ""}`,
      });
    });

    // Support ARIA radiogroups & contenteditable textboxes (e.g., Google Forms / modern SPAs)
    document.querySelectorAll('[role="radiogroup"]').forEach((rg, idx) => {
      if (!isVisible(rg) || rg.querySelector('input[type="radio"]')) return;
      const ariaId = `applyos_aria_rg_${idx}`;
      rg.setAttribute("data-applyos-id", ariaId);
      const radioItems = Array.from(rg.querySelectorAll('[role="radio"]'));
      const options = radioItems
        .map((r) => (r.getAttribute("data-value") || r.getAttribute("aria-label") || r.innerText || "").trim())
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

    document.querySelectorAll('[role="textbox"][contenteditable="true"]').forEach((tb, idx) => {
      if (!isVisible(tb)) return;
      const ariaId = `applyos_aria_tb_${idx}`;
      tb.setAttribute("data-applyos-id", ariaId);
      fields.push({
        id: ariaId,
        name: ariaId,
        label: findLabelText(tb),
        placeholder: "",
        type: "textarea",
        required: tb.getAttribute("aria-required") === "true",
        helperText: "",
        currentValue: tb.innerText.trim(),
        selectorHint: "[role='textbox']",
      });
    });

    let rawContextEl = document.body;
    if (/linkedin\.com$/i.test(window.location.hostname)) {
      rawContextEl =
        document.querySelector(".jobs-search__job-details, .job-view-layout, .jobs-description, main") ||
        document.body;
    } else if (document.querySelector("main")) {
      rawContextEl = document.querySelector("main");
    }

    const pageContextText = (rawContextEl?.innerText || document.body?.innerText || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 7500);

    return {
      url: window.location.href,
      pageTitle:
        document.querySelector("h1")?.innerText?.trim() ||
        document.title ||
        "Application Form",
      pageContextText,
      captchaDetected,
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

  function applyMappings(mappings) {
    let filledCount = 0;
    let verifiedCount = 0;
    const skipped = [];

    for (const item of mappings) {
      if (item.action === "manual_upload" || item.action === "ask_user" || !item.value) {
        const el = document.querySelector(`[data-applyos-id="${CSS.escape(item.id)}"]`);
        if (el) {
          el.style.outline = "2px solid #f59e0b";
          el.style.outlineOffset = "2px";
        }
        skipped.push(item.label);
        continue;
      }

      // Standard Radio Group
      if (item.id.startsWith("radio_")) {
        const groupName = item.id.slice("radio_".length);
        const radios = Array.from(
          document.querySelectorAll(`[data-applyos-radio-group="${CSS.escape(groupName)}"]`)
        );
        const match = radios.find((r) => {
          const lbl = (r.getAttribute("data-applyos-radio-label") || r.value || "").toLowerCase();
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

      const el = document.querySelector(`[data-applyos-id="${CSS.escape(item.id)}"]`);
      if (!el) continue;

      // ARIA Radiogroup (e.g. Google Forms)
      if (el.getAttribute("role") === "radiogroup") {
        const options = Array.from(el.querySelectorAll('[role="radio"]'));
        const match = options.find((r) => {
          const text = (r.getAttribute("data-value") || r.getAttribute("aria-label") || r.innerText || "").trim().toLowerCase();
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

      const tag = el.tagName.toLowerCase();
      const inputType = (el.type || "").toLowerCase();

      if (inputType === "checkbox") {
        const shouldCheck =
          item.value === "true" || item.value === "1" || item.value.toLowerCase() === "yes";
        if (el.checked !== shouldCheck) {
          el.click();
        }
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
        el.getAttribute("contenteditable") === "true" ? el.innerText.trim() : el.value;
      if (actual === item.value) {
        verifiedCount++;
        el.style.outline = "2px solid #10b981";
      } else {
        el.style.outline = "2px solid #f59e0b";
      }
    }

    const captchaEl = document.querySelector('[data-applyos-captcha="true"]');
    if (captchaEl) {
      captchaEl.style.outline = "2px solid #f59e0b";
    }

    return { filledCount, verifiedCount, skipped };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "APPLYOS_INSPECT") {
      sendResponse({ ok: true, payload: extractFormSchema() });
      return true;
    }
    if (msg.type === "APPLYOS_FILL") {
      const result = applyMappings(msg.mappings || []);
      sendResponse({ ok: true, result });
      return true;
    }
  });
})();
