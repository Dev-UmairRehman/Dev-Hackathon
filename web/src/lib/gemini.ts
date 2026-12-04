import { GoogleGenAI, ThinkingLevel, type Part } from "@google/genai";

export function isGeminiConfigured(): boolean {
  return getApiKeys().length > 0;
}

function getApiKeys(): string[] {
  return Array.from(new Set([
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
    process.env.GEMINI_FALLBACK_API_KEY,
  ].map((key) => key?.trim()).filter((key): key is string => Boolean(key))));
}
function parseJsonResponse<T>(rawText: string): T {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim()) as T;
    }
    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error("Invalid JSON returned by Gemini model");
  }
}

export async function generateStructuredJson<T>(options: {
  systemInstruction: string;
  contents: Array<string | Part> | string;
  responseJsonSchema: Record<string, unknown>;
  temperature?: number;
}): Promise<{ data: T; modelUsed: string }> {
  const apiKeys = getApiKeys();
  if (apiKeys.length === 0) throw new Error("Gemini API key is not configured");
  const primaryModel = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const modelsToTry = Array.from(
    new Set([
      primaryModel,
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",


    ])
  );

  let lastError: unknown;
  for (const apiKey of apiKeys) {
    const ai = new GoogleGenAI({ apiKey });
    for (const model of modelsToTry) {
    try {
      const thinkingConfig = model.startsWith("gemini-3")
        ? { thinkingLevel: ThinkingLevel.LOW }
        : model.startsWith("gemini-2.5")
          ? { thinkingBudget: 0 }
          : undefined;

      const response = await ai.models.generateContent({
        model,
        contents: options.contents,
        config: {
          abortSignal: AbortSignal.timeout(15000),
          systemInstruction: options.systemInstruction,
          temperature: options.temperature ?? 0.2,
          responseMimeType: "application/json",
          responseJsonSchema: options.responseJsonSchema,
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      });
      const text = response.text;
      if (!text) {
        throw new Error(`Empty JSON response from model ${model}`);
      }
      return { data: parseJsonResponse<T>(text), modelUsed: model };
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403 || status === 429) break;
    }
  }

  }
  let message = lastError instanceof Error ? lastError.message : "Gemini request failed";
  for (const apiKey of apiKeys) message = message.split(apiKey).join("[redacted]");
  throw new Error(message);
}
