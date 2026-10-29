/** Language corrections require measured printed text; visual/concept checks
 * may use an explicitly estimated image location instead. */
const languageTypes = new Set(["spelling", "grammar", "punctuation", "typography", "heading", "wording"]);
export function partitionGroundedFindings(issues) {
  const verified = [], pending = [];
  for (const issue of issues || []) {
    const measured = ["pdf_text", "ocr_text"].includes(issue.boxSource);
    const isFullPage = issue.box && (
      (issue.box.xmax - issue.box.xmin >= 750 && issue.box.ymax - issue.box.ymin >= 750) ||
      (issue.box.xmin === 0 && issue.box.ymin === 0 && issue.box.xmax >= 900 && issue.box.ymax >= 900)
    );
    if (isFullPage) {
      issue.box = undefined;
      issue.boxSource = "unverified";
    }
    const hasLocalizedAiBox = issue.boxSource === "ai" && issue.box &&
      (issue.box.xmax - issue.box.xmin < 750 || issue.box.ymax - issue.box.ymin < 750) &&
      (issue.box.xmax > issue.box.xmin && issue.box.ymax > issue.box.ymin);
    const requiresText = issue.source === "linter" || (languageTypes.has(issue.type) && !hasLocalizedAiBox);
    (requiresText && !measured ? pending : verified).push(issue);
  }
  return { verified, pending };
}
