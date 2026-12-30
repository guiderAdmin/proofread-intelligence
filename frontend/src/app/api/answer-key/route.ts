import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { connectDb } from "@shared/server/db.js";
import { apiError, HttpError, readJsonBody } from "@shared/server/http.js";
import { getClient, resolveActiveAiConfig, resolveModel, GEMINI_FAST } from "@features/proofreader/server/services/gemini.js";
import Book from "@features/proofreader/server/models/Book.js";
import Page from "@features/proofreader/server/models/Page.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request);
    const { bookId, pageNumber } = body;

    if (!bookId || !pageNumber) {
      throw new HttpError(400, "bookId and pageNumber are required");
    }

    await connectDb();
    const [book, page] = await Promise.all([
      Book.findById(bookId).lean(),
      Page.findOne({ bookId, pageNumber: Number(pageNumber) }).lean(),
    ]);

    if (!page) {
      throw new HttpError(404, `Page ${pageNumber} not found for this book`);
    }

    const pageText = (page as any).structuredText || (page as any).textExtract || "";
    if (!pageText.trim()) {
      return NextResponse.json({
        pageNumber: Number(pageNumber),
        chapterTitle: `Page ${pageNumber}`,
        subject: (book as any)?.subject || "General",
        hasExercises: false,
        exercises: [],
        generatedAt: new Date().toISOString(),
      });
    }

    const prompt = `You are an expert textbook pedagogue and curriculum solutions author.
Extract all exercises, questions, problems, multiple choice questions, and math problems present in the following textbook page text.
For each exercise found, solve it completely with clear reasoning and provide the correct answer key.
If NO exercises, questions, or problems exist on this page, return hasExercises: false and exercises: [].

Book Title: ${(book as any)?.title || "Textbook"}
Subject: ${(book as any)?.subject || "Curriculum"}
Page: ${pageNumber}

Page Text Extract:
${pageText.slice(0, 10000)}`;

    const activeCfg = await resolveActiveAiConfig({
      provider: (book as any)?.aiProvider,
      model: (book as any)?.model,
      apiKey: (book as any)?.customApiKey,
      baseUrl: (book as any)?.customBaseUrl,
    });

    let rawText = "{}";
    if (activeCfg.provider === "openai") {
      if (!activeCfg.apiKey) {
        throw new HttpError(400, "OpenAI / ChatGPT API key is missing. Configure it in Settings.");
      }
      const client = new OpenAI({
        apiKey: activeCfg.apiKey,
        baseURL: activeCfg.baseUrl || undefined,
        timeout: 45000,
      });
      const isReasoning = /^(o[134](-|$)|gpt-5)/i.test(String(activeCfg.model || ""));
      const oaRes = await client.chat.completions.create({
        model: activeCfg.model || "gpt-4o",
        messages: [
          {
            role: "system",
            content:
              "Return ONLY a valid JSON object with fields: hasExercises (boolean), chapterTitle (string), subject (string), exercises (array of { questionNumber, sectionTitle, questionText, options, answer, explanation, questionType, difficulty }).",
          },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_object" },
        ...(isReasoning ? {} : { temperature: 0.1 }),
      });
      rawText = oaRes.choices?.[0]?.message?.content || "{}";
    } else {
      const ai = getClient(activeCfg.apiKey);
      const response = await ai.models.generateContent({
        model: resolveModel(activeCfg.model || (book as any)?.model || GEMINI_FAST),
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          maxOutputTokens: 2500,
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: {
            type: "object",
            properties: {
              hasExercises: { type: "boolean" },
              chapterTitle: { type: "string" },
              subject: { type: "string" },
              exercises: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    questionNumber: { type: "string" },
                    sectionTitle: { type: "string" },
                    questionText: { type: "string" },
                    options: {
                      type: "array",
                      items: { type: "string" },
                    },
                    answer: { type: "string" },
                    explanation: { type: "string" },
                    questionType: {
                      type: "string",
                      enum: [
                        "mcq",
                        "fill_in_the_blank",
                        "true_false",
                        "short_answer",
                        "long_answer",
                        "match_following",
                        "grammar_correction",
                        "math_solution",
                      ],
                    },
                    difficulty: {
                      type: "string",
                      enum: ["easy", "medium", "hard"],
                    },
                  },
                  required: ["questionNumber", "sectionTitle", "questionText", "answer", "questionType"],
                },
              },
            },
            required: ["hasExercises", "exercises"],
          },
        },
      });
      rawText = response.text || "{}";
    }
    let parsed: any = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { hasExercises: false, exercises: [] };
    }

    const exercises = (parsed.exercises || []).map((ex: any, idx: number) => ({
      id: ex.id || `p${pageNumber}-q${idx + 1}-${Date.now()}`,
      questionNumber: String(ex.questionNumber || idx + 1),
      sectionTitle: String(ex.sectionTitle || "Exercises"),
      questionText: String(ex.questionText || "").trim(),
      options: Array.isArray(ex.options) ? ex.options.map(String) : undefined,
      answer: String(ex.answer || "").trim(),
      explanation: String(ex.explanation || "").trim(),
      questionType: ex.questionType || "short_answer",
      difficulty: ex.difficulty || "medium",
    }));

    const result = {
      pageNumber: Number(pageNumber),
      chapterTitle: parsed.chapterTitle || `Page ${pageNumber}`,
      subject: parsed.subject || (book as any)?.subject || "Curriculum",
      hasExercises: Boolean(parsed.hasExercises && exercises.length > 0),
      exercises,
      generatedAt: new Date().toISOString(),
    };

    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "Could not generate answer key");
  }
}
