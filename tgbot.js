
const { Bot } = require("grammy");
const fs = require("fs");
const path = require("path");

const { createBotEngine } = require("./bot/engine");

if (!process.env?.BOT_TOKEN) {
  throw new Error("BOT_TOKEN is required to start the Telegram bot.");
}

const bot = new Bot(process.env.BOT_TOKEN);
const botEngine = createBotEngine({ baseDir: __dirname });

bot.on("message:text", async (ctx) => {
  const startTime = process.hrtime();
  const incoming = ctx.message.text;

  console.log("\nReceived:", incoming, "\n");

  try {
    const response = await botEngine.processInput(incoming);

    if (response && response.trim().length > 0) {
      await ctx.reply(response);
      console.log(response);
    } else {
      console.error("Nothing to reply");
    }
  } catch (error) {
    console.error("Error handling text message:", error);
    await ctx.reply("Sorry, an error occurred while processing your request.");
  }

  const endTime = process.hrtime(startTime);
  console.log("End Time:", endTime);
});

bot.on("message:voice", async (ctx) => {
  console.log("Voice message...");

  const voice = ctx.msg.voice;
  const duration = voice.duration;
  await ctx.reply(`Your voice message is ${duration} seconds long.`);

  const fileId = voice.file_id;
  await ctx.reply("The file identifier of your voice message is: " + fileId);

  const file = await ctx.getFile();
  console.log("File path:", file.file_path);

  try {
    const fileUrl = `https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${file.file_path}`;
    console.log("Downloading from:", fileUrl);

    const downloadsDir = path.join(process.cwd(), "downloads");
    if (!fs.existsSync(downloadsDir)) {
      fs.mkdirSync(downloadsDir, { recursive: true });
    }

    const savePath = path.join(downloadsDir, `${voice.file_unique_id}.oga`);
    const response = await fetch(fileUrl);

    if (!response.ok) {
      throw new Error(`Failed to download: ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(savePath, buffer);

    console.log("✅ File saved to:", savePath);
    await ctx.reply("✅ Voice message saved!");
  } catch (error) {
    console.error("❌ Error:", error);
    await ctx.reply(`❌ Error: ${error.message}`);
  }
});

bot.on("message:video", async () => {
  console.log("Video Received");
});

bot.command("start", async (ctx) => {
  await ctx.reply("Bot is running\n");
});

bot.command("help", async (ctx) => {
  await ctx.reply("This bot can perform the same actions as the shared LiteBot engine.\n");
});

bot.catch((err) => {
  console.error(err);
});

bot.start().then(() => {
  console.log("Tg Bot started");
});