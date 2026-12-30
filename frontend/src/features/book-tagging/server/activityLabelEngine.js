import {
  classifyActivityFormat,
  extractBlockTitle,
  extractPrintedTags,
  normalizeActivityBox,
  normalizeText,
  segmentStudentActivitiesWithStats,
} from "./hybridAuditEngine.js";
import { extractTriggerKeywords } from "./tagMemoryEngine.js";

function pageSectionsLocal(markdown) {
  const matches = Array.from(String(markdown || "").matchAll(/^##\s+Page\s+(\d+)\s*$/gim));
  if (matches.length === 0) return [{ pageNumber: 1, content: String(markdown || "") }];
  return matches.map((match, index) => ({
    pageNumber: Number(match[1]),
    content: String(markdown || "").slice(
      (match.index ?? 0) + match[0].length,
      matches[index + 1]?.index ?? String(markdown || "").length
    ),
  }));
}

function cleanLine(line) {
  return String(line || "").replace(/^#{1,4}\s*/, "").replace(/\s+/g, " ").trim();
}

export function inferHeadingPattern(rawTitle, rawExcerpt = "") {
  const explicit = String(rawTitle || "").trim();
  const source = explicit || String(rawExcerpt || "").trim();
  const beforePunct = source.split(/[:.\-–—\n?!।]/)[0]?.trim() || source;
  const normalized = normalizeText(beforePunct);
  if (!normalized) return "";
  return normalized.split(" ").filter(Boolean).slice(0, 4).join(" ");
}

export function inferZoneFromBox(box) {
  if (!box || !Number.isFinite(Number(box.ymin)) || !Number.isFinite(Number(box.ymax))) {
    return "middle";
  }
  const height = Number(box.ymax) - Number(box.ymin);
  if (height >= 650) return "full_sheet";
  if (Number(box.ymin) >= 560) return "end";
  if (Number(box.ymin) >= 180) return "middle";
  return "top";
}

/**
 * Extracts a word-independent structural format fingerprint from an activity block.
 * Two blocks with completely different topic words share the same signature if they share
 * the same textbook exercise format (e.g. fill-in-the-blanks, MCQ, match columns, draw/paste).
 */
export function extractFormatSignature(rawText = "", explicitFormat = "") {
  const text = String(rawText || "");
  const lower = text.toLowerCase();
  const fmtLower = String(explicitFormat || "").toLowerCase();
  const lines = text
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const hasBlanks = /_{2,}|\.{4,}|\[?\s*_{2,}\s*\]?|\bfill\s+in\s+the\s+blank(s)?\b|रिक्त\s*स्थान/i.test(text);
  const hasNumberedItems =
    /(?:^|\s)(?:\d{1,2}[.)]|q\s*\d{1,2}[.:)]|\([ivx]{1,4}\)|[कखगघ][.)])\s+/im.test(text);
  const hasOptionMarkers =
    /(?:^|\s)(?:\([a-d]\)|[a-d]\)|☐|○|□|\[\s?\])\s+/im.test(text);
  const hasQuestionMarks = /\?/.test(text);
  const hasTrueFalse = /\b(true\s*[/or]+\s*false|t\s*\/\s*f|सही\s*(?:या|\/)\s*गलत)\b/i.test(lower);
  const hasMatchColumns =
    /\b(match\s+the\s+following|column\s+a|column\s+b|match\s+each|मिलान\s+कीजिए)\b/i.test(lower);
  const hasTableCue = /\|.*\|/.test(text) || /\b(table|grid|chart|column|तालिका)\b/i.test(lower);

  let imperativeClass = null;
  if (/\b(draw|colour|color|paste|stick|sketch|paint|cut\s+and\s+paste|trace|चित्र\s+बनाओ|रंग\s+भरो)\b/i.test(lower)) {
    imperativeClass = "visual_creative";
  } else if (/\b(tick|circle|underline|choose|match|encircle|cross\s+out|सही\s+निशान|गोला\s+लगाओ|मिलान)\b/i.test(lower)) {
    imperativeClass = "select_match";
  } else if (/\b(observe|experiment|measure|test|collect|investigate|record|compare|अवलोकन|प्रयोग|नापो)\b/i.test(lower)) {
    imperativeClass = "observe_experiment";
  } else if (/\b(discuss|share|talk|roleplay|act\s+out|partner|group|interview|चर्चा|बताओ|अभिनय)\b/i.test(lower)) {
    imperativeClass = "discuss_share";
  } else if (/\b(fill|complete|write|name|list|answer|state|describe|लिखो|भरो|पूरा\s+करो|उत्तर)\b/i.test(lower)) {
    imperativeClass = "write_fill";
  }

  let formatType = "custom_activity";
  if (hasBlanks || fmtLower.includes("fill-in-the-blanks") || fmtLower.includes("blank")) {
    formatType = "fill_in_blanks";
  } else if (hasTrueFalse || fmtLower.includes("true/false") || fmtLower.includes("true or false")) {
    formatType = "true_false";
  } else if (hasMatchColumns || fmtLower.includes("match")) {
    formatType = "match_columns";
  } else if (hasOptionMarkers || fmtLower.includes("mcq") || fmtLower.includes("multiple choice")) {
    formatType = "mcq";
  } else if (imperativeClass === "visual_creative" || fmtLower.includes("draw") || fmtLower.includes("hands-on")) {
    formatType = "draw_colour_paste";
  } else if (imperativeClass === "observe_experiment" || fmtLower.includes("experiment") || fmtLower.includes("observation")) {
    formatType = "hands_on_steps";
  } else if (imperativeClass === "discuss_share" || fmtLower.includes("discussion") || fmtLower.includes("roleplay")) {
    formatType = "discussion_roleplay";
  } else if (hasTableCue || fmtLower.includes("table") || fmtLower.includes("grid")) {
    formatType = "table_grid";
  } else if ((hasNumberedItems && hasQuestionMarks) || fmtLower.includes("question") || fmtLower.includes("q&a") || fmtLower.includes("writing")) {
    formatType = "short_qa";
  } else if (fmtLower.includes("worksheet")) {
    formatType = "worksheet_box";
  }

  return {
    formatType,
    hasNumberedItems,
    hasBlanks,
    hasOptionMarkers,
    hasQuestionMarks,
    imperativeClass,
    lineCount: Math.max(1, lines.length),
  };
}

/**
 * Pure format-based compatibility check: ignores specific content words completely.
 */
export function formatSignatureMatches(candidateSig, ruleSig, candidateFormat = "", ruleFormat = "") {
  if (!candidateSig || !ruleSig) return false;

  if (
    ruleSig.formatType &&
    ruleSig.formatType !== "custom_activity" &&
    candidateSig.formatType === ruleSig.formatType
  ) {
    return true;
  }

  // Exact structural signal match even if explicit format labels differed
  if (ruleSig.hasBlanks && candidateSig.hasBlanks) return true;
  if (ruleSig.hasOptionMarkers && candidateSig.hasOptionMarkers) return true;

  if (
    ruleSig.imperativeClass &&
    candidateSig.imperativeClass === ruleSig.imperativeClass &&
    (Boolean(ruleSig.hasNumberedItems) === Boolean(candidateSig.hasNumberedItems) ||
      Boolean(ruleSig.hasQuestionMarks) === Boolean(candidateSig.hasQuestionMarks))
  ) {
    return true;
  }

  const normCandFmt = normalizeText(candidateFormat);
  const normRuleFmt = normalizeText(ruleFormat);
  if (
    normCandFmt &&
    normRuleFmt &&
    normRuleFmt !== "student activity" &&
    normRuleFmt !== "custom" &&
    normCandFmt === normRuleFmt
  ) {
    return true;
  }

  return false;
}

/**
 * Validate and construct an ActivityLabelRule payload from reviewer box mapping or feedback.
 */
export function buildActivityLabelPayload({
  title = "",
  excerpt = "",
  box = null,
  activityFormat = "",
  labelKind = "include_activity",
  matchStrategy = "format",
  stage = "",
  subject = "",
  headingPattern = "",
  triggerKeywords = null,
  themeKeywords = null,
}) {
  const cleanExcerpt = String(excerpt || title || "").replace(/\s+/g, " ").trim();
  const cleanTitle = String(title || extractBlockTitle(cleanExcerpt) || "Mapped Activity Block")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);

  const resolvedFormat = String(activityFormat || classifyActivityFormat(cleanExcerpt) || "Student Activity");
  const formatSignature = extractFormatSignature(excerpt || cleanExcerpt, resolvedFormat);

  const normalizedStrategy =
    matchStrategy === "theme" || matchStrategy === "hybrid" || matchStrategy === "format"
      ? matchStrategy
      : "format";

  const normalizedPattern = normalizeText(headingPattern) || inferHeadingPattern(cleanTitle, cleanExcerpt);
  const extractedKeywords =
    Array.isArray(triggerKeywords) && triggerKeywords.length > 0
      ? triggerKeywords.map((k) => normalizeText(k)).filter((k) => k.length >= 3).slice(0, 12)
      : extractTriggerKeywords(cleanExcerpt, cleanTitle, 10);

  const resolvedThemeKeywords =
    Array.isArray(themeKeywords) && themeKeywords.length > 0
      ? themeKeywords.map((k) => normalizeText(k)).filter((k) => k.length >= 3).slice(0, 14)
      : extractedKeywords;

  if (
    !normalizedPattern &&
    extractedKeywords.length === 0 &&
    (!formatSignature || formatSignature.formatType === "custom_activity")
  ) {
    return null;
  }

  const validBox = normalizeActivityBox(box, { allowFullPage: true });
  const typicalZone = validBox ? inferZoneFromBox(validBox) : "middle";

  return {
    title: cleanTitle,
    labelKind: labelKind === "exclude_noise" ? "exclude_noise" : "include_activity",
    matchStrategy: normalizedStrategy,
    stage: ["Foundational", "Preparatory", "Middle"].includes(stage) ? stage : "",
    subject: String(subject || "").trim().slice(0, 100),
    activityFormat: resolvedFormat,
    formatSignature,
    headingPattern: normalizedPattern,
    triggerKeywords: extractedKeywords,
    themeKeywords: resolvedThemeKeywords,
    sampleExcerpt: cleanExcerpt.slice(0, 220),
    typicalZone,
    ...(validBox ? { sampleBox: validBox } : {}),
    enabled: true,
  };
}

function lineMatchesPositiveHeadingOrTheme(lineText, rule) {
  const normLine = normalizeText(lineText);
  if (!normLine) return false;
  const pattern = normalizeText(rule.headingPattern);
  if (pattern && pattern.length >= 3) {
    if (normLine.startsWith(pattern) || normLine.includes(pattern)) {
      return true;
    }
  }
  const kws =
    Array.isArray(rule.themeKeywords) && rule.themeKeywords.length > 0
      ? rule.themeKeywords
      : Array.isArray(rule.triggerKeywords)
      ? rule.triggerKeywords
      : [];
  if (kws.length >= 2) {
    const lineTokens = new Set(normLine.split(" ").filter((t) => t.length >= 3));
    const hits = kws.filter((k) => lineTokens.has(normalizeText(k))).length;
    if (hits >= Math.min(3, kws.length) && hits >= 2) return true;
  }
  return false;
}

function blockMatchesThemeRule(text, title, rule) {
  const normBlock = normalizeText(`${title || ""} ${text || ""}`);
  if (!normBlock) return false;
  const kws =
    Array.isArray(rule.themeKeywords) && rule.themeKeywords.length > 0
      ? rule.themeKeywords
      : Array.isArray(rule.triggerKeywords)
      ? rule.triggerKeywords
      : [];
  if (kws.length > 0) {
    const blockTokens = new Set(normBlock.split(" ").filter((t) => t.length >= 3));
    const hits = kws.filter((k) => blockTokens.has(normalizeText(k))).length;
    const needed = kws.length === 1 ? 1 : Math.min(2, kws.length);
    if (hits >= needed) return true;
  }
  const pattern = normalizeText(rule.headingPattern);
  if (pattern && pattern.length >= 4 && normBlock.includes(pattern)) {
    return true;
  }
  return false;
}

function segmentMatchesNegativeRule(segment, rule) {
  const strategy = rule.matchStrategy || "theme";
  if (strategy === "format" && rule.formatSignature) {
    const candSig = extractFormatSignature(segment.text || "", segment.activityFormat || "");
    if (formatSignatureMatches(candSig, rule.formatSignature, segment.activityFormat, rule.activityFormat)) {
      return true;
    }
  }

  const normSeg = normalizeText(`${segment.title || ""} ${segment.text || ""}`);
  if (!normSeg) return false;
  const pattern = normalizeText(rule.headingPattern);
  if (pattern && pattern.length >= 4 && normSeg.includes(pattern)) {
    return true;
  }
  const kws =
    Array.isArray(rule.themeKeywords) && rule.themeKeywords.length > 0
      ? rule.themeKeywords
      : Array.isArray(rule.triggerKeywords)
      ? rule.triggerKeywords
      : [];
  if (kws.length >= 2) {
    const segTokens = new Set(normSeg.split(" ").filter((t) => t.length >= 3));
    const hits = kws.filter((k) => segTokens.has(normalizeText(k))).length;
    if (hits >= 2 && hits / Math.min(kws.length, 6) >= 0.5) return true;
  }
  return false;
}

function buildPageParagraphBlocks(pageContent) {
  const rawParagraphs = String(pageContent || "")
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 15);
  const allLines = String(pageContent || "").split(/\n+/).map(cleanLine).filter(Boolean);
  const totalPageLines = Math.max(1, allLines.length);

  let cursorLine = 1;
  return rawParagraphs.map((para) => {
    const paraLines = para.split(/\n+/).map(cleanLine).filter(Boolean);
    const lineStart = cursorLine;
    const lineEnd = Math.min(totalPageLines, lineStart + Math.max(0, paraLines.length - 1));
    cursorLine = Math.min(totalPageLines, lineEnd + 1);
    return {
      text: paraLines.join("\n").trim(),
      flatText: paraLines.join(" ").trim(),
      firstLine: paraLines[0] || "",
      lineStart,
      lineEnd,
      totalPageLines,
    };
  });
}

function buildBoxFromLineRange(lineStart, lineEnd, totalPageLines, sampleBox = null) {
  const ymin = Math.max(40, Math.round(((lineStart - 1) / Math.max(1, totalPageLines)) * 900) + 40);
  const ymax = Math.min(960, Math.max(ymin + 85, Math.round((lineEnd / Math.max(1, totalPageLines)) * 900) + 40));
  return sampleBox
    ? {
        ymin,
        xmin: Number(sampleBox.xmin ?? 60),
        ymax,
        xmax: Number(sampleBox.xmax ?? 940),
      }
    : { ymin, xmin: 60, ymax, xmax: 940 };
}

/**
 * Applies reviewer-taught supervised activity boundary labels (format-based, theme-based,
 * hybrid, and negative noise exclusions) + session reviewer-drawn boxes onto parsed textbook markdown.
 */
export function applySupervisedActivityLabels(
  markdown,
  labelRules = [],
  { granularity = "block", reviewerMappedBlocks = [], supervisedOnly = false } = {}
) {
  const baseResult = segmentStudentActivitiesWithStats(markdown, { granularity });
  const activeRules = (Array.isArray(labelRules) ? labelRules : []).filter(
    (r) => r && r.enabled !== false
  );
  const includeRules = activeRules.filter((r) => r.labelKind !== "exclude_noise");
  const excludeRules = activeRules.filter((r) => r.labelKind === "exclude_noise");

  const matchedIncludeLabelIds = new Set();
  const matchedExcludeLabelIds = new Set();
  let extraNoiseCount = 0;

  const customSegments = [];
  if (granularity !== "whole_page" && includeRules.length > 0) {
    const formatRules = includeRules.filter(
      (r) => (r.matchStrategy || "format") === "format" || r.matchStrategy === "hybrid"
    );
    const themeOrHeaderRules = includeRules.filter(
      (r) =>
        r.matchStrategy === "theme" ||
        r.matchStrategy === "hybrid" ||
        Boolean(r.headingPattern && String(r.headingPattern).length >= 5) ||
        !r.formatSignature ||
        r.formatSignature.formatType === "custom_activity"
    );

    for (const page of pageSectionsLocal(markdown)) {
      const lines = page.content.split(/\n+/).map(cleanLine).filter(Boolean);
      const totalPageLines = Math.max(1, lines.length);

      // Pass A: Heading / Theme line-start rules
      if (themeOrHeaderRules.length > 0) {
        for (let i = 0; i < lines.length; i++) {
          const matchedRule = themeOrHeaderRules.find((rule) => {
            if (rule.matchStrategy === "hybrid" && rule.formatSignature) {
              const lookahead = lines.slice(i, Math.min(lines.length, i + 4)).join("\n");
              const sig = extractFormatSignature(lookahead);
              return (
                lineMatchesPositiveHeadingOrTheme(lines[i], rule) &&
                formatSignatureMatches(sig, rule.formatSignature, "", rule.activityFormat)
              );
            }
            return lineMatchesPositiveHeadingOrTheme(lines[i], rule);
          });
          if (!matchedRule) continue;

          const blockLines = [lines[i]];
          let blockLen = lines[i].length;
          let endIdx = i;
          for (let j = i + 1; j < lines.length && blockLen < 750; j++) {
            const nextLine = lines[j];
            if (themeOrHeaderRules.some((r) => lineMatchesPositiveHeadingOrTheme(nextLine, r))) break;
            if (excludeRules.some((r) => lineMatchesPositiveHeadingOrTheme(nextLine, r))) break;
            blockLines.push(nextLine);
            blockLen += nextLine.length;
            endIdx = j;
          }
          i = endIdx;

          const text = blockLines.join(" ").trim();
          if (text.length < 15) continue;

          const ruleId = String(matchedRule.id || matchedRule._id || "");
          if (ruleId) matchedIncludeLabelIds.add(ruleId);
          const lineStart = Math.max(1, endIdx - blockLines.length + 2);
          const lineEnd = endIdx + 1;
          const startRatio = (lineStart - 1) / totalPageLines;
          const positionAnchor =
            blockLines.length / totalPageLines >= 0.68 && blockLines.length >= 4
              ? "full_sheet"
              : startRatio >= 0.58
              ? "end"
              : startRatio >= 0.18
              ? "middle"
              : "top";

          customSegments.push({
            id: `p${page.pageNumber}-lbl-${customSegments.length + 1}`,
            pageNumber: page.pageNumber,
            text,
            title: extractBlockTitle(blockLines[0]),
            activityFormat: matchedRule.activityFormat || classifyActivityFormat(text),
            lineStart,
            lineEnd,
            totalPageLines,
            positionAnchor,
            printedTags: extractPrintedTags(text),
            box: buildBoxFromLineRange(lineStart, lineEnd, totalPageLines, matchedRule.sampleBox),
            detectionSource: "supervised_label",
            matchedLabelTitle: matchedRule.title,
            matchedByStrategy: matchedRule.matchStrategy || "theme",
            labelRuleId: ruleId,
          });
        }
      }

      // Pass B: Format-fingerprint & semantic theme paragraph matching (word-independent for "format"!)
      const paragraphs = buildPageParagraphBlocks(page.content);
      for (const para of paragraphs) {
        const paraSig = extractFormatSignature(para.text, classifyActivityFormat(para.flatText));
        const paraFormat = classifyActivityFormat(para.flatText);

        let matchedRule = null;
        let matchedStrategy = "format";

        // 1) Pure Format rules (match structure/format even with 0 shared words!)
        for (const rule of formatRules) {
          const ruleSig = rule.formatSignature || extractFormatSignature(rule.sampleExcerpt || "", rule.activityFormat);
          const fmtOk = formatSignatureMatches(paraSig, ruleSig, paraFormat, rule.activityFormat);
          if (!fmtOk) continue;

          if (rule.matchStrategy === "hybrid") {
            if (!blockMatchesThemeRule(para.flatText, para.firstLine, rule)) continue;
            matchedRule = rule;
            matchedStrategy = "hybrid";
            break;
          }
          if ((rule.matchStrategy || "format") === "format") {
            matchedRule = rule;
            matchedStrategy = "format";
            break;
          }
        }

        // 2) Theme rules (match what is said inside the block regardless of layout)
        if (!matchedRule) {
          for (const rule of includeRules.filter((r) => r.matchStrategy === "theme")) {
            if (blockMatchesThemeRule(para.flatText, para.firstLine, rule)) {
              matchedRule = rule;
              matchedStrategy = "theme";
              break;
            }
          }
        }

        if (!matchedRule) continue;

        const normFlat = normalizeText(para.flatText);
        const alreadyCaptured = customSegments.some(
          (c) =>
            c.pageNumber === page.pageNumber &&
            (normalizeText(c.text).includes(normFlat.slice(0, 35)) ||
              normFlat.includes(normalizeText(c.text).slice(0, 35)))
        );
        if (alreadyCaptured) continue;

        const ruleId = String(matchedRule.id || matchedRule._id || "");
        if (ruleId) matchedIncludeLabelIds.add(ruleId);

        const startRatio = (para.lineStart - 1) / para.totalPageLines;
        const positionAnchor =
          startRatio >= 0.58 ? "end" : startRatio >= 0.18 ? "middle" : "top";

        customSegments.push({
          id: `p${page.pageNumber}-fmt-${customSegments.length + 1}`,
          pageNumber: page.pageNumber,
          text: para.flatText,
          title: extractBlockTitle(para.firstLine),
          activityFormat: matchedRule.activityFormat || paraFormat,
          lineStart: para.lineStart,
          lineEnd: para.lineEnd,
          totalPageLines: para.totalPageLines,
          positionAnchor,
          printedTags: extractPrintedTags(para.flatText),
          box: buildBoxFromLineRange(para.lineStart, para.lineEnd, para.totalPageLines, matchedRule.sampleBox),
          detectionSource: "supervised_label",
          matchedLabelTitle: matchedRule.title,
          matchedByStrategy: matchedStrategy,
          labelRuleId: ruleId,
        });
      }
    }
  }

  // Merge custom supervised segments with standard heuristic segments without duplicating overlapping page blocks
  const mergedSegments = [];
  if (!supervisedOnly) {
    for (const seg of baseResult.segments) {
      mergedSegments.push({
        ...seg,
        detectionSource: seg.detectionSource || "heuristic",
      });
    }
  }

  for (const custom of customSegments) {
    const normCustom = normalizeText(custom.text);
    const overlapsExisting = mergedSegments.some((existing) => {
      if (existing.pageNumber !== custom.pageNumber) return false;
      const normExisting = normalizeText(existing.text);
      if (normExisting.includes(normCustom.slice(0, 35)) || normCustom.includes(normExisting.slice(0, 35))) {
        return true;
      }
      return (
        Math.max(existing.lineStart || 0, custom.lineStart || 0) <=
        Math.min(existing.lineEnd || 0, custom.lineEnd || 0)
      );
    });

    if (overlapsExisting) {
      const hitIdx = mergedSegments.findIndex(
        (e) =>
          e.pageNumber === custom.pageNumber &&
          (normalizeText(e.text).includes(normCustom.slice(0, 35)) ||
            Math.max(e.lineStart || 0, custom.lineStart || 0) <= Math.min(e.lineEnd || 0, custom.lineEnd || 0))
      );
      if (hitIdx >= 0) {
        mergedSegments[hitIdx] = {
          ...mergedSegments[hitIdx],
          box: mergedSegments[hitIdx].box || custom.box,
          detectionSource: "supervised_label",
          matchedLabelTitle: custom.matchedLabelTitle,
          matchedByStrategy: custom.matchedByStrategy,
          labelRuleId: custom.labelRuleId,
        };
      }
    } else {
      mergedSegments.push(custom);
    }
  }

  // Apply negative noise exclusion labels
  const filteredSegments = mergedSegments.filter((seg) => {
    const negRule = excludeRules.find((rule) => segmentMatchesNegativeRule(seg, rule));
    if (negRule) {
      const ruleId = String(negRule.id || negRule._id || "");
      if (ruleId) matchedExcludeLabelIds.add(ruleId);
      extraNoiseCount += 1;
      return false;
    }
    return true;
  });

  // Merge active session reviewer-mapped blocks (always preserved as authoritative user mappings)
  if (granularity !== "whole_page" && Array.isArray(reviewerMappedBlocks)) {
    for (const mapped of reviewerMappedBlocks) {
      if (!mapped || !mapped.pageNumber) continue;
      const existingIdx = filteredSegments.findIndex((s) => s.id === mapped.id);
      const formatted = {
        id: mapped.id || `p${mapped.pageNumber}-map-${filteredSegments.length + 1}`,
        pageNumber: Number(mapped.pageNumber),
        text: String(mapped.rawText || mapped.excerpt || mapped.title || "").trim(),
        title: String(mapped.title || "Reviewer Mapped Activity"),
        activityFormat: String(mapped.activityFormat || "Student Activity"),
        lineStart: Number(mapped.lineStart || 1),
        lineEnd: Number(mapped.lineEnd || 1),
        positionAnchor: mapped.positionAnchor || inferZoneFromBox(mapped.box),
        printedTags: extractPrintedTags(mapped.rawText || mapped.excerpt || ""),
        ...(mapped.box ? { box: mapped.box } : {}),
        detectionSource: "reviewer_mapped",
        matchedLabelTitle: mapped.matchedLabelTitle || mapped.title,
        matchedByStrategy: mapped.matchedByStrategy || "format",
        labelRuleId: mapped.labelRuleId,
      };
      if (existingIdx >= 0) {
        filteredSegments[existingIdx] = formatted;
      } else {
        filteredSegments.push(formatted);
      }
    }
  }

  filteredSegments.sort(
    (a, b) => a.pageNumber - b.pageNumber || (a.lineStart || 0) - (b.lineStart || 0)
  );

  return {
    segments: filteredSegments.slice(0, 1000),
    skippedNoiseCount: baseResult.skippedNoiseCount + extraNoiseCount,
    matchedIncludeLabelIds: Array.from(matchedIncludeLabelIds),
    matchedExcludeLabelIds: Array.from(matchedExcludeLabelIds),
  };
}

export function serializeActivityLabelRule(doc) {
  const d = doc?.toObject ? doc.toObject() : doc;
  return {
    id: String(d._id || d.id),
    title: d.title || "",
    labelKind: d.labelKind === "exclude_noise" ? "exclude_noise" : "include_activity",
    matchStrategy:
      d.matchStrategy === "theme" || d.matchStrategy === "hybrid" || d.matchStrategy === "format"
        ? d.matchStrategy
        : "format",
    stage: d.stage || "",
    subject: d.subject || "",
    activityFormat: d.activityFormat || "Student Activity",
    ...(d.formatSignature ? { formatSignature: d.formatSignature } : {}),
    headingPattern: d.headingPattern || "",
    triggerKeywords: Array.isArray(d.triggerKeywords) ? d.triggerKeywords : [],
    themeKeywords: Array.isArray(d.themeKeywords) ? d.themeKeywords : Array.isArray(d.triggerKeywords) ? d.triggerKeywords : [],
    sampleExcerpt: d.sampleExcerpt || "",
    typicalZone: d.typicalZone || "middle",
    ...(d.sampleBox ? { sampleBox: d.sampleBox } : {}),
    enabled: d.enabled !== false,
    matchCount: Number(d.matchCount || 0),
    confirmCount: Number(d.confirmCount || 1),
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : new Date().toISOString(),
  };
}
