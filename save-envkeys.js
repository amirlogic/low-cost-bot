const fs = require("fs");
const path = require("path");
const { Redis } = require("@upstash/redis");

function normalizeEnvValue(rawValue) {
  const trimmed = rawValue.trim();
  const hasDoubleQuotes =
    trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"');
  const hasSingleQuotes =
    trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'");

  if (hasDoubleQuotes || hasSingleQuotes) {
    return trimmed.slice(1, -1);
  }

  return trimmed;
}

function parseEnvFile(content) {
  const result = {};
  const lines = content.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1);

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }

    result[key] = normalizeEnvValue(value);
  }

  return result;
}

async function main() {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) {
    throw new Error(".env file not found in current directory.");
  }

  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  });

  const envContent = fs.readFileSync(envPath, "utf8");
  const envKeys = parseEnvFile(envContent);

  if (Object.keys(envKeys).length === 0) {
    throw new Error("No valid keys found in .env.");
  }

  await redis.set("envkeys", envKeys);
  console.log(`Saved ${Object.keys(envKeys).length} keys to Redis key "envkeys".`);
}

main().catch((error) => {
  console.error("Failed to save env keys:", error.message);
  process.exit(1);
});
