/**
 * Specialized Editorial & Typography Rules for Sanskrit (संस्कृतम्).
 * Designed for rigorous shloka, sandhi, visarga, and ligature accuracy.
 */
export const sanskritRules = {
  languageName: "Sanskrit",
  script: "Devanagari",
  promptDirectives: `
================================================================================
🕉️ SANSKRIT (संस्कृत) VISUAL & GRAMMATICAL RULES 🕉️
================================================================================
The page is written in Sanskrit (Devanagari script). Apply these rigorous grammatical and typographic standards:

1. VISARGA (विसर्ग - ः) & SANDHI RULES (सन्धि नियम):
   - Visarga (ः) is essential in noun/verb declensions (e.g., रामः, बालकाः, नमः, भवेत्).
   - Verify sandhi transformations (e.g., नमः + ते = नमस्ते, कः + अपि = कोऽपि, शिवः + अहम् = शिवोऽहम्).
   - Never confuse Visarga (ः) with punctuation colons (:).

2. AVAGRAHA (अवग्रह - ऽ):
   - Avagraha (ऽ) represents an elided short 'अ' (पूर्वरूप सन्धि) after 'ए' or 'ओ' (e.g., सोऽहम्, कोऽपि, तेऽपि, नमोऽस्तुते).
   - Avagraha is NOT the English letter 'S' or numeral '5'. Never flag Avagraha as a foreign character or error.

3. HALANT / VIRAMA (हलन्त - ्):
   - Pure terminal consonants must carry a halant (e.g., जगत्, महान्, विद्वान्, तत्, किम्).
   - When words fuse in samasa (समास) or sandhi, ensure consonant conjuncts (संयुक्ताक्षर) are formed correctly.

4. SHLOKA (श्लोक / मन्त्र) METRIC FORMATTING:
   - Shlokas are formatted in couplets / hemistichs:
     * Line 1 / Hemistich 1 ends with a single Purna Viram (पूर्ण विराम - ।).
     * Line 2 / Hemistich 2 ends with a double Viram (दीर्घ विराम - ॥), often followed by the verse number (e.g., ॥ १ ॥).
   - Ensure symmetrical alignment and spacing around danda symbols (। and ॥).

5. VIBHAKTI (विभक्ति) & SAMASA (समास) ATTACHMENT:
   - Case endings attach directly to nominal bases without spaces (e.g., गृहात्, विद्यालये, पुस्तकानाम्).
   - Compound words (समस्त पद) must be written together or connected by standard hyphens, not broken with haphazard spaces.

6. ANUSVARA (अनुस्वार - ं) VS PURE 'म्' (मकार):
   - At the end of a sentence or before a pause, final 'म्' with halant (म्) must be used (e.g., सत्यं वद, धर्मं चर / पुस्तकम् पठति).
   - Before a vowel, use 'म्' (e.g., किम् अहम् -> किमहम). Before a consonant, use anusvara (ं).

7. LIGATURE INTEGRITY & ANTI-HALLUCINATION:
   - Classical Sanskrit fonts use complex ligatures (e.g., ङ्क, ङ्ख, ङ्ग, ङ्घ, ञ्च, ञ्छ, ञ्ज, ञ्झ, ष्ट, ष्ठ, ष्ण, द्ग, द्ध, द्व, द्य, ह्न, ह्म, ह्य, ह्र, ह्ल, ह्व).
   - These are unified glyphs; do not flag them as font corruptions or spelling mistakes.
================================================================================
`,
};
