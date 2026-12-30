import test from "node:test";
import assert from "node:assert/strict";
import { inferStageFromClassLevel, resolveNcfTarget } from "../../server/stageSubjectMapper.js";

test("maps Proofreader class levels to NCF 2023 stages accurately", () => {
  assert.equal(inferStageFromClassLevel("Nursery"), "Foundational");
  assert.equal(inferStageFromClassLevel("LKG"), "Foundational");
  assert.equal(inferStageFromClassLevel("Class 1"), "Foundational");
  assert.equal(inferStageFromClassLevel("Class 2"), "Foundational");

  assert.equal(inferStageFromClassLevel("Class 3"), "Preparatory");
  assert.equal(inferStageFromClassLevel("Class 4"), "Preparatory");
  assert.equal(inferStageFromClassLevel("Class 5"), "Preparatory");

  assert.equal(inferStageFromClassLevel("Class 6"), "Middle");
  assert.equal(inferStageFromClassLevel("Class 7"), "Middle");
  assert.equal(inferStageFromClassLevel("Class 8"), "Middle");

  assert.equal(inferStageFromClassLevel("Class 9"), null);
  assert.equal(inferStageFromClassLevel("Class 12"), null);
  assert.equal(inferStageFromClassLevel("General Proofread"), null);
});

test("fuzzy-normalizes free-text subjects into official NCF knowledge keys", () => {
  const maths = resolveNcfTarget({ classLevel: "Class 6", subject: "Maths" });
  assert.equal(maths.applicable, true);
  assert.equal(maths.stage, "Middle");
  assert.equal(maths.subject, "Mathematics");

  const evs = resolveNcfTarget({ classLevel: "Class 4", subject: "EVS Environmental" });
  assert.equal(evs.applicable, true);
  assert.equal(evs.stage, "Preparatory");
  assert.equal(evs.subject, "Environmental Studies (EVS)");

  const ai = resolveNcfTarget({ classLevel: "Class 7", subject: "Computer & Coding" });
  assert.equal(ai.applicable, true);
  assert.equal(ai.stage, "Middle");
  assert.equal(ai.subject, "CT and AI");

  const foundational = resolveNcfTarget({ classLevel: "Class 1", subject: "Hindi" });
  assert.equal(foundational.applicable, true);
  assert.equal(foundational.stage, "Foundational");
  assert.equal(foundational.subject, "All Subjects (Integrated)");

  const highSchool = resolveNcfTarget({ classLevel: "Class 10", subject: "Science" });
  assert.equal(highSchool.applicable, false);

  const overridden = resolveNcfTarget({
    classLevel: "Class 10",
    subject: "Science",
    explicitStage: "Middle",
    explicitSubject: "Science",
  });
  assert.equal(overridden.applicable, true);
  assert.equal(overridden.stage, "Middle");
});
