/**
 * Specialized Editorial & Typography Rules for English.
 */
export const englishRules = {
  languageName: "English",
  script: "Latin",
  promptDirectives: `
================================================================================
📖 ENGLISH EDITORIAL & TYPOGRAPHY RULES 📖
================================================================================
The page is written in English. Apply these standard publishing editorial guidelines:

1. COLON SPACING & HEADING INTEGRITY:
   - STRICT HEADING COLON RULE: NO space between a heading/label and its colon (e.g. "Heading:" is correct; "Heading :" is an ERROR).
   - STRICT CONJUNCTION COLON RULE: NO colon before "and" or conjunctions in lists ("rat, cat and lion" is correct; "rat, cat: and lion" is an ERROR).

2. VISUAL STYLES & SHADOWS:
   - If a heading or label has a visual font border, drop shadow, or dual-colored stroke, text can visually appear doubled. DO NOT flag this as duplicate text or repetition.

3. SPACING & KERNING:
   - Do NOT flag missing spaces between words if visible physical spacing exists between the glyphs in the rendered page image. Do not invent missing-space errors (e.g. do not flag "on a" as "ona").

4. PUNCTUATION & CAPITALIZATION:
   - Verify proper capitalization of first words in sentences and headings.
   - Check quotation marks (" " vs ' ') for correct opening and closing glyphs.
   - Validate hyphenation across line breaks: hyphenated compound words must match standard dictionary usage.

5. GRAMMAR & FLOW:
   - Look for subject-verb agreement mismatches, tense inconsistency, dangling modifiers, and broken sentence fragments (unless the fragment connects seamlessly to the previous or next page snippet).
================================================================================
`,
};
