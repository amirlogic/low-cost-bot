
const readline = require("readline");
const { createBotEngine } = require("./bot/engine");

const botEngine = createBotEngine({ baseDir: __dirname });

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: "You > "
});

console.log("LiteBot CLI started. Type 'exit' to quit.");
rl.prompt();

rl.on("line", async (line) => {
  const trimmed = line.trim();

  if (!trimmed) {
    rl.prompt();
    return;
  }

  if (trimmed.toLowerCase() === "exit") {
    console.log("Bot > Goodbye!");
    rl.close();
    return;
  }

  try {
    const response = await botEngine.processInput(trimmed);
    console.log(`Bot > ${response}`);
  } catch (err) {
    console.error("Bot > Error:", err.message || err);
  }

  rl.prompt();
});

rl.on("close", () => {
  console.log("\nBot > Session ended.");
  process.exit(0);
});
