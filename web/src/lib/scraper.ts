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
        "LinkedIn User Agreement restricts automated scraping and third-party auto-submission. AutoApply AI switches to Safe Copilot mode: extracts visible job info and gives copy-ready tailored answers for manual submission.",
    },
  },
  {
    match: /(^|\.)indeed\.com$/i,
    capability: {
      domain: "indeed.com",
      mode: "copilot_only",
      automationAllowed: false,
      reason:
        "Indeed uses strict Cloudflare anti-bot protection and restricts automated submission. AutoApply AI switches to Safe Copilot mode: reads your open tab and prepares copy-ready answers, tailored CV, and cover letter.",
    },
  },
  {
    match: /(^|\.)(glassdoor\.[a-z.]+|wellfound\.com|ziprecruiter\.com|upwork\.com|fiverr\.com|freelancer\.com|monster\.com|dice\.com|rozee\.pk|bayt\.com|naukri\.com)$/i,
    capability: {
      domain: "restricted-board",
      mode: "copilot_only",
      automationAllowed: false,
      reason:
        "Restricted job board / marketplace with login or anti-bot gates. AutoApply AI switches to Safe Copilot mode: prepares tailored answers & CV inside your open tab for manual review and submission.",
    },
  },
  {
    match: /(^|\.)(myworkdayjobs\.com|workday\.com|taleo\.net|icims\.com|successfactors\.(com|eu)|smartrecruiters\.com|jobvite\.com|breezy\.hr|rippling\.com)$/i,
    capability: {
      domain: "enterprise-ats",
      mode: "human_assisted",
      automationAllowed: true,
      reason:
        "Enterprise ATS portal (multi-step or account-gated) — AutoApply AI assists step-by-step on permitted fields and pauses for sign-in, verification, and manual final submit.",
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
    match: /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|gem\.com|dover\.com|bamboohr\.com)$/i,
    capability: {
      domain: "ats-portal",
      mode: "autofill_supported",
      automationAllowed: true,
      reason: "Standard ATS portal supported for permitted field autofill + manual final submit.",
    },
  },
];

export function normalizeOpportunityUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function detectDomainCapability(urlString: string): DomainCapability {
  try {
    const parsed = new URL(normalizeOpportunityUrl(urlString));
    const host = parsed.hostname.replace(/^www\./i, "");
    for (const rule of CAPABILITY_RULES) {
      if (rule.match.test(host)) {
        return {
          ...rule.capability,
          domain: host,
        };
      }
    }

    return {
      domain: host,
      mode: "human_assisted",
      automationAllowed: true,
      reason:
        "Public/external form — AutoApply AI maps permitted fields dynamically and pauses for human review, login, or CAPTCHA.",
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
  applyUrl?: string;
  capability: DomainCapability;
  error?: string;
}

function stripHtmlTags(html: string): string {
  return cheerio.load(html).text().replace(/\s+/g, " ").trim();
}

function extractStructuredJobMetadata($: cheerio.CheerioAPI, baseUrl: string): {
  metaText: string;
  titleHint: string;
  applyUrl?: string;
} {
  const parts: string[] = [];
  let titleHint = "";
  let applyUrl: string | undefined;

  // 1. JSON-LD JobPosting schema (used by Greenhouse, Lever, Ashby, Workable, Remotive, etc.)
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text() || "{}") as
        | Record<string, unknown>
        | Array<Record<string, unknown>>;
      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed["@graph"])
          ? (parsed["@graph"] as Array<Record<string, unknown>>)
          : [parsed];

      for (const item of items) {
        const typeVal = String(item["@type"] || "");
        if (!/JobPosting|Scholarship|EducationalOccupationalProgram/i.test(typeVal)) continue;

        const jobTitle = typeof item.title === "string" ? item.title.trim() : "";
        if (jobTitle && !titleHint) titleHint = jobTitle;

        const orgObj = item.hiringOrganization as Record<string, unknown> | undefined;
        const orgName =
          typeof orgObj?.name === "string"
            ? orgObj.name.trim()
            : typeof item.organization === "string"
              ? item.organization.trim()
              : "";

        const validThrough =
          typeof item.validThrough === "string" ? item.validThrough.trim() : "";
        const desc =
          typeof item.description === "string" ? stripHtmlTags(item.description) : "";
        const directUrl = typeof item.url === "string" ? item.url.trim() : "";
        if (directUrl && !applyUrl) {
          try {
            applyUrl = new URL(directUrl, baseUrl).href;
          } catch {
            // ignore invalid URL
          }
        }

        if (jobTitle) parts.push(`Job Title: ${jobTitle}`);
        if (orgName) parts.push(`Organization: ${orgName}`);
        if (validThrough) parts.push(`Deadline: ${validThrough}`);
        if (desc) parts.push(`Structured Description:\n${desc.slice(0, 7000)}`);
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  // 2. OpenGraph / meta tags
  const ogTitle = $('meta[property="og:title"]').attr("content")?.trim() || "";
  const metaDesc =
    $('meta[property="og:description"]').attr("content")?.trim() ||
    $('meta[name="description"]').attr("content")?.trim() ||
    "";
  if (ogTitle && !titleHint) titleHint = ogTitle;
  if (ogTitle) parts.push(`Meta Title: ${ogTitle}`);
  if (metaDesc) parts.push(`Meta Summary: ${metaDesc}`);

  // 3. Direct apply button / ATS embed links
  const atsSelector =
    'a[href*="boards.greenhouse.io"], a[href*="jobs.lever.co"], a[href*="jobs.ashbyhq.com"], a[href*="apply.workable.com"], a[href*="docs.google.com/forms"], iframe[src*="greenhouse"], a[href*="/apply"]';
  const applyHref =
    $(atsSelector).first().attr("href") || $(atsSelector).first().attr("src") || "";
  if (applyHref) {
    try {
      const resolved = new URL(applyHref, baseUrl).href;
      if (/^https?:\/\//i.test(resolved)) {
        applyUrl = resolved;
      }
    } catch {
      // ignore invalid href
    }
  }

  return {
    metaText: parts.join("\n"),
    titleHint,
    applyUrl,
  };
}

export async function safeFetchPublicOpportunity(urlString: string): Promise<FetchedPageResult> {
  const normalizedUrl = normalizeOpportunityUrl(urlString);
  const capability = detectDomainCapability(normalizedUrl);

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

  try {
    const res = await fetch(normalizedUrl, {
      signal: AbortSignal.timeout(10000),
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; AutoApply-AI-Opportunity-Analyzer/1.0; +https://autoapply-ai-agent.vercel.app)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
      },
    });

    if (!res.ok) {
      return {
        ok: false,
        blocked: res.status === 401 || res.status === 403 || res.status === 429,
        title: `HTTP ${res.status}`,
        text: "",
        domain: capability.domain,
        capability,
        error: `Website returned HTTP ${res.status}. Open the job in Chrome and use the AutoApply AI Extension in your tab, or paste the listing description / upload a screenshot instead.`,
      };
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    const finalUrl = res.url || normalizedUrl;
    const { metaText, titleHint, applyUrl } = extractStructuredJobMetadata($, finalUrl);

    $("script, style, noscript, svg, nav, footer").remove();
    const title =
      titleHint ||
      $("title").text().trim() ||
      $("h1").first().text().trim() ||
      capability.domain;
    const bodyText = $("body").text().replace(/\s+/g, " ").trim().slice(0, 12000);
    const combinedText = [metaText, bodyText].filter(Boolean).join("\n\n").slice(0, 14000);

    if (
      combinedText.length < 120 ||
      /captcha|verify you are human|access denied|enable javascript to view|just a moment|cf-browser-verification|checking your browser|cloudflare|attention required|please enable js|sign in to view/i.test(
        bodyText
      )
    ) {
      return {
        ok: false,
        blocked: true,
        title,
        text: combinedText,
        domain: capability.domain,
        applyUrl,
        capability,
        error:
          "Target page appears gated by CAPTCHA, login, or client-side protection. Open the job in Chrome with the AutoApply AI Extension, or paste the listing text / attach a screenshot.",
      };
    }

    return {
      ok: true,
      blocked: false,
      title,
      text: combinedText,
      domain: capability.domain,
      applyUrl,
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
