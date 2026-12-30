import test from "node:test";
import assert from "node:assert/strict";
import {
  excerptIsGrounded,
  extractPrintedTags,
  groundActivityBoxesFromLayout,
  normalizeActivityBox,
  prepareActivities,
  retrieveCompetencyCandidates,
  segmentStudentActivities,
  segmentStudentActivitiesWithStats,
  validateAuditActivities,
} from "../../server/hybridAuditEngine.js";
import {
  prepareProofreaderPageTagging,
  reconcileProofreaderTaggingResult,
} from "../../server/proofreaderTaggingBridge.js";

test("segments English, Hindi, and Sanskrit student activities cleanly while skipping non-activity headings", () => {
  const markdown = `# Chapter 3
## Page 2
Learning Outcomes:
Understand physical measurement.

Activity: Measure the temperature and volume of water using suitable instruments.
Record your observations in a table.
## Page 3
1. Classify the materials as magnetic or non-magnetic.
## Page 4
गतिविधि: अपने आसपास के पौधों का अवलोकन कीजिए।`;

  const segments = segmentStudentActivities(markdown);
  assert.equal(segments.length, 3);
  assert.deepEqual(segments.map((s) => s.pageNumber), [2, 3, 4]);
});

test("shortlists relevant official competencies across Science, Preparatory CT & AI, and Middle CT & AI", () => {
  const sciCandidates = retrieveCompetencyCandidates(
    "Measure the temperature and volume of water using suitable instruments",
    "Middle",
    "Science"
  );
  assert.ok(sciCandidates.some((c) => c.competencyCode === "C-1.3"));

  const prepCtAi = retrieveCompetencyCandidates(
    "Identify parts of a computer and build a block-based animation in Scratch",
    "Preparatory",
    "CT and AI"
  );
  assert.deepEqual(
    prepCtAi.map((c) => c.competencyCode).sort(),
    ["C-1.1", "C-1.2", "C-2.1", "C-2.2", "C-2.3", "C-3.1"]
  );

  const midCtAi = retrieveCompetencyCandidates(
    "Identify ethical issues such as bias and fairness in AI usage",
    "Middle",
    "CT and AI"
  );
  assert.deepEqual(
    midCtAi.map((c) => c.competencyCode).sort(),
    ["C-1.1", "C-1.2", "C-2.1", "C-3.1", "C-3.2", "C-4.1", "C-5.1"]
  );
  assert.ok(midCtAi.some((c) => c.competencyCode === "C-4.1"));
});

test("validateAuditActivities rejects invented codes, ungrounded quotes, and invalid skills, while computing Correct/Incorrect/Missing/Needs Review", () => {
  const markdown = `## Page 2
Activity: Measure the temperature and volume of water using suitable instruments. (CG-2 | C-1.3)
## Page 3
Activity: Classify the given objects as solid, liquid, or gas based on shape and volume. (C-1.1)`;

  const prepared = prepareActivities(markdown, "Middle", "Science");
  const validSkill = "Critical Thinking and Problem Solving";

  const validated = validateAuditActivities(
    [
      {
        segmentId: prepared[0].id,
        activityName: "Measure water",
        competencyCode: "C-1.3",
        sourceExcerpt: "Measure the temperature and volume of water",
        confidence: 0.9,
        skillName: validSkill,
        sdgGoals: ["SDG 4", "SDG 99"],
        whyCurricularGoalFits: "Covers properties of matter.",
        whyCompetencyFits: "Students measure temperature and volume.",
        whySkillFits: "Students analyze measurements.",
      },
      {
        segmentId: prepared[1].id,
        activityName: "Classify states of matter",
        competencyCode: "C-1.1",
        sourceExcerpt: "Classify the given objects as solid, liquid, or gas",
        confidence: 0.88,
        skillName: validSkill,
        sdgGoals: [],
      },
    ],
    prepared,
    "Middle",
    "Science"
  );

  assert.equal(validated.length, 2);
  // First had CG-2 printed, whereas C-1.3 belongs to CG-1 -> Incorrect!
  assert.equal(validated[0].auditStatus, "Incorrect");
  assert.equal(validated[0].curricularGoalCode, "CG-1");
  assert.deepEqual(validated[0].sdgGoals, ["SDG 4"]);
  // Second had C-1.1 printed matching verified C-1.1 -> Correct!
  assert.equal(validated[1].auditStatus, "Correct");

  // Hallucinated codes and invented quotes must be strictly dropped
  const rejected = validateAuditActivities(
    [
      {
        segmentId: prepared[0].id,
        competencyCode: "C-99.9",
        sourceExcerpt: "completely fabricated text not in document",
        confidence: 1,
        skillName: validSkill,
      },
      {
        segmentId: prepared[0].id,
        competencyCode: "C-1.3",
        sourceExcerpt: "completely fabricated text not in document",
        confidence: 0.95,
        skillName: validSkill,
      },
      {
        segmentId: prepared[0].id,
        competencyCode: "C-1.3",
        sourceExcerpt: "Measure the temperature and volume of water",
        confidence: 0.95,
        skillName: "Imaginary Nonexistent Skill",
      },
    ],
    prepared,
    "Middle",
    "Science"
  );
  assert.equal(rejected.length, 0);
});

test("extractPrintedTags and proofreaderTaggingBridge cooperate cleanly", () => {
  const tags = extractPrintedTags("Practice: CG-1 | C-1.3 [SDG 4]");
  assert.deepEqual(tags.curricularGoals, ["CG-1"]);
  assert.deepEqual(tags.competencies, ["C-1.3"]);
  assert.deepEqual(tags.sdgs, ["SDG 4"]);

  const prep = prepareProofreaderPageTagging({
    book: { classLevel: "Class 6", subject: "Science", taggingConfig: { enabled: true } },
    pageNumber: 5,
    text: "Activity: Measure the temperature and volume of water.\nPrinted Tag: CG-99 | C-1.3",
  });

  assert.equal(prep.enabled, true);
  assert.equal(prep.stage, "Middle");
  assert.equal(prep.subject, "Science");
  assert.ok(prep.deterministicIssues.length >= 1, "Invalid printed CG-99 must be flagged deterministically");

  const merged = reconcileProofreaderTaggingResult({
    rawPageTags: [
      {
        segmentId: prep.preparedActivities[0].id,
        competencyCode: "C-1.3",
        sourceExcerpt: "Measure the temperature and volume of water",
        confidence: 0.9,
        skillName: "Critical Thinking and Problem Solving",
      },
    ],
    aiIssues: [
      { type: "ncf_tagging", quote: "bad tag", suggestion: "C-99.9", explanation: "hallucinated" },
      { type: "ncf_tagging", quote: "real tag", suggestion: "CG-1 | C-1.3", explanation: "verified" },
    ],
    preparedActivities: prep.preparedActivities,
    stage: prep.stage,
    subject: prep.subject,
    deterministicIssues: prep.deterministicIssues,
  });

  assert.equal(merged.pageTags.length, 1);
  assert.ok(!merged.verifiedIssues.some((i) => i.suggestion === "C-99.9"));
  assert.ok(merged.verifiedIssues.some((i) => i.suggestion === "CG-1 | C-1.3"));
});

test("segmentStudentActivities scales across whole books (15+ pages) without early truncation", () => {
  const pages = [];
  for (let p = 1; p <= 18; p++) {
    pages.push(`## Page ${p}\nActivity ${p}: Observe and measure sample ${p} using a clean beaker and thermometer.`);
  }
  const segments = segmentStudentActivities(pages.join("\n\n"));
  assert.equal(segments.length, 18);
  assert.equal(segments[0].pageNumber, 1);
  assert.equal(segments[17].pageNumber, 18);
});

test("detects real Indian K-8 textbook exercise headers across sections and languages", () => {
  const textbook = `## Page 6
A. Tick the correct option for each material below.
(a) Copper is a conductor of electricity.

Check Your Progress
Classify the solutions into acidic and basic categories.

Let's Practise
Measure the length and weight of three classroom objects.

सही उत्तर चुनिए: पौधों में भोजन बनाने की प्रक्रिया क्या कहलाती है?`;

  const segments = segmentStudentActivities(textbook);
  assert.equal(segments.length, 4);
  assert.ok(segments[0].text.startsWith("A. Tick the correct option"));
  assert.ok(segments[1].text.startsWith("Check Your Progress"));
  assert.ok(segments[2].text.startsWith("Let's Practise"));
  assert.ok(segments[3].text.startsWith("सही उत्तर चुनिए"));
});

test("excludes OMR/boilerplate blocks and grounds minor OCR word-order excerpts cleanly", () => {
  const withBoilerplate = `## Page 80
OMR Test Instructions
Use a blue or black ballpoint pen to darken the circles completely.
Copyright 2025 Publisher Press. All rights reserved.

Activity 4: Observe and compare how light passes through glass and wood.`;

  const segments = segmentStudentActivities(withBoilerplate);
  assert.equal(segments.length, 1);
  assert.ok(segments[0].text.startsWith("Activity 4:"));

  assert.equal(
    excerptIsGrounded(
      "Observe and compare light passes through glass and wood",
      segments[0].text
    ),
    true
  );
  assert.equal(
    excerptIsGrounded(
      "Completely invented ungrounded sentence about planets",
      segments[0].text
    ),
    false
  );
});

test("normalizeActivityBox clamps bounded boxes and rejects full-page or tiny rectangles", () => {
  assert.deepEqual(normalizeActivityBox([119.6, 55.2, 380.4, 945.1]), {
    ymin: 120,
    xmin: 55,
    ymax: 380,
    xmax: 945,
  });
  assert.deepEqual(normalizeActivityBox({ ymin: -10, xmin: 40, ymax: 300, xmax: 1050 }), {
    ymin: 0,
    xmin: 40,
    ymax: 300,
    xmax: 1000,
  });
  assert.equal(normalizeActivityBox([0, 0, 1000, 1000]), undefined);
  assert.equal(normalizeActivityBox([10, 10, 960, 960]), undefined);
  assert.equal(normalizeActivityBox([100, 100, 102, 200]), undefined);
  assert.equal(normalizeActivityBox([300, 300, 100, 200]), undefined);
});

test("validateAuditActivities preserves bounded box_2d and validates visual picture activities strictly", () => {
  const validSkill = "Critical Thinking and Problem Solving";
  const validated = validateAuditActivities(
    [
      {
        segmentId: "p3-v1",
        pageNumber: 3,
        box_2d: [140, 80, 420, 920],
        activityName: "Picture Study: Parts of a leaf",
        competencyCode: "C-3.1",
        sourceExcerpt: "Observe the diagram and label petiole and midrib",
        confidence: 0.91,
        skillName: validSkill,
        whyCompetencyFits: "Students observe biological structures in a diagram.",
      },
      {
        segmentId: "p3-v2-overlap",
        pageNumber: 3,
        box_2d: [145, 85, 418, 918],
        activityName: "Duplicate overlapping visual box",
        competencyCode: "C-3.1",
        sourceExcerpt: "Duplicate overlapping visual box",
        confidence: 0.9,
        skillName: validSkill,
      },
      {
        segmentId: "p3-v3-bad-code",
        pageNumber: 3,
        box_2d: [500, 80, 720, 920],
        activityName: "Fake Code Visual",
        competencyCode: "C-99.9",
        sourceExcerpt: "Observe the diagram",
        confidence: 0.95,
        skillName: validSkill,
      },
      {
        segmentId: "p4-v1-wrong-page",
        pageNumber: 4,
        box_2d: [500, 80, 720, 920],
        activityName: "Wrong Page",
        competencyCode: "C-3.1",
        sourceExcerpt: "Observe the diagram",
        confidence: 0.95,
        skillName: validSkill,
      },
    ],
    [],
    "Middle",
    "Science",
    { allowVisualActivities: true, allowedPages: [3] }
  );

  assert.equal(validated.length, 1);
  assert.equal(validated[0].id, "p3-v1");
  assert.equal(validated[0].pageNum, 3);
  assert.deepEqual(validated[0].box, { ymin: 140, xmin: 80, ymax: 420, xmax: 920 });
  assert.equal(validated[0].boxSource, "ai");
});

test("groundActivityBoxesFromLayout falls back to PDF layout words and proofreader bridge wires box_2d", () => {
  const prep = prepareProofreaderPageTagging({
    book: { classLevel: "Class 6", subject: "Science", taggingConfig: { enabled: true } },
    pageNumber: 2,
    text: "Activity 1: Measure temperature and volume of water cleanly.",
  });

  assert.ok(prep.taggingContext.includes("BOUNDED ACTIVITY BLOCK PROTOCOL"));

  const layoutItems = [
    { str: "Activity", xmin: 100, ymin: 220, xmax: 165, ymax: 240, source: "pdf_text" },
    { str: "1:", xmin: 170, ymin: 220, xmax: 185, ymax: 240, source: "pdf_text" },
    { str: "Measure", xmin: 192, ymin: 220, xmax: 265, ymax: 240, source: "pdf_text" },
    { str: "temperature", xmin: 272, ymin: 220, xmax: 370, ymax: 240, source: "pdf_text" },
    { str: "and", xmin: 378, ymin: 220, xmax: 405, ymax: 240, source: "pdf_text" },
    { str: "volume", xmin: 412, ymin: 220, xmax: 470, ymax: 240, source: "pdf_text" },
    { str: "of", xmin: 476, ymin: 220, xmax: 492, ymax: 240, source: "pdf_text" },
    { str: "water", xmin: 498, ymin: 220, xmax: 545, ymax: 240, source: "pdf_text" },
    { str: "cleanly.", xmin: 552, ymin: 220, xmax: 615, ymax: 240, source: "pdf_text" },
  ];

  const reconciled = reconcileProofreaderTaggingResult({
    rawPageTags: [
      {
        segmentId: prep.preparedActivities[0].id,
        competencyCode: "C-1.3",
        sourceExcerpt: "Measure temperature and volume of water",
        confidence: 0.9,
        skillName: "Critical Thinking and Problem Solving",
      },
    ],
    aiIssues: [],
    preparedActivities: prep.preparedActivities,
    stage: prep.stage,
    subject: prep.subject,
    deterministicIssues: [],
    pageNumber: 2,
    layoutItems,
  });

  assert.equal(reconciled.pageTags.length, 1);
  assert.ok(reconciled.pageTags[0].box);
  assert.equal(reconciled.pageTags[0].boxSource, "pdf_text");
  assert.ok(reconciled.pageTags[0].box.xmin <= 100);
  assert.ok(reconciled.pageTags[0].box.xmax >= 545);

  const directGrounded = groundActivityBoxesFromLayout(
    [
      {
        id: "t1",
        pageNum: 2,
        sourceExcerpt: "Measure temperature and volume",
        rawTaskText: "Activity 1: Measure temperature and volume of water cleanly.",
      },
    ],
    new Map([[2, layoutItems]])
  );
  assert.ok(directGrounded[0].box);
  assert.equal(directGrounded[0].boxSource, "pdf_text");
});

test("whole_page granularity emits 1 segment per content page, allows full-page boxes, and caps 1 CG per page", () => {
  const markdown = `## Page 1
Copyright 2025 Publisher Press
## Page 2
Introduction to Water Measurement
Activity 1: Measure temperature and volume of water cleanly.
Activity 2: Record your thermometer readings carefully in a notebook.`;

  const { segments, skippedNoiseCount } = segmentStudentActivitiesWithStats(markdown, {
    granularity: "whole_page",
  });
  assert.equal(skippedNoiseCount, 2);
  assert.equal(segments.length, 1);
  assert.equal(segments[0].id, "p2-page");
  assert.equal(segments[0].activityFormat, "Whole Page");
  assert.equal(segments[0].positionAnchor, "full_sheet");

  const prepared = prepareActivities(markdown, "Middle", "Science", {
    granularity: "whole_page",
  });
  const validated = validateAuditActivities(
    [
      {
        segmentId: "p2-page",
        pageNumber: 2,
        box_2d: [45, 45, 955, 955],
        activityName: "Whole Page Water Activity",
        competencyCode: "C-1.3",
        sourceExcerpt: "Measure temperature and volume of water cleanly",
        confidence: 0.92,
        skillName: "Critical Thinking and Problem Solving",
      },
      {
        segmentId: "p2-v2",
        pageNumber: 2,
        box_2d: [500, 60, 880, 940],
        activityName: "Second Activity On Same Page",
        competencyCode: "C-1.1",
        sourceExcerpt: "Record your thermometer readings carefully",
        confidence: 0.81,
        skillName: "Critical Thinking and Problem Solving",
      },
    ],
    prepared,
    "Middle",
    "Science",
    { allowVisualActivities: true, allowedPages: [2], granularity: "whole_page" }
  );

  assert.equal(validated.length, 1);
  assert.equal(validated[0].id, "p2-page");
  assert.deepEqual(validated[0].box, { ymin: 45, xmin: 45, ymax: 955, xmax: 955 });

  const prepWhole = prepareProofreaderPageTagging({
    book: {
      classLevel: "Class 6",
      subject: "Science",
      taggingConfig: { enabled: true, granularity: "whole_page" },
    },
    pageNumber: 2,
    text: "Activity 1: Measure temperature and volume of water.",
  });
  assert.equal(prepWhole.granularity, "whole_page");
  assert.ok(prepWhole.taggingContext.includes("WHOLE-PAGE MODE ACTIVE"));
});
