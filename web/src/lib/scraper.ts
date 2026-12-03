import * as cheerio from "cheerio";

export interface DomainCapability {
  domain: string;
  mode: "autofill_supported" | "human_assisted" | "copilot_only";
  automationAllowed: boolean;
  reason: string;
}

const CAPABILITY_RULES: Array<{ match: RegExp; capability: DomainCapability }> = [
  {
    match: /(^|\.)linkedin\.com$/i,
    capability: {
      domain: "linkedin.com",
      mode: "copilot_only",
      automationAllowed: false,
      reason:
        "LinkedIn User Agreement restricts automated scraping and third-party auto-submission. ApplyOS switches to Safe Copilot mode: extracts visible job info and gives copy-ready tailored answers for manual submission.",
    },
  },
  {
    match: /(^|\.)indeed\.com$/i,
    capability: {
      domain: "indeed.com",
      mode: "human_assisted",
      automationAllowed: false,
      reason:
        "Strict anti-bot / Cloudflare gates detected. ApplyOS prepares tailored answers & cover letter in Copilot mode while user handles verification and submission.",
    },
  },
  {
    match: /(^|\.)docs\.google\.com$/i,
    capability: {
      domain: "docs.google.com",
      mode: "autofill_supported",
      automationAllowed: true,
      reason: "Google Forms supported with dynamic accessibility-label mapping and human review.",
    },
  },
  {
    match: /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com)$/i,
    capability: {
      domain: "ats-portal",
      mode: "autofill_supported",
      automationAllowed: true,
      reason: "Standard ATS portal supported for permitted field autofill + manual final submit.",
    },
  },
];

export function detectDomainCapability(urlString: string): DomainCapability {
  try {
    const parsed = new URL(urlString, "http://localhost:3000");
    const host = parsed.hostname;
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      parsed.pathname.startsWith("/demo-portals")
    ) {
      return {
        domain: host,
        mode: "autofill_supported",
        automationAllowed: true,
        reason: "ApplyOS interactive portal — full dynamic form intelligence & human approval supported.",
      };
    }

    for (const rule of CAPABILITY_RULES) {
      if (rule.match.test(host)) {
        return rule.capability;
      }
    }

    return {
      domain: host,
      mode: "human_assisted",
      automationAllowed: true,
      reason:
        "Public/external form — ApplyOS maps permitted fields dynamically and pauses for human review, login, or CAPTCHA.",
    };
  } catch {
    return {
      domain: "unknown",
      mode: "human_assisted",
      automationAllowed: true,
      reason: "External listing — text/URL analysis with human-controlled review.",
    };
  }
}

export interface FetchedPageResult {
  ok: boolean;
  blocked: boolean;
  title: string;
  text: string;
  domain: string;
  capability: DomainCapability;
  error?: string;
}

export async function safeFetchPublicOpportunity(urlString: string): Promise<FetchedPageResult> {
  const capability = detectDomainCapability(urlString);

  if (capability.mode === "copilot_only") {
    return {
      ok: false,
      blocked: true,
      title: "Restricted Platform (Copilot Mode)",
      text: "",
      domain: capability.domain,
      capability,
      error: capability.reason,
    };
  }

  // Handle local demo portals cleanly
  if (urlString.startsWith("/demo-portals/")) {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    urlString = `${baseUrl}${urlString}`;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(urlString, {
      signal: controller.signal,
      headers: {
        "User-Agent": "ApplyOS-Opportunity-Analyzer/1.0 (+https://applyos.dev)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
      },
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        ok: false,
        blocked: res.status === 401 || res.status === 403 || res.status === 429,
        title: `HTTP ${res.status}`,
        text: "",
        domain: capability.domain,
        capability,
        error: `Website returned HTTP ${res.status}. Paste the job/scholarship description or upload a screenshot instead.`,
      };
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    $("script, style, noscript, svg, nav, footer").remove();
    const title = $("title").text().trim() || $("h1").first().text().trim() || capability.domain;
    const bodyText = $("body").text().replace(/\s+/g, " ").trim().slice(0, 14000);

    if (
      bodyText.length < 120 ||
      /captcha|verify you are human|access denied|enable javascript/i.test(bodyText)
    ) {
      return {
        ok: false,
        blocked: true,
        title,
        text: bodyText,
        domain: capability.domain,
        capability,
        error:
          "Target page appears gated by CAPTCHA, login, or client-side protection. Paste the listing text or upload a screenshot, or open it with the ApplyOS Chrome Extension.",
      };
    }

    return {
      ok: true,
      blocked: false,
      title,
      text: bodyText,
      domain: capability.domain,
      capability,
    };
  } catch (err) {
    return {
      ok: false,
      blocked: false,
      title: capability.domain,
      text: "",
      domain: capability.domain,
      capability,
      error: `Could not fetch URL automatically (${err instanceof Error ? err.message : "network error"}). Paste the listing text or upload a screenshot.`,
    };
  }
}
