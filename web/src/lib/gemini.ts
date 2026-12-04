import { GoogleGenAI, ThinkingLevel, type Part } from "@google/genai";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  return new GoogleGenAI({ apiKey });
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
  const ai = getClient();
  const primaryModel = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const modelsToTry = Array.from(
    new Set([
      primaryModel,
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite",
    ])
  );

  let lastError: unknown;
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
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Gemini request failed");
}
