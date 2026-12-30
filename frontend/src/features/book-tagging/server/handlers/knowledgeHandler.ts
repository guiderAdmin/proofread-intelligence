import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@shared/server/http.js";
import { getKnowledgeCatalog } from "../ncfKnowledgeEngine.js";
import { resolveNcfTarget } from "../stageSubjectMapper.js";

export async function getKnowledgeHandler(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const classLevel = url.searchParams.get("classLevel") || "";
    const explicitStage = url.searchParams.get("stage") || "";
    const subjectParam = url.searchParams.get("subject") || "";

    const resolved = resolveNcfTarget({
      classLevel,
      subject: subjectParam,
      explicitStage: explicitStage || (!classLevel ? "Middle" : ""),
      explicitSubject: subjectParam,
    });

    const stage = resolved.stage || "Middle";
    const subject = resolved.subject || (stage === "Foundational" ? "All Subjects (Integrated)" : "Science");
    const catalog = getKnowledgeCatalog(stage, subject);

    return NextResponse.json({
      ...catalog,
      resolvedFromClass: resolved,
    });
  } catch (error) {
    return apiError(error, "Unable to load NCF knowledge catalog");
  }
}
