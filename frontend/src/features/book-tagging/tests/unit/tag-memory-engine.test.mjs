import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  buildMemoryRulePayload,
  buildSupervisedMemoryPromptContext,
  extractTriggerKeywords,
  matchSegmentsWithTagMemory,
  shouldAutoDisableRule,
} from "../../server/tagMemoryEngine.js";
import { segmentStudentActivitiesWithStats } from "../../server/hybridAuditEngine.js";

test("extractTriggerKeywords captures salient English and Devanagari cues without stopwords", () => {
  const kws = extractTriggerKeywords(
    "My name is ___. I live with my family in ___. Share favourite helper.",
    "Let Me Introduce Myself"
  );
  assert.ok(kws.includes("introduce"));
  assert.ok(kws.includes("family"));
  assert.ok(!kws.includes("the"));

  const hiKws = extractTriggerKeywords("गतिविधि: अपने आसपास के पौधों का अवलोकन कीजिए।");
  assert.ok(hiKws.some((k) => k.includes("पौधों") || k.includes("अवलोकन")));
});

test("buildMemoryRulePayload validates official codes/skills and rejects hallucinations", () => {
  const validRule = buildMemoryRulePayload({
    stage: "Middle",
    subject: "Science",
    activity: {
      activityName: "Measure Water Volume",
      competencyCode: "C-1.3",
      skillName: "Critical Thinking and Problem Solving",
      sdgGoals: ["SDG 4", "SDG 99"],
      sourceExcerpt: "Measure temperature and volume of water using beaker and thermometer.",
      whyCompetencyFits: "Students take accurate scientific measurements.",
    },
    source: "approved",
  });

  assert.ok(validRule);
  assert.equal(validRule.curricularGoalCode, "CG-1");
  assert.equal(validRule.competencyCode, "C-1.3");
  assert.deepEqual(validRule.sdgGoals, ["SDG 4"]);

  const rejectedBadCode = buildMemoryRulePayload({
    stage: "Middle",
    subject: "Science",
    activity: {
      activityName: "Invalid",
      competencyCode: "C-88.9",
      skillName: "Critical Thinking and Problem Solving",
      sourceExcerpt: "Some sample activity",
    },
  });
  assert.equal(rejectedBadCode, null);

  const rejectedBadSkill = buildMemoryRulePayload({
    stage: "Middle",
    subject: "Science",
    activity: {
      activityName: "Invalid skill",
      competencyCode: "C-1.3",
      skillName: "Imaginary Nonexistent Skill",
      sourceExcerpt: "Measure temperature of water",
    },
  });
  assert.equal(rejectedBadSkill, null);
});

test("matchSegmentsWithTagMemory auto-applies learned rules, respects autoApply, and detects position anchors", () => {
  const markdown = `## Page 3
Learning Outcomes: Understand basic water measurement.
Overview paragraph explaining states of matter carefully.
Activity: Measure temperature and volume of water in a graduated beaker.
Record your thermometer readings in a notebook.

Activity: Paste photos of three traffic lights and act out Stop, Wait, Go.`;

  const { segments, skippedNoiseCount } = segmentStudentActivitiesWithStats(markdown);
  assert.equal(skippedNoiseCount, 1);
  assert.equal(segments.length, 2);
  assert.ok(["middle", "end", "top"].includes(segments[0].positionAnchor));
  assert.ok(segments[0].lineStart >= 1 && segments[0].lineEnd >= segments[0].lineStart);

  const learnedRule = {
    _id: "rule-water-1",
    title: "Water Temperature & Volume Measurement",
    stage: "Middle",
    subject: "Science",
    activityFormat: "Hands-on Activity",
    triggerKeywords: ["measure", "temperature", "volume", "water", "beaker", "thermometer"],
    sampleExcerpts: ["Measure temperature and volume of water"],
    curricularGoalCode: "CG-1",
    competencyCode: "C-1.3",
    competencyText: "Explains and measures physical properties using instruments",
    skillName: "Critical Thinking and Problem Solving",
    sdgGoals: ["SDG 6"],
    autoApply: true,
    approvalCount: 3,
    dismissCount: 0,
  };

  const disabledRule = {
    ...learnedRule,
    _id: "rule-traffic-off",
    title: "Traffic Signal Roleplay",
    triggerKeywords: ["traffic", "lights", "stop", "wait"],
    sampleExcerpts: [],
    autoApply: false,
  };

  const matched = matchSegmentsWithTagMemory(
    segments,
    [learnedRule, disabledRule],
    "Middle",
    "Science"
  );

  assert.equal(matched.stats.memoryMatchedCount, 1);
  assert.equal(matched.stats.pendingAiCount, 1);
  assert.equal(matched.preTaggedActivities.length, 1);
  assert.equal(matched.preTaggedActivities[0].tagSource, "memory");
  assert.equal(matched.preTaggedActivities[0].competencyCode, "C-1.3");
  assert.equal(matched.preTaggedActivities[0].memoryRuleId, "rule-water-1");
  assert.equal(matched.extractedQueue[1].memoryMatch, null);
});

test("shouldAutoDisableRule self-heals when dismissals exceed 40% threshold", () => {
  assert.equal(shouldAutoDisableRule(5, 1), false);
  assert.equal(shouldAutoDisableRule(4, 2), false); // 2/6 = 33.3%
  assert.equal(shouldAutoDisableRule(3, 2), true);  // 2/5 = 40.0%
  assert.equal(shouldAutoDisableRule(1, 3), true);
});

test("buildSupervisedMemoryPromptContext highlights author corrections and approved patterns", () => {
  const promptText = buildSupervisedMemoryPromptContext(
    [
      {
        title: "Self-Introduction Fill-in-blanks",
        stage: "Middle",
        subject: "Science",
        activityFormat: "Fill-in-blanks",
        triggerKeywords: ["temperature", "thermometer", "water"],
        curricularGoalCode: "CG-1",
        competencyCode: "C-1.3",
        skillName: "Critical Thinking and Problem Solving",
        sdgGoals: ["SDG 4"],
        autoApply: true,
        source: "corrected",
        correctedFromCode: "C-1.1",
        approvalCount: 2,
      },
    ],
    "Middle",
    "Science",
    "Measure temperature of water with thermometer."
  );

  assert.ok(promptText.includes("AUTHOR-SUPERVISED TAG MEMORY"));
  assert.ok(promptText.includes("CG-1 | C-1.3"));
  assert.ok(promptText.includes("prefer C-1.3 over C-1.1"));
});

test("tagging memory route files export expected HTTP methods", () => {
  const collectionRoute = fs.readFileSync(
    new URL("../../../../app/api/tagging/memory/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(collectionRoute, /export\s+async\s+function\s+GET\s*\(/);
  assert.match(collectionRoute, /export\s+async\s+function\s+POST\s*\(/);

  const itemRoute = fs.readFileSync(
    new URL("../../../../app/api/tagging/memory/[id]/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(itemRoute, /export\s+async\s+function\s+PATCH\s*\(/);
  assert.match(itemRoute, /export\s+async\s+function\s+DELETE\s*\(/);
});
