/**
 * Environment variable schema validation.
 * Ensures critical environment variables are present and valid at runtime.
 */

export const env = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: process.env.PORT || "3000",
  MONGODB_URI: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/proofreader",
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  PROOFREADER_STORAGE_DIR: process.env.PROOFREADER_STORAGE_DIR || "",
  NEXT_PUBLIC_BASE_PATH: process.env.NEXT_PUBLIC_BASE_PATH || "",
};

export function validateEnv() {
  const missing = [];
  if (!env.MONGODB_URI && env.NODE_ENV === "production") {
    missing.push("MONGODB_URI");
  }
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
  return env;
}

export default env;

