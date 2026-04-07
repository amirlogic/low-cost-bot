
const process = require("node:process");

/**
 * Chat with an LLM using OpenRouter API.
 * @param {string} prompt - The user prompt.
 * @param {Array} history - Optional conversation history.
 * @param {string} preprompt - Optional system preprompt.
 * @returns {Promise<Object>} - The LLM response.
 */
module.exports = async (prompt, history = [], preprompt = "") => {
  if (!process.env?.OPENROUTER_KEY) {
    throw new Error("OPENROUTER_KEY not set in environment variables");
  }

  const messages = [];

  // Add preprompt as a system message if provided
  if (preprompt && preprompt.trim().length > 0) {
    messages.push({ role: "system", content: preprompt });
  }

  // Add existing history
  if (history && history.length > 0) {
    messages.push(...history);
  }
  
  // If history was provided but the last message isn't the current prompt, add it
  // If no history, add the prompt directly
  const lastMsg = messages[messages.length - 1];
  if (!lastMsg || (lastMsg.role !== "user" || lastMsg.content !== prompt)) {
    messages.push({ role: "user", content: prompt });
  }

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENROUTER_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        "model": "nvidia/nemotron-3-nano-30b-a3b:free",
        "messages": messages,
        "reasoning": { "enabled": true }
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`OpenRouter API error: ${response.status} - ${JSON.stringify(errorData)}`);
    }

    const result = await response.json();
    return result.choices[0].message;
  } catch (err) {
    console.error("LLM Error:", err);
    throw err;
  }
};
