export interface LanguageOption {
  code: string;
  name: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "hindi", name: "Hindi (हिंदी)" },
  { code: "sanskrit", name: "Sanskrit (संस्कृतम्)" },
  { code: "english", name: "English" },
  { code: "hinglish", name: "Hinglish (Mixed)" },
];
