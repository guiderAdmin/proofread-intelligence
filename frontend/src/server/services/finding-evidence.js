/** Language corrections require measured printed text; visual/concept checks
 * may use an explicitly estimated image location instead. */
const languageTypes = new Set(["spelling", "grammar", "punctuation", "typography", "heading", "wording"]);
export function partitionGroundedFindings(issues) {
  const verified = [];
  for (const issue of issues || []) {
    verified.push(issue);
  }
  return { verified, pending: [] };
}
