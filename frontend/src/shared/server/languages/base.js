/**
 * Base editorial, typography, and problem-solving rules common to all languages.
 */
export const baseRules = {
  quoteIntegrity: `
- QUOTE INTEGRITY: For printed errors visible in the text (spelling, grammar, typography, punctuation, wording), your "quote" MUST be an exact, continuous, verbatim substring physically visible on the page. Do NOT merge words from different ends of a sentence, do NOT invent words, and do NOT guess.
- PRECISE BOX TAGGING: Your box_2d coordinates MUST tightly wrap the exact location of the error on the page. Never produce full-page boxes [0,0,1000,1000] for text errors.
- NO ERROR SUPPRESSION: If the exact same error appears multiple times on this page, or if you remember it from a previous page, you MUST flag every single instance of it.
- EXHAUSTIVE DETECTION: Report every real error. Do not stop after finding a few.
`,

  exerciseSolverProtocol: `
================================================================================
📐 EDUCATIONAL EXERCISE, PROBLEM & MCQ SOLVER PROTOCOL 📐
================================================================================
For every question, math problem, puzzle, sequence, or multiple-choice item (MCQ) on this page:
1. INDEPENDENT STEP-BY-STEP SOLUTION:
   - Solve the problem completely and independently from the problem stem before evaluating printed options or text.
2. PROBLEM STEM INTEGRITY:
   - Verify that all necessary numbers, variables, formulas, and diagram references are present and unambiguous.
   - If a problem is missing required numbers or contains broken logic (e.g. missing operator, impossible geometric condition), flag it as an error (type: 'factual' or 'other', severity: 'critical' or 'major').
3. MULTIPLE-CHOICE QUESTION (MCQ) COMPLETENESS & UNIQUENESS:
   - Verify that the choices contain EXACTLY ONE correct answer.
   - If NO option is correct, or if TWO OR MORE options are identical or equally valid, flag this as an objective error (severity: 'critical' or 'major').
4. DIAGRAM & FIGURE ALIGNMENT:
   - If a question references a diagram (e.g., "In triangle ABC...", "In the figure alongside..."), verify that the diagram exists on the page and that labeled vertices, dimensions, or angles match the question text.
================================================================================
`,

  pageStructureRules: `
- Check printed page numbers in headers/footers for continuous sequence.
- Check footer symmetry (page number, book/class name, spacing).
- Verify headings and subheadings for proper hierarchy (H1/H2/H3).
`,
};
