import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { lintPrintedTags } from "../../server/printedTagLinter.js";

test("flags invalid CG, C, SDG codes and CG-to-Competency mismatches with concrete replacement suggestions", () => {
  const pageText = [
    "Activity 1: Valid tag CG-1 | C-1.3 (SDG 4).",
    "Activity 2: Mismatched pair CG-2 | C-1.3 here.",
    "Activity 3: Measure the temperature and volume of water. Tag: C-42.9 and CG-88.",
    "Activity 4: Bad SDG 25 printed.",
  ].join("\n");

  const issues = lintPrintedTags({
    text: pageText,
    stage: "Middle",
    subject: "Science",
    pageNumber: 3,
  });

  // Should NOT flag CG-1 | C-1.3 | SDG 4 in Activity 1
  assert.ok(!issues.some((i) => i.quote === "CG-1 | C-1.3"));

  // Should flag mismatched CG-2 | C-1.3 as critical with concrete fix
  const mismatch = issues.find((i) => i.quote.includes("CG-2") && i.quote.includes("C-1.3"));
  assert.ok(mismatch, "Mismatch CG-2 | C-1.3 should be flagged");
  assert.equal(mismatch.severity, "critical");
  assert.equal(mismatch.type, "ncf_tagging");
  assert.equal(mismatch.suggestion, "CG-1 | C-1.3");
  assert.equal(pageText.slice(mismatch.textStart, mismatch.textEnd), mismatch.quote);

  // Should flag invalid C-42.9 and CG-88 AND recommend best-fit C-1.3 from local snippet
  const badComp = issues.find((i) => i.quote === "C-42.9");
  assert.ok(badComp);
  assert.match(badComp.suggestion, /^CG-1 \| C-1\.3$/);
  assert.equal(pageText.slice(badComp.textStart, badComp.textEnd), "C-42.9");

  const badCg = issues.find((i) => i.quote === "CG-88");
  assert.ok(badCg);
  assert.match(badCg.suggestion, /^CG-1 \| C-1\.3$/);
  assert.equal(pageText.slice(badCg.textStart, badCg.textEnd), "CG-88");

  // Should flag SDG 25 with valid SDG suggestion
  const badSdg = issues.find((i) => i.quote === "SDG 25");
  assert.ok(badSdg);
  assert.equal(badSdg.suggestion, "SDG 4");
  assert.equal(pageText.slice(badSdg.textStart, badSdg.textEnd), "SDG 25");
});

test("tagging sessions route files export expected HTTP methods", () => {
  const collectionRoute = fs.readFileSync(
    new URL("../../../../app/api/tagging/sessions/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(collectionRoute, /export\s+async\s+function\s+GET\s*\(/);
  assert.match(collectionRoute, /export\s+async\s+function\s+POST\s*\(/);

  const itemRoute = fs.readFileSync(
    new URL("../../../../app/api/tagging/sessions/[id]/route.ts", import.meta.url),
    "utf8"
  );
  assert.match(itemRoute, /export\s+async\s+function\s+GET\s*\(/);
  assert.match(itemRoute, /export\s+async\s+function\s+PUT\s*\(/);
  assert.match(itemRoute, /export\s+async\s+function\s+DELETE\s*\(/);
});
