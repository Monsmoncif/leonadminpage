export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import {
  DeliveryLocationSuggestion,
  matchCuratedUaeLocations,
  UaePlaceCategory,
} from "@/lib/uae-locations";

type CacheEntry = {
  suggestions: DeliveryLocationSuggestion[];
  ts: number;
};

const suggestionCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const VALID_CATEGORIES = new Set<UaePlaceCategory>([
  "Airport",
  "Hotel",
  "Mall",
  "Residence",
  "Area",
  "Office",
]);

function normalizeCategory(raw: unknown): UaePlaceCategory {
  const s = String(raw || "").trim().toLowerCase();
  if (s.includes("airport") || s.includes("terminal")) return "Airport";
  if (s.includes("hotel") || s.includes("resort") || s.includes("suite")) return "Hotel";
  if (s.includes("mall") || s.includes("souk") || s.includes("walk")) return "Mall";
  if (s.includes("residence") || s.includes("tower") || s.includes("villa") || s.includes("apartment")) return "Residence";
  if (s.includes("office") || s.includes("showroom") || s.includes("business")) return "Office";
  const exact = (String(raw || "").trim() as UaePlaceCategory);
  return VALID_CATEGORIES.has(exact) ? exact : "Area";
}

function parseAiSuggestions(rawText: string): DeliveryLocationSuggestion[] {
  if (!rawText) return [];
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) cleaned = fenceMatch[1].trim();

  let parsed: any = null;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const startIdx = cleaned.indexOf("{");
    const endIdx = cleaned.lastIndexOf("}");
    if (startIdx >= 0 && endIdx > startIdx) {
      try {
        parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
      } catch {
        return [];
      }
    }
  }

  const list = Array.isArray(parsed?.suggestions)
    ? parsed.suggestions
    : Array.isArray(parsed?.places)
    ? parsed.places
    : Array.isArray(parsed)
    ? parsed
    : [];

  const out: DeliveryLocationSuggestion[] = [];
  const seen = new Set<string>();

  for (const item of list) {
    const name = String(item?.name || "").trim();
    const area = String(item?.area || item?.address || "Dubai, UAE").trim();
    if (!name || name.length < 2) continue;
    const key = name.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, "");
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const fullAddress = String(item?.fullAddress || `${name}, ${area}`).trim();
    out.push({
      name,
      area,
      category: normalizeCategory(item?.category),
      fullAddress,
      source: "ai",
    });
    if (out.length >= 6) break;
  }

  return out;
}

async function fetchAiUaePlaces(query: string): Promise<DeliveryLocationSuggestion[]> {
  const systemPrompt = [
    "You are a fast, strictly factual Dubai & UAE real-places location autocomplete engine for a luxury car rental delivery service.",
    "Given a partial English or Arabic location query, return up to 6 REAL, EXISTING places in Dubai or the UAE (hotels, residential towers, villa communities, airports/terminals, shopping malls, landmarks, streets, or neighborhoods) that best match the user's typing.",
    "STRICT RULES:",
    "- NEVER invent or hallucinate fictional places.",
    "- Prefer Dubai locations first unless the user specifies Abu Dhabi, Sharjah, Ajman, Ras Al Khaimah, or another Emirate.",
    "- Keep names clean, recognizable, and practical for a delivery driver (e.g. 'Marina Gate Tower 1', 'Address Fountain Views', 'Jumeirah Emirates Towers').",
    "- Return ONLY valid JSON matching: {\"suggestions\":[{\"name\":\"...\",\"area\":\"District, Emirate, UAE\",\"category\":\"Hotel|Airport|Mall|Residence|Area|Office\",\"fullAddress\":\"Name, District, Emirate\"}]}",
  ].join("\n");

  const userPrompt = `User is typing delivery location: "${query}". Suggest up to 6 real matching places in Dubai/UAE.`;
  const messagesPayload = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];

  // 1. Primary: Groq (ultra-fast ~250-500ms)
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const groqConfigs: Array<{ model: string; extra: Record<string, any> }> = [
      { model: "openai/gpt-oss-20b", extra: { reasoning_effort: "low", response_format: { type: "json_object" } } },
      { model: "llama-3.1-8b-instant", extra: { response_format: { type: "json_object" } } },
      { model: "qwen/qwen3.8-27b", extra: { response_format: { type: "json_object" } } },
    ];
    for (const { model, extra } of groqConfigs) {
      try {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: messagesPayload,
            temperature: 0.1,
            max_tokens: 450,
            ...extra,
          }),
          signal: AbortSignal.timeout(4500),
        });
        if (res.ok) {
          const json = await res.json();
          const text = json.choices?.[0]?.message?.content?.trim() || "";
          const parsed = parseAiSuggestions(text);
          if (parsed.length > 0) return parsed;
        }
      } catch {
        // Try next model / provider
      }
    }
  }

  // 2. Fallback: OpenAI
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: messagesPayload,
          temperature: 0.1,
          max_tokens: 450,
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const json = await res.json();
        const text = json.choices?.[0]?.message?.content?.trim() || "";
        const parsed = parseAiSuggestions(text);
        if (parsed.length > 0) return parsed;
      }
    } catch {
      // Try next provider
    }
  }

  // 3. Fallback: Gemini
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    for (const model of ["gemini-2.5-flash", "gemini-2.0-flash"]) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: "user", parts: [{ text: userPrompt }] }],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 450,
                responseMimeType: "application/json",
              },
            }),
            signal: AbortSignal.timeout(5000),
          }
        );
        if (res.ok) {
          const json = await res.json();
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
          const parsed = parseAiSuggestions(text);
          if (parsed.length > 0) return parsed;
        }
      } catch {
        // Non-fatal
      }
    }
  }

  return [];
}

function mergeSuggestions(
  curated: DeliveryLocationSuggestion[],
  aiList: DeliveryLocationSuggestion[],
  limit = 7
): DeliveryLocationSuggestion[] {
  const merged: DeliveryLocationSuggestion[] = [];
  const seen = new Set<string>();

  const add = (item: DeliveryLocationSuggestion) => {
    const key = item.name.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, "");
    if (!key || seen.has(key)) return;
    seen.add(key);
    merged.push(item);
  };

  // Prioritize live AI matches when curated list is sparse or doesn't strongly match, while preserving top curated hits
  for (const c of curated.slice(0, 3)) add(c);
  for (const a of aiList) add(a);
  for (const c of curated.slice(3)) add(c);

  return merged.slice(0, limit);
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const q = String(req.nextUrl.searchParams.get("q") || "").trim().slice(0, 120);
    const curated = matchCuratedUaeLocations(q, 6);

    if (q.length < 2) {
      return NextResponse.json({ suggestions: curated, aiPowered: false });
    }

    const cacheKey = q.toLowerCase();
    const cached = suggestionCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return NextResponse.json({ suggestions: cached.suggestions, aiPowered: true, cached: true });
    }

    const aiSuggestions = await fetchAiUaePlaces(q);
    const merged = mergeSuggestions(curated, aiSuggestions, 7);

    if (aiSuggestions.length > 0) {
      if (suggestionCache.size > 300) {
        const oldestKey = suggestionCache.keys().next().value;
        if (oldestKey) suggestionCache.delete(oldestKey);
      }
      suggestionCache.set(cacheKey, { suggestions: merged, ts: Date.now() });
    }

    return NextResponse.json({
      suggestions: merged,
      aiPowered: aiSuggestions.length > 0,
    });
  } catch (err: any) {
    console.error("GET /api/ai/suggest-locations error:", err);
    return NextResponse.json({ suggestions: [], aiPowered: false }, { status: 200 });
  }
}
