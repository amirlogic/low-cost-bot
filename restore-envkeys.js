const fs = require("fs");
const path = require("path");
const { Redis } = require("@upstash/redis");

function needsQuoting(value) {
  if (value.length === 0) {
    return true;
  }

  if (value !== value.trim()) {
    return true;
  }

  return /[\s#="'\\]/.test(value);
}

function toEnvValue(value) {
  const asString = String(value);

  if (!needsQuoting(asString)) {
    return asString;
  }

  const escaped = asString
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r");

  return `"${escaped}"`;
}

function serializeEnv(entries) {
  return Object.entries(entries)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${toEnvValue(value)}`)
    .join("\n")
    .concat("\n");
}

async function main() {
  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  });

  const envKeys = await redis.get("envkeys");

  if (!envKeys || typeof envKeys !== "object" || Array.isArray(envKeys)) {
    throw new Error('Redis key "envkeys" is missing or not a JSON object.');
  }

  const envPath = path.join(process.cwd(), ".env");
  const envContent = serializeEnv(envKeys);
  fs.writeFileSync(envPath, envContent, "utf8");

  console.log(`Restored ${Object.keys(envKeys).length} keys into .env.`);
}

main().catch((error) => {
  console.error("Failed to restore env keys:", error.message);
  process.exit(1);
});
