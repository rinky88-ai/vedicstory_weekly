const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config();

function loadCommentedSecret(key) {
  if (process.env[key]) {
    return process.env[key];
  }

  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) {
    return undefined;
  }

  const envFile = fs.readFileSync(envPath, "utf8");
  const match = envFile.match(new RegExp(`^#${key}="?(.*?)"?$`, "m"));
  return match ? match[1] : undefined;
}

function getEnv(key, fallback) {
  return process.env[key] || fallback;
}

function getRequiredEnv(key, fallback) {
  const value = getEnv(key, fallback);
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

module.exports = {
  DATABASE_URL: getRequiredEnv("DATABASE_URL"),
  OPENAI_API_KEY: loadCommentedSecret("OPENAI_API_KEY"),
  OPENAI_MODEL: getEnv("OPENAI_MODEL", "gpt-5.2"),
  OPENAI_IMAGE_MODEL: getEnv("OPENAI_IMAGE_MODEL", "gpt-image-1-mini"),
};
