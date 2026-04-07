const http = require("http");
const fs = require("fs");
const path = require("path");

const { createBotEngine } = require("./bot/engine");
const apic = require('./apic');
const scrape = require('./scrapers');
const llm = require('./llm');
const dbquery = require('./dbquery');

const SERVER_PORT = 9001;
const botEngine = createBotEngine({ baseDir: __dirname });

const getPreprompt = () => {
  const prepromptPath = path.join(__dirname, "preprompt.md");
  if (fs.existsSync(prepromptPath)) {
    return fs.readFileSync(prepromptPath, "utf8");
  }
  return "";
};

const getEnvData = () => {
  const envPath = path.join(__dirname, ".env");
  if (fs.existsSync(envPath)) {
    return fs.readFileSync(envPath, "utf8");
  }
  return "";
};

const updateEnvFile = (key, value) => {
  const envPath = path.join(__dirname, ".env");
  let content = "";
  if (fs.existsSync(envPath)) {
    content = fs.readFileSync(envPath, "utf8");
  }
  
  const lines = content.split(/\r?\n/);
  let found = false;
  const newLines = lines.map(line => {
    if (line.startsWith(`${key}=`)) {
      found = true;
      return `${key}=${value}`;
    }
    return line;
  });

  if (!found) {
    newLines.push(`${key}=${value}`);
  }

  fs.writeFileSync(envPath, newLines.join("\n"));
};

const writePage = (title = "", content = "", scripts = "") => {
  return `<!doctype html>
<html>
<head>
    <meta charset="utf-8">
    <title>${title}</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        .chat-container { max-height: 500px; overflow-y: auto; background: #f8f9fa; border-radius: 8px; }
        .message { margin-bottom: 12px; padding: 12px; border-radius: 8px; max-width: 80%; }
        .user-message { background-color: #0d6efd; color: white; margin-left: auto; }
        .bot-message { background-color: #e9ecef; color: #212529; }
        pre { white-space: pre-wrap; word-wrap: break-word; }
    </style>
</head>
<body>
    <nav class="navbar navbar-expand-lg navbar-dark bg-dark">
        <div class="container-fluid">
            <span class="navbar-brand h1 mb-0">LiteBot</span>
            <div class="navbar-nav">
                <a class="nav-link" href="/">Chat</a>
                <a class="nav-link" href="/apic">API-C</a>
                <a class="nav-link" href="/scrape">Scrapers</a>
                <a class="nav-link" href="/llm">LLM</a>
                <a class="nav-link" href="/sqlite">SQLite</a>
                <a class="nav-link" href="/env">Env</a>
            </div>
        </div>
    </nav>
    <div class="container mt-4">
        ${content}
    </div>
    ${scripts}
</body>
</html>`;
};

const server = http.createServer((req, res) => {
  const pgurl = new URL('http://localhost' + req.url);
  const reqUrl = pgurl.pathname;
  const params = pgurl.searchParams;

  if (req.method === "GET") {
    if (reqUrl === "/") {
      // ... (chat page remains the same)
      res.write(writePage("LiteBot", `
        <div class="row">
            <div class="col-md-8 offset-md-2">
                <div class="card shadow">
                    <div class="card-header bg-primary text-white">Chat with LiteBot</div>
                    <div class="card-body">
                        <div id="chat-box" class="chat-container border p-3 mb-3"></div>
                        <div class="input-group">
                            <input type="text" id="user-input" class="form-control" placeholder="Ask something...">
                            <button id="send-btn" class="btn btn-primary">Send</button>
                        </div>
                    </div>
                    <div class="card-footer text-muted">
                        <button id="reset-btn" class="btn btn-sm btn-outline-danger">Reset State</button>
                    </div>
                </div>
            </div>
        </div>
      `, `
        <script>
            const chatBox = document.getElementById('chat-box');
            const userInput = document.getElementById('user-input');
            const sendBtn = document.getElementById('send-btn');
            const resetBtn = document.getElementById('reset-btn');

            function addMessage(text, isUser) {
                const div = document.createElement('div');
                div.className = 'message ' + (isUser ? 'user-message' : 'bot-message');
                div.innerHTML = '<strong>' + (isUser ? 'You' : 'LiteBot') + ': </strong>' + text.replace(/\\n/g, '<br>');
                chatBox.appendChild(div);
                chatBox.scrollTop = chatBox.scrollHeight;
            }

            async function sendMessage(text) {
                if (text.toLowerCase() === 'reset') chatBox.innerHTML = '';
                addMessage(text, true);
                const response = await fetch('/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ message: text })
                });
                const data = await response.json();
                addMessage(data.response, false);
            }

            sendBtn.onclick = () => {
                const text = userInput.value.trim();
                if (text) {
                    sendMessage(text);
                    userInput.value = '';
                }
            };

            userInput.onkeypress = (e) => {
                if (e.key === 'Enter') sendBtn.click();
            };

            resetBtn.onclick = () => {
                sendMessage('reset');
            };
        </script>
      `));
      res.end();
    } else if (reqUrl === "/env") {
      const envData = getEnvData();
      res.write(writePage("Environment Variables", `
        <div class="row">
            <div class="col-md-8 offset-md-2">
                <div class="card shadow">
                    <div class="card-header bg-danger text-white">Manage .env File</div>
                    <div class="card-body">
                        <h5>Current Content:</h5>
                        <pre class="bg-light p-3 border rounded">${envData || "(Empty)"}</pre>
                        <hr>
                        <h5>Add/Update Key:</h5>
                        <div class="input-group mb-3">
                            <input type="text" id="env-key" class="form-control" placeholder="KEY">
                            <input type="text" id="env-value" class="form-control" placeholder="VALUE">
                            <button id="save-env-btn" class="btn btn-success">Save</button>
                        </div>
                        <div id="env-status" class="mt-2"></div>
                    </div>
                </div>
            </div>
        </div>
      `, `
        <script>
            const saveBtn = document.getElementById('save-env-btn');
            const keyInput = document.getElementById('env-key');
            const valInput = document.getElementById('env-value');
            const statusDiv = document.getElementById('env-status');

            saveBtn.onclick = async () => {
                const key = keyInput.value.trim();
                const value = valInput.value.trim();
                if (!key) return alert('Key is required');

                const response = await fetch('/env', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ key, value })
                });
                const data = await response.json();
                if (data.success) {
                    statusDiv.innerHTML = '<div class="alert alert-success">Saved! Reloading...</div>';
                    setTimeout(() => location.reload(), 1000);
                } else {
                    statusDiv.innerHTML = '<div class="alert alert-danger">Error saving</div>';
                }
            };
        </script>
      `));
      res.end();
    } else if (reqUrl === "/apic") {
      res.write(writePage("Test API-C", `
        <div class="row">
            <div class="col-md-8 offset-md-2">
                <div class="card shadow">
                    <div class="card-header bg-dark text-white">Test apic.js</div>
                    <div class="card-body">
                        <form action="/run-apic" method="get">
                            <div class="mb-3">
                                <label class="form-label">API Target</label>
                                <input type="text" name="target" class="form-control" placeholder="e.g. ipify, verifalia, wikipedia, opensky, sendmail">
                                    
                            </div>
                            <div class="mb-3">
                                <label class="form-label">Data (JSON format)</label>
                                <textarea name="dyd" class="form-control" rows="4">{"ip": "8.8.8.8", "flightCode": "AF1234", "sendto": "test@example.com", "subject": "Test", "content": "Hello world"}</textarea>
                            </div>
                            <button type="submit" class="btn btn-success w-100">Execute API Call</button>
                        </form>
                    </div>
                </div>
            </div>
            <div class="col-md-8 offset-md-2 mt-4">
              <div><strong>ipfy</strong>: <pre>{"ip":""}</pre></div>
              <div><strong>tavily</strong>: <pre>{"search":""}</pre></div>
            </div>
        </div>
      `));
      res.end();
    } else if (reqUrl === "/run-apic") {
        const target = params.get("target");
        let dyd = {};
        try { dyd = JSON.parse(params.get("dyd")); } catch(e) {}
        
        apic(target, dyd).then(result => {
            res.write(writePage("API-C Result", `
                <div class="col-md-8 offset-md-2">
                    <h3>Result for ${target}</h3>
                    <div class="alert alert-success">Call successful</div>
                    <pre class="bg-light p-4 border rounded shadow-sm">${JSON.stringify(result, null, 2)}</pre>
                    <a href="/apic" class="btn btn-primary mt-3">Back to Tester</a>
                </div>
            `));
            res.end();
        }).catch(err => {
            res.write(writePage("API-C Error", `
                <div class="col-md-8 offset-md-2">
                    <div class="alert alert-danger">
                        <h4>API Error</h4>
                        <p>${err}</p>
                    </div>
                    <a href="/apic" class="btn btn-secondary">Back</a>
                </div>
            `));
            res.end();
        });
    } else if (reqUrl === "/scrape") {
      res.write(writePage("Test Scrapers", `
        <div class="row">
            <div class="col-md-8 offset-md-2">
                <div class="card shadow">
                    <div class="card-header bg-dark text-white">Test scrapers.js</div>
                    <div class="card-body">
                        <form action="/run-scrape" method="get">
                            <div class="mb-3">
                                <label class="form-label">Scraper Target</label>
                                <input type="text" name="target" class="form-control" placeholder="e.g. wikipedia, textonly">
                                    
                            </div>
                            <div class="mb-3">
                                <label class="form-label">Article Search Term</label>
                                <textarea name="dyd" class="form-control" rows="2">{"article": "Node.js"}</textarea>
                            </div>
                            <button type="submit" class="btn btn-success w-100">Scrape</button>
                        </form>
                    </div>
                </div>
            </div>
            <div class="col-md-8 offset-md-2 mt-4">
              <div><strong>wikipedia</strong>: <pre>{"article":""}</pre></div>
              <div><strong>textonly</strong>: <pre>{"url":"https://"}</pre></div>
            </div>
        </div>
      `));
      res.end();
    } else if (reqUrl === "/run-scrape") {
        const target = params.get("target");
        const dyd = params.get("dyd") ? JSON.parse(params.get("dyd")) : {};
        
        scrape(target, dyd).then(result => {
            res.write(writePage("Scrape Result", `
                <div class="col-md-8 offset-md-2">
                    <h3>Scrape Result: ${target}</h3>
                    <div class="alert alert-success">Scraping successful</div>
                    <pre class="bg-light p-4 border rounded shadow-sm">${JSON.stringify(result, null, 2)}</pre>
                    <a href="/scrape" class="btn btn-primary mt-3">Back to Tester</a>
                </div>
            `));
            res.end();
        }).catch(err => {
            res.write(writePage("Scrape Error", `
                <div class="col-md-8 offset-md-2">
                    <div class="alert alert-danger">
                        <h4>Scraper Error</h4>
                        <p>${err}</p>
                    </div>
                    <a href="/scrape" class="btn btn-secondary">Back</a>
                </div>
            `));
            res.end();
        });

    } else if (reqUrl === "/llm") {
      res.write(writePage("Chat with LLM", `
        <div class="row">
            <div class="col-md-8 offset-md-2">
                <div class="card shadow">
                    <div class="card-header bg-dark text-white">Direct LLM Interface</div>
                    <div class="card-body">
                        <div id="llm-chat-box" class="chat-container border p-3 mb-3"></div>
                        <div class="input-group">
                            <input type="text" id="llm-input" class="form-control" placeholder="Ask LLM anything...">
                            <button id="llm-send-btn" class="btn btn-dark">Send to LLM</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
      `, `
        <script>
            const chatBox = document.getElementById('llm-chat-box');
            const userInput = document.getElementById('llm-input');
            const sendBtn = document.getElementById('llm-send-btn');

            function addMessage(text, isUser) {
                const div = document.createElement('div');
                div.className = 'message ' + (isUser ? 'user-message' : 'bot-message');
                div.innerHTML = '<strong>' + (isUser ? 'You' : 'LLM') + ': </strong>' + text.replace(/\\n/g, '<br>');
                chatBox.appendChild(div);
                chatBox.scrollTop = chatBox.scrollHeight;
            }

            async function sendMessage(text) {
                addMessage(text, true);
                const response = await fetch('/llm', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ message: text })
                });
                const data = await response.json();
                addMessage(data.response, false);
            }

            sendBtn.onclick = () => {
                const text = userInput.value.trim();
                if (text) {
                    sendMessage(text);
                    userInput.value = '';
                }
            };

            userInput.onkeypress = (e) => {
                if (e.key === 'Enter') sendBtn.click();
            };
        </script>
      `));
      res.end();

    } else if (reqUrl === "/sqlite") {
      res.write(writePage("SQLite / dbquery Tester", `
        <div class="row">
            <div class="col-md-8 offset-md-2">
                <div class="card shadow">
                    <div class="card-header bg-dark text-white">Test dbquery.js</div>
                    <div class="card-body">
                        <form action="/run-sqlite" method="get">
                            <div class="mb-3">
                                <label class="form-label">Target (Function Name)</label>
                                <input type="text" name="target" class="form-control" placeholder="e.g. execute-query, set-reminder, list-reminders" value="execute-query">
                            </div>
                            <div class="mb-3">
                                <label class="form-label">Data (JSON format)</label>
                                <textarea name="dyd" class="form-control" rows="4" placeholder='{"query": "SELECT * FROM calendar"}'>{"query": "SELECT * FROM calendar"}</textarea>
                            </div>
                            <button type="submit" class="btn btn-success w-100">Execute dbquery Call</button>
                        </form>
                    </div>
                </div>
            </div>
            <div class="col-md-8 offset-md-2 mt-4">
              <h5>Examples:</h5>
              <div class="mb-2">
                <strong>Raw SQL (execute-query):</strong>
                <pre class="bg-light p-2 border">Target: execute-query\nData: {"query": "SELECT * FROM calendar"}</pre>
              </div>
              <div class="mb-2">
                <strong>Set Reminder:</strong>
                <pre class="bg-light p-2 border">Target: set-reminder\nData: {"rdate": "2024-12-25", "message": "Merry Christmas"}</pre>
              </div>
              <div class="mb-2">
                <strong>List Reminders:</strong>
                <pre class="bg-light p-2 border">Target: list-reminders\nData: {}</pre>
              </div>
            </div>
        </div>
      `));
      res.end();
    } else if (reqUrl === "/run-sqlite") {
        const target = params.get("target");
        let dyd = {};
        try { dyd = JSON.parse(params.get("dyd") || "{}"); } catch(e) { dyd = { error: "Invalid JSON" }; }
        
        dbquery(target, dyd).then(result => {
            res.write(writePage("dbquery Result", `
                <div class="col-md-8 offset-md-2">
                    <h3>Result for ${target}</h3>
                    <div class="alert alert-success">Call successful</div>
                    <pre class="bg-light p-4 border rounded shadow-sm">${JSON.stringify(result, null, 2)}</pre>
                    <a href="/sqlite" class="btn btn-primary mt-3">Back to Tester</a>
                </div>
            `));
            res.end();
        }).catch(err => {
            res.write(writePage("dbquery Error", `
                <div class="col-md-8 offset-md-2">
                    <div class="alert alert-danger">
                        <h4>dbquery Error</h4>
                        <p>${err.message || err}</p>
                    </div>
                    <a href="/sqlite" class="btn btn-secondary">Back</a>
                </div>
            `));
            res.end();
        });

    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end("Error 404: Not found");
    }
  } else if (req.method === "POST") {
    if (reqUrl === "/chat") {
      let body = "";
      req.on("data", chunk => { body += chunk.toString(); });
      req.on("end", async () => {
        try {
          const parsedBody = JSON.parse(body);
          const response = await botEngine.processInput(parsedBody.message);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ response }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: "Invalid JSON" }));
        }
      });
    } else if (reqUrl === "/env") {
      let body = "";
      req.on("data", chunk => { body += chunk.toString(); });
      req.on("end", async () => {
        try {
          const parsedBody = JSON.parse(body);
          if (parsedBody.key) {
            updateEnvFile(parsedBody.key, parsedBody.value || "");
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
          } else {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: "Key is required" }));
          }
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    } else if (reqUrl === "/llm") {
      let body = "";
      req.on("data", chunk => { body += chunk.toString(); });
      req.on("end", async () => {
        try {
          const parsedBody = JSON.parse(body);
          console.log(parsedBody.message)
          const result = await llm(parsedBody.message, [], getPreprompt());
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ response: result.content }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    }
  }
});

server.listen(SERVER_PORT, () => {
  console.log(`LiteBot WebApp started at: http://localhost:${SERVER_PORT}`);
});
