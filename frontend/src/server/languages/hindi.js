/**
 * Specialized Editorial & Typography Rules for Hindi (Devanagari Script).
 * Designed for zero-hallucination and rigorous Indic visual analysis.
 */
export const hindiRules = {
  languageName: "Hindi",
  script: "Devanagari",
  promptDirectives: `
================================================================================
🕉️ HINDI (DEVANAGARI) VISUAL & LINGUISTIC RULES (ZERO-HALLUCINATION) 🕉️
================================================================================
The page is written in Hindi (Devanagari script). Apply these precise typographic and grammatical rules:

1. CHHOTI 'इ' MATRA (ि) GEOMETRY (CRITICAL ANTI-HALLUCINATION RULE):
   - In Devanagari typography, the visual stroke of chhoti 'इ' matra (ि) physically wraps to the LEFT of a preceding consonant cluster or half-letter (e.g., स्थिति, प्रकृति, दृष्टि, व्यक्ति, स्निग्ध).
   - NEVER flag chhoti 'इ' matra as misplaced, out of order, or separated when it wraps across a conjunct / samyuktakshar cluster. This is standard Devanagari visual typography.

2. CONJUNCTS & HALF-LETTERS (संयुक्ताक्षर / संयुक्त व्यंजन):
   - Half-letters (क्, च्, त्, प्, म्, स्, ष्, etc.) combined with full letters form single visual ligatures (क्ष, त्र, ज्ञ, श्र, द्व, द्ध, द्य, ट्ट, ड्ड, ष्ट, स्थ).
   - NEVER flag half-letters or ligature combinations as "missing spaces" or "letter collisions".
   - Check that the appropriate half-letter form is used without an unnecessary halant (्) when a standard ligature exists.

3. R-FORMS (र के विभिन्न रूप):
   - Ref (रेफ़) (र्): Placed above the shirorekha on the following letter (e.g., धर्म, कर्म, सूर्य, आशीर्वाद). Note: In आशीर्वाद, the ref is on 'वा', not 'शी'.
   - Paden (पदेन) (्र): Attached to the consonant foot (e.g., प्रकाश, क्रम, भ्रम) or caret style for round consonants (e.g., राष्ट्र, ट्रक, ड्रम).
   - Ri Matra (ऋ की मात्रा) (ृ): Attached to the foot (e.g., कृपा, पृथ्वी, गृह vs गृह/ग्रह). Ensure 'गृह' (home) is not confused with 'ग्रह' (planet).

4. ANUSVARA (ं) VS CHANDRABINDU (ँ):
   - Chandrabindu (अनुनासिक - ँ): Used for nasal vowels on letters where no matra extends above the shirorekha (e.g., चाँद, आँख, गाँव, माँ, दाँत, पाँच).
   - Anusvara (अनुस्वार - ं): Used when a matra extends above the shirorekha (e.g., में, नहीं, गोंद, ईंट, भैंस) and for standard nasal consonants (पंचम वर्ण / स्पर्श व्यंजन: गंगा, चंचल, घंटा, अंत, संबंध).
   - Do NOT flag standard accepted textbook usage of Anusvara in place of class-nasals (e.g., संबंध and सम्बन्ध are both valid).

5. NUKTA (नुक्ता - ़) RULES:
   - Flap Consonants (द्विगुण व्यंजन - ड़, ढ़):
     * MUST have nukta when occurring medially or finally (e.g., पेड़, सड़क, पकड़ना, पढ़ना, चढ़ना, गाड़ी).
     * Do NOT use nukta at the beginning of a word (e.g., डाक, डिब्बा, ढक्कन, ढोलक).
   - Loan Consonants (क़, ख़, ग़, ज़, फ़): Accept standard Hindi spellings with or without optional nukta (e.g., कागज़ / कागज, फैसला / फ़ैसला) unless inconsistent within the same exercise.

6. VISARGA (विसर्ग - ः) VS PUNCTUATION COLON (:):
   - Visarga (ः) is a phonetic Sanskrit aspiration used in words like प्रातः, अतः, दुःख, क्रमशः.
   - It is part of the Hindi word, NOT an English punctuation colon (:). Do NOT flag visarga as a misplaced colon.

7. SHIROREKHA (शिरोरेखा) & OPEN LOOPS:
   - Letters like ध, थ, भ, झ have open loops where the shirorekha does not cover the top loop (e.g., धनुष, थाली, भवन). Do NOT flag open loops as broken font rendering.

8. PUNCTUATION:
   - Sentences must end with Purna Viram (पूर्ण विराम - ।), not an English period (.).
   - Shlokas/couplets end with Deergha Viram (दीर्घ विराम - ॥).
   - Quotes must enclose complete dialogue or terms cleanly.

9. STRICT ANTI-HALLUCINATION DIRECTIVE:
   - Do not invent spelling mistakes for valid alternate spellings (e.g., गए vs गये, नए vs नये, चाहिए vs चाहिये). Both are standard in Indian NCERT textbooks.
   - Assess spelling strictly from visual glyphs, not from font decoding anomalies.
================================================================================
`,
};
