# AGENTS.md

LiteBot is a chatbot. The user can interact using Telegram, web interface or command line.

The app is based on steplogic, which separates the logic and the action code.

The logic is located in the `/steplogic` directory

The available actions are in the `doSteps()` function

There is a state variable

Use pnpm as package manager


## Files

`http.js`   Web Server

`localbot.js`   Command line chatbot

`tgbot.js`  Telegram Bot

`apic.js`  API Calls

`scrapers.js`  Web Scrapers

`stasks.js`  Scheduled tasks, runs at regular interval

`preprompt.md`  Inserted in the LLM context before the prompt