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
    const aria = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby");
    if (aria) {
      const labelled = document.getElementById(aria);
      return labelled ? labelled.innerText.trim() : aria.trim();
    }
    const container = el.closest("div, fieldset, section, td");
    if (container) {
      const prev = container.querySelector("label, legend, h3, h4, p");
      if (prev && prev.innerText.trim().length < 140) {
        return prev.innerText.trim();
      }
    }
    return el.placeholder || el.name || el.id || "";
  }

  function extractFormSchema() {
    const controls = Array.from(document.querySelectorAll("input, textarea, select"));
    const fields = [];
    let captchaDetected = Boolean(
      document.querySelector(
        'iframe[src*="recaptcha"], iframe[src*="turnstile"], iframe[src*="hcaptcha"], [data-applyos-captcha="true"]'
      )
    );

    controls.forEach((el, index) => {
      if (!isVisible(el)) return;
      const tag = el.tagName.toLowerCase();
      const inputType = tag === "select" ? "select" : tag === "textarea" ? "textarea" : (el.type || "text").toLowerCase();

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

    const pageContextText = (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 4500);

    return {
      url: window.location.href,
      pageTitle: document.title || document.querySelector("h1")?.innerText || "Application Form",
      pageContextText,
      captchaDetected,
      fields,
    };
  }

  function setNativeValue(el, value) {
    const tag = el.tagName.toLowerCase();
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
      const el = document.querySelector(`[data-applyos-id="${CSS.escape(item.id)}"]`);
      if (!el) continue;

      if (item.action === "manual_upload" || item.action === "ask_user" || !item.value) {
        el.style.outline = "2px solid #f59e0b";
        el.style.outlineOffset = "2px";
        skipped.push(item.label);
        continue;
      }

      const tag = el.tagName.toLowerCase();
      const inputType = (el.type || "").toLowerCase();

      if (inputType === "checkbox") {
        const shouldCheck = item.value === "true" || item.value === "1" || item.value.toLowerCase() === "yes";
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
      if (el.value === item.value) {
        verifiedCount++;
        el.style.outline = "2px solid #10b981";
      } else {
        el.style.outline = "2px solid #f59e0b";
      }
    }

    // Highlight any CAPTCHA gate so human sees it clearly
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
