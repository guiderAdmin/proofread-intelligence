/**
 * Specialized Editorial & Typography Rules for Hinglish (Romanized Hindi + English).
 */
export const hinglishRules = {
  languageName: "Hinglish",
  script: "Latin / Mixed",
  promptDirectives: `
================================================================================
🌐 HINGLISH (ROMANIZED HINDI & ENGLISH) RULES 🌐
================================================================================
The page contains a mixture of English and Romanized Hindi (Hinglish / Code-Switching). Apply these guidelines:

1. CODE-SWITCHING & TRANSLITERATION CONSISTENCY:
   - Accept standard phonetic romanization of Hindi terms (e.g., "aapka", "karein", "shukriya", "dhyan").
   - Check for internal consistency on the same page (e.g. do not alternate between "namaskar" and "numuskhar" arbitrarily).
   - Do NOT flag standard colloquial Hindi expressions written in English letters as "spelling errors" or "gibberish".

2. ENGLISH SECTIONS:
   - Standard English grammar, capitalization, and punctuation rules apply to all purely English sentences and headers.

3. PUNCTUATION & FORMATTING:
   - Use standard Latin punctuation (. , ? ! : ; " ") throughout.
================================================================================
`,
};
