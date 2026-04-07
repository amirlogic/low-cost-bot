const db = require('better-sqlite3')('main.db');
const { Bot } = require("grammy");

const { Redis } = require('@upstash/redis')

const bot = new Bot(process.env.BOT_TOKEN);
const chatId = process.env.TG_CHATIDS;

// Ensure table exists
db.prepare(`
  CREATE TABLE IF NOT EXISTS calendar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT,
    message TEXT,
    sent INTEGER DEFAULT 0
  )
`).run();

async function processReminders() {
  const now = new Date().toISOString();

  const reminders = db.prepare(`
    SELECT id, message
    FROM calendar
    WHERE sent = 0 AND date <= ?
  `).all(now);

  if (reminders.length === 0) {
    console.log("No reminders");
    return;
  }

  for (const r of reminders) {
    try {
      await bot.api.sendMessage(chatId, r.message);

      db.prepare(`
        UPDATE calendar SET sent = 1 WHERE id = ?
      `).run(r.id);

      console.log(`Sent reminder ${r.id}`);
    } catch (err) {
      console.error(`Failed reminder ${r.id}`, err);
    }
  }
}

async function upstashRefresh() {

  const redis = new Redis({
    url: process.env?.UPSTASH_REDIS_REST_URL,
    token: process.env?.UPSTASH_REDIS_REST_TOKEN,
  })

  return await redis.set('carousel', Math.random().toString());

}

// Run once and exit
processReminders()
  .then(async() =>{
    
    const res = await upstashRefresh()
    console.log('Upstash refreshed', res) 
    process.exit(0)
  
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });