/**
 * Language Registry & Rule Dispatcher.
 * Easily extensible for any upcoming languages, libraries, and custom rule repositories.
 */
import { baseRules } from "./base.js";
import { hindiRules } from "./hindi.js";
import { sanskritRules } from "./sanskrit.js";
import { englishRules } from "./english.js";
import { hinglishRules } from "./hinglish.js";

const languageRegistry = {
  hindi: hindiRules,
  hi: hindiRules,
  devanagari: hindiRules,

  sanskrit: sanskritRules,
  sa: sanskritRules,
  samskritam: sanskritRules,

  english: englishRules,
  en: englishRules,

  hinglish: hinglishRules,
  mixed: hinglishRules,
};

/**
 * Returns the specialized rules, script hints, and prompt directives for the given language.
 * Easily extensible: to add a new language, drop a new file into this folder and register it above.
 */
export function getLanguageConfig(language = "english") {
  const normalized = String(language || "english").trim().toLowerCase();
  const matched = languageRegistry[normalized] || englishRules;

  return {
    language: matched.languageName,
    script: matched.script,
    directives: matched.promptDirectives,
    baseRules,
  };
}

export const supportedLanguages = [
  { code: "hindi", name: "Hindi (हिंदी)" },
  { code: "sanskrit", name: "Sanskrit (संस्कृतम्)" },
  { code: "english", name: "English" },
  { code: "hinglish", name: "Hinglish (Mixed)" },
];
