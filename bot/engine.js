const fs = require("fs");
const path = require("path");
const natural = require("natural");
const { RiTa } = require("rita");
const winkNLP = require("wink-nlp");
const model = require("wink-eng-lite-web-model");

const logicsteps = require("../steplogic/gptmod");
const apic = require("../apic");
const scrape = require("../scrapers");
const llm = require("../llm");
const dbquery = require("../dbquery");

const nlp = winkNLP(model);
const ENTRY_STEP = "ENTRY";

function createBotEngine({ baseDir = path.resolve(__dirname, "..") } = {}) {
  const state = {
    openStep: ENTRY_STEP,
    botState: {},
    lastResponse: ""
  };

  const getPreprompt = () => {
    const prepromptPath = path.join(baseDir, "preprompt.md");
    if (fs.existsSync(prepromptPath)) {
      return fs.readFileSync(prepromptPath, "utf8");
    }
    return "";
  };

  const getWorkspaceDir = () => path.join(baseDir, "workspace");

  const ensureWorkspaceDir = () => {
    const workspaceDir = getWorkspaceDir();
    if (!fs.existsSync(workspaceDir)) {
      fs.mkdirSync(workspaceDir, { recursive: true });
    }
    return workspaceDir;
  };

  const executeAction = async (action) => {
    switch (action.action) {
      case "listfiles":
        try {
          const workspaceDir = getWorkspaceDir();
          const files = fs.readdirSync(workspaceDir);
          return { files };
        } catch (err) {
          return { error: err.message };
        }

      case "newfile":
        try {
          const workspaceDir = ensureWorkspaceDir();
          const filePath = path.join(workspaceDir, action.dyd.filename);
          fs.writeFileSync(filePath, action.dyd.content);
          return { success: true, path: filePath };
        } catch (err) {
          return { error: err.message };
        }

      case "websearch": {
        const rawQuery = action.dyd?.query;
        const query = typeof rawQuery === "string" ? rawQuery.trim() : "";
        if (!query) {
          return { error: "No search query provided" };
        }
        try {
          const data = await apic("tavily", { search: query });
          const truncate = (text, max = 900) => {
            if (!text || typeof text !== "string") return "";
            return text.length <= max ? text : text.slice(0, max) + "…";
          };
          const results = (Array.isArray(data.results) ? data.results : []).slice(0, 5).map((r) => ({
            title: r.title,
            url: r.url,
            content: truncate(r.content),
            score: r.score
          }));
          return {
            query: data.query,
            responseTime: data.responseTime,
            answer: data.answer,
            results,
            images: Array.isArray(data.images) ? data.images.slice(0, 5) : [],
            requestId: data.requestId
          };
        } catch (err) {
          return { error: err?.message || String(err) };
        }
      }

      default:
        return { error: "Unknown action: " + action.action };
    }
  };

  const resetState = () => {
    state.openStep = ENTRY_STEP;
    state.botState = {};
    state.lastResponse = "";
  };

  const doSteps = async (initarget = "", dyndata = {}, xdata = {}, xreq = {}) => {
    let cargo = Object.assign({}, state.botState);
    let nxtarget = initarget;
    let stpres;
    let stpend = false;
    let scnt = 0;

    do {
      stpres = logicsteps(nxtarget, dyndata, cargo, xdata, xreq);

      if (stpres && typeof stpres !== "undefined") {
        if (typeof stpres.nxstp === "string") {
          nxtarget = stpres.nxstp;
        }
      } else {
        console.log("ERROR: EMPTY STEP RETURN! step: " + nxtarget);
        stpres = {
          op: "error",
          errdata: "doSteps: Empty return for " + nxtarget,
          end: true
        };
        stpend = true;
      }

      scnt++;
      if (scnt > 1000) {
        throw new Error("Infinite loop");
      }

      if (stpres && stpres.op === "processing") {
        cargo = Object.assign({}, cargo, stpres.updcargo || {});

        if (cargo.captureLastResponse) {
          cargo.pendingStoreContent = state.lastResponse;
          delete cargo.captureLastResponse;
        }

        if (stpres.updcargo && Object.prototype.hasOwnProperty.call(stpres.updcargo, "apic")) {
          switch (stpres.updcargo.apic) {
            case "sendmail":
              await apic("sendmail", {
                sendto: cargo.sendmail,
                subject: cargo.mailsubject,
                content: cargo.mailcontent
              });
              cargo.resp = `Email sent to ${cargo.sendmail} with subject "${cargo.mailsubject}"`;
              delete cargo.sendmail;
              delete cargo.mailsubject;
              delete cargo.mailcontent;
              state.openStep = ENTRY_STEP;
              break;

            case "iplookup": {
              const ipdata = await apic("ipify", { ip: cargo.ipaddress });
              cargo.resp = `IP Address: ${ipdata?.ip || "Unknown"}\n\tCountry: ${ipdata?.location?.country || "Unknown"}\n\tCity: ${ipdata?.location?.city || "Unknown"}\n\tRegion: ${ipdata?.location?.region || "Unknown"}\n\tTimezone: ${ipdata?.location?.timezone || "Unknown"}\n\tISP: ${ipdata?.isp || "Unknown"}`;
              delete cargo.ipaddress;
              state.openStep = ENTRY_STEP;
              break;
            }

            case "verifalia": {
              const vRes = await apic("verifalia", { email: cargo.email });
              if (vRes.error) {
                cargo.resp = `Verifalia Error: ${vRes.error}`;
              } else {
                cargo.resp = `Email Validation Report for ${cargo.email}:\n` +
                  `- Status: ${vRes.status}\n` +
                  `- Classification: ${vRes.classification}\n` +
                  `- Is Catch-All: ${vRes.isCatchAll ? "Yes" : "No"}\n` +
                  `- Is Disposable: ${vRes.isDisposable ? "Yes" : "No"}\n` +
                  `- Is Role Account: ${vRes.isRoleAccount ? "Yes" : "No"}\n` +
                  `- Is Free Email: ${vRes.isFreeEmail ? "Yes" : "No"}` +
                  (vRes.suggestion ? `\n- Suggestion: ${vRes.suggestion}` : "");
              }
              delete cargo.email;
              state.openStep = ENTRY_STEP;
              break;
            }

            case "wikipedia": {
              const wres = await scrape("wikipedia", { article: cargo.article });
              cargo.resp = `# ${wres?.title}\n\n${wres?.firstParagraph}\n\nHeadings: ${wres?.headings.join(", ")}`;
              delete cargo.article;
              state.openStep = ENTRY_STEP;
              break;
            }

            case "opensky": {
              const osRes = await apic("opensky", { flightCode: cargo.flightCode });
              if (osRes.error) {
                cargo.resp = `OpenSky: ${osRes.error}`;
              } else {
                cargo.resp = `Flight Info for ${osRes.callsign}:\n\tOrigin: ${osRes.origin_country}\n\tPosition: ${osRes.latitude}, ${osRes.longitude}\n\tAltitude: ${osRes.altitude}m\n\tVelocity: ${osRes.velocity}m/s\n\tOn Ground: ${osRes.on_ground ? "Yes" : "No"}`;
              }
              delete cargo.flightCode;
              state.openStep = ENTRY_STEP;
              break;
            }

            case "textonly":
              try {
                const toRes = await scrape("textonly", { url: cargo.url });
                cargo.resp = `Extracted text from ${cargo.url}:\n\n${toRes.txt}`;
              } catch (err) {
                cargo.resp = "Scraping Error: " + err;
              }
              delete cargo.url;
              state.openStep = ENTRY_STEP;
              break;

            case "duckduckgo":
              try {
                const ddgRes = await apic("duckduckgo", { search: cargo.search });
                const heading = ddgRes?.Heading || "Search Result";
                const abstract = ddgRes?.AbstractText || ddgRes?.Abstract || "No instant answer available.";
                const related = Array.isArray(ddgRes?.RelatedTopics)
                  ? ddgRes.RelatedTopics
                      .flatMap(item => item?.Topics ? item.Topics : item)
                      .filter(item => item && item.Text)
                      .slice(0, 3)
                  : [];

                let relatedText = "";
                if (related.length > 0) {
                  relatedText = "\n\nRelated:\n- " + related.map(item => item.Text).join("\n- ");
                }

                cargo.resp = `${heading}\n\n${abstract}${relatedText}`;
              } catch (err) {
                cargo.resp = "DuckDuckGo Search Error: " + (err?.message || err);
              }
              delete cargo.search;
              state.openStep = ENTRY_STEP;
              break;

            case "chat-llm":
              try {
                let llmPrompt = cargo.llm_prompt;
                let actionResults = "";
                let attempts = 0;
                const maxAttempts = 5; // Prevent infinite loops

                while (attempts < maxAttempts) {
                  const llmRes = await llm(llmPrompt, [], getPreprompt());
                  const content = llmRes.content;

                  // Check if response is JSON actions
                  if (content.trim().startsWith('[') && content.trim().endsWith(']')) {
                    try {
                      const actions = JSON.parse(content);
                      if (Array.isArray(actions) && actions.every(a => a.action)) {
                        // Execute actions sequentially
                        const results = [];
                        for (const action of actions) {
                          const result = await executeAction(action);
                          results.push(`${action.action}: ${JSON.stringify(result)}`);
                        }
                        actionResults += results.join('\n') + '\n';
                        // Update prompt with results for next LLM call
                        llmPrompt = cargo.llm_prompt + '\n\nAction Results:\n' + actionResults + '\nPlease provide the final response based on these results.';
                        attempts++;
                        continue; // Loop for next LLM call
                      }
                    } catch (e) {
                      // Not valid JSON, treat as final response
                    }
                  }

                  // Final response
                  cargo.resp = content;
                  break;
                }

                if (attempts >= maxAttempts) {
                  cargo.resp = "LLM reached maximum action iterations.";
                }
              } catch (err) {
                cargo.resp = "LLM Error: " + err.message;
              }
              delete cargo.llm_prompt;
              state.openStep = ENTRY_STEP;
              break;

            default:
              cargo.resp = "Unknown apic: " + stpres.updcargo.apic;
          }
        }

        delete cargo.apic;

        if (stpres.updcargo && Object.prototype.hasOwnProperty.call(stpres.updcargo, "fileops")) {
          switch (stpres.updcargo.fileops) {
            case "savelink": {
              const link = cargo.link;
              const workspaceDirLink = ensureWorkspaceDir();
              const filePathLink = path.join(workspaceDirLink, "links.txt");

              fs.appendFileSync(filePathLink, link + "\n");
              cargo.resp = `Link saved to ${filePathLink}`;
              delete cargo.link;
              state.openStep = ENTRY_STEP;
              break;
            }

            case "savenote": {
              let filename = cargo.notefilename;
              const content = cargo.notecontent;
              if (!filename.toLowerCase().endsWith(".txt")) {
                filename += ".txt";
              }
              const workspaceDirNote = ensureWorkspaceDir();

              let filePathNote = path.join(workspaceDirNote, filename);
              let counter = 1;
              const baseName = path.basename(filename, ".txt");

              while (fs.existsSync(filePathNote)) {
                const newFileName = `${baseName}_${counter}.txt`;
                filePathNote = path.join(workspaceDirNote, newFileName);
                counter++;
              }

              fs.writeFileSync(filePathNote, content);
              cargo.resp = `Note saved as ${path.basename(filePathNote)} in ${workspaceDirNote}`;
              delete cargo.notefilename;
              delete cargo.notecontent;
              state.openStep = ENTRY_STEP;
              break;
            }

            case "searchfile": {
              const searchTerm = cargo.searchfilename.toLowerCase();
              const workspaceDirSearch = getWorkspaceDir();

              if (!fs.existsSync(workspaceDirSearch)) {
                cargo.resp = "Workspace directory not found.";
                state.openStep = ENTRY_STEP;
                break;
              }

              const files = fs.readdirSync(workspaceDirSearch);
              const exactMatch = files.find(f => f.toLowerCase() === searchTerm || f.toLowerCase() === searchTerm + ".txt");

              if (exactMatch) {
                const contentRead = fs.readFileSync(path.join(workspaceDirSearch, exactMatch), "utf8");
                cargo.resp = `Content of ${exactMatch}:\n\n${contentRead}`;
                delete cargo.searchfilename;
                state.openStep = ENTRY_STEP;
              } else {
                let bestMatch = null;
                let bestScore = 0;
                files.forEach(f => {
                  const score = natural.JaroWinklerDistance(searchTerm, f.toLowerCase(), {});
                  if (score > bestScore) {
                    bestScore = score;
                    bestMatch = f;
                  }
                });

                if (bestMatch && bestScore > 0.7) {
                  cargo.resp = `Did you mean ${bestMatch}?`;
                  cargo.pendingfile = bestMatch;
                  cargo.openstep = "read-confirm";
                } else {
                  cargo.resp = "File not found.";
                  state.openStep = ENTRY_STEP;
                }
                delete cargo.searchfilename;
              }
              break;
            }

            case "readfile": {
              const fileToRead = cargo.readfilename;
              const workspaceDirRead = getWorkspaceDir();
              const fullPathRead = path.join(workspaceDirRead, fileToRead);

              if (fs.existsSync(fullPathRead)) {
                const contentRead = fs.readFileSync(fullPathRead, "utf8");
                cargo.resp = `Content of ${fileToRead}:\n\n${contentRead}`;
              } else {
                cargo.resp = "File not found.";
              }
              delete cargo.readfilename;
              state.openStep = ENTRY_STEP;
              break;
            }

            case "listfiles": {
              const workspaceDirList = getWorkspaceDir();
              if (fs.existsSync(workspaceDirList)) {
                const filesList = fs.readdirSync(workspaceDirList);
                if (filesList.length > 0) {
                  cargo.resp = "Files in workspace:\n- " + filesList.join("\n- ");
                } else {
                  cargo.resp = "Workspace is empty.";
                }
              } else {
                cargo.resp = "Workspace directory does not exist.";
              }
              state.openStep = ENTRY_STEP;
              break;
            }

            case "storefile": {
              let storeFilename = cargo.storefilename;
              const storeContent = cargo.pendingStoreContent || state.lastResponse;
              if (!storeFilename.toLowerCase().endsWith(".txt")) {
                storeFilename += ".txt";
              }
              const workspaceDirStore = ensureWorkspaceDir();

              let filePathStore = path.join(workspaceDirStore, storeFilename);
              let storeCounter = 1;
              const storeBaseName = path.basename(storeFilename, ".txt");

              while (fs.existsSync(filePathStore)) {
                const newStoreFileName = `${storeBaseName}_${storeCounter}.txt`;
                filePathStore = path.join(workspaceDirStore, newStoreFileName);
                storeCounter++;
              }

              fs.writeFileSync(filePathStore, storeContent);
              cargo.resp = `Last response stored as ${path.basename(filePathStore)} in ${workspaceDirStore}`;
              delete cargo.storefilename;
              delete cargo.pendingStoreContent;
              state.openStep = ENTRY_STEP;
              break;
            }

            default:
              cargo.resp = "Unknown fileop: " + stpres.updcargo.fileops;
          }
        }

        delete cargo.fileops;

        if (stpres.updcargo && Object.prototype.hasOwnProperty.call(stpres.updcargo, "sqlite")) {
          switch (stpres.updcargo.sqlite) {
            case "addreminder": {
              const reminderDate = cargo.reminderDate;
              const reminderMessage = cargo.reminderMessage || "This is a reminder";

              const qres = await dbquery("set-reminder", {
                rdate: reminderDate,
                message: reminderMessage
              });

              cargo.resp = `Reminder set for ${reminderDate} with message: "${reminderMessage}". (ID: ${qres.id})`;
              state.openStep = ENTRY_STEP;
              break;
            }

            case "listreminders": {
              const reminders = await dbquery("list-reminders");
              if (!reminders || reminders.length === 0) {
                cargo.resp = "No pending reminders.";
              } else {
                let listResp = "Your reminders:\n";
                reminders.forEach(r => {
                  listResp += `- [${r.date}] ${r.message}\n`;
                });
                cargo.resp = listResp.trim();
              }
              state.openStep = ENTRY_STEP;
              break;
            }

            default:
              cargo.resp = "Unknown sqlite: " + stpres.updcargo.sqlite;
          }
        }

        delete cargo.sqlite;

        if (Object.prototype.hasOwnProperty.call(cargo, "openstep")) {
          state.openStep = cargo.openstep;
          delete cargo.openstep;
        } else if (Object.prototype.hasOwnProperty.call(cargo, "resetstep")) {
          state.openStep = ENTRY_STEP;
          delete cargo.resetstep;
        }

        stpend = stpres.end;
      } else if (stpres.op === "skipstep") {
        stpend = stpres.end;
      } else if (stpres.op === "error") {
        stpend = stpres.end;
        throw new Error("needle: " + nxtarget);
      } else {
        throw new Error("StepLogic: Unknown step");
      }
    } while (stpend === false);

    state.botState = Object.assign({}, cargo);
    return cargo;
  };

  const processInput = async (input) => {
    const normalizedInput = typeof input === "string" ? input : String(input ?? "");

    if (normalizedInput.toLowerCase() === "reset") {
      resetState();
      return "State and steps have been reset.";
    }

    const doc = nlp.readDoc(normalizedInput);
    const sentrr = doc.sentences().out() || [];
    let combinedResp = "";

    for (const sen of sentrr) {
      let resp = "";
      const isq = RiTa.isQuestion(sen);
      const tokenizer = new natural.WordTokenizer();
      const tokrr = tokenizer.tokenize(sen);

      try {
        const slres = await doSteps(state.openStep, normalizedInput.trim(), tokrr, isq);
        state.botState = Object.assign({}, slres);
        resp = slres.resp;
        delete state.botState.resp;
      } catch (err) {
        console.error("Error in processing steps: ", err);
        resp = "Sorry, an error occurred while processing your request.";
      }

      if (resp && resp.length > 0) {
        combinedResp += resp + " ";
      }
    }

    state.lastResponse = combinedResp.trim();
    return state.lastResponse || "Nothing to reply";
  };

  const getState = () => ({
    openStep: state.openStep,
    botState: Object.assign({}, state.botState),
    lastResponse: state.lastResponse
  });

  return {
    doSteps,
    processInput,
    resetState,
    getState,
    ENTRY_STEP
  };
}

module.exports = {
  createBotEngine,
  ENTRY_STEP
};
