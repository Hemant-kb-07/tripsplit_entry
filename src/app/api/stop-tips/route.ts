import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";

export interface TipItem {
  name: string;
  description: string;
}

export interface StopTipsPayload {
  stopName: string;
  places: TipItem[];
  foods: TipItem[];
  source: "gemini" | "fallback";
  message?: string;
}

function buildFallbackTips(stopName: string, reason: string): StopTipsPayload {
  return {
    stopName,
    places: [
      {
        name: `${stopName} Old Quarter & Heritage Walk`,
        description:
          "Explore historic streets, local architecture, and main cultural landmarks on foot.",
      },
      {
        name: `${stopName} Central Bazaar`,
        description:
          "Great spot for evening strolls, regional handicrafts, and group photos.",
      },
      {
        name: `${stopName} Sunset Viewpoint`,
        description:
          "Catch panoramic views of the city/landscape during golden hour.",
      },
    ],
    foods: [
      {
        name: `Signature ${stopName} Thali / Platter`,
        description:
          "Best way for a group to sample multiple regional dishes together.",
      },
      {
        name: "Local Street Chai & Savory Snacks",
        description:
          "Quick, budget-friendly stop between sightseeing legs.",
      },
    ],
    source: "fallback",
    message: reason,
  };
}

export async function POST(request: Request) {
  let stopName = "";
  let tripContext = "";

  try {
    const body = (await request.json()) as {
      stopName?: string;
      tripContext?: string;
    };
    stopName = (body.stopName || "").trim();
    tripContext = (body.tripContext || "").trim();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  if (!stopName) {
    return NextResponse.json(
      { error: "stopName is required" },
      { status: 400 }
    );
  }

  const apiKey = process.env.TRIPSPLIT_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      buildFallbackTips(
        stopName,
        "TRIPSPLIT_API_KEY is not configured; showing fallback tips."
      )
    );
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });
    const prompt = `You are a concise travel concierge for group road/rail trips.
For the destination "${stopName}"${tripContext ? ` (Trip context: ${tripContext})` : ""}, suggest:
- Exactly 3 must-visit places (concise name + 1-sentence reason)
- Exactly 2 iconic local foods/dishes to try (concise dish name + 1-sentence tip)`;

    const candidateModels = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
    let responseText = "";
    let lastModelError: unknown = null;

    for (const model of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                places: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      description: { type: Type.STRING },
                    },
                    required: ["name", "description"],
                  },
                },
                foods: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      description: { type: Type.STRING },
                    },
                    required: ["name", "description"],
                  },
                },
              },
              required: ["places", "foods"],
            },
          },
        });
        responseText = response.text?.trim() || "";
        if (responseText) break;
      } catch (err) {
        lastModelError = err;
      }
    }

    if (!responseText) {
      throw lastModelError ?? new Error("Empty response from Gemini API");
    }

    const cleaned = responseText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsed = JSON.parse(cleaned) as {
      places?: TipItem[];
      foods?: TipItem[];
    };

    const places = Array.isArray(parsed.places) ? parsed.places.slice(0, 3) : [];
    const foods = Array.isArray(parsed.foods) ? parsed.foods.slice(0, 2) : [];

    if (places.length === 0 || foods.length === 0) {
      return NextResponse.json(
        buildFallbackTips(
          stopName,
          "AI returned an incomplete response; showing fallback tips."
        )
      );
    }

    const payload: StopTipsPayload = {
      stopName,
      places,
      foods,
      source: "gemini",
    };
    return NextResponse.json(payload);
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : "Unable to reach Gemini API";
    return NextResponse.json(
      buildFallbackTips(stopName, `AI tips unavailable (${reason}); showing fallback tips.`)
    );
  }
}
