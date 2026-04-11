const { formatISO, isValid } = require("date-fns")
const chrono = require('chrono-node')

function nextStep(updcargo, nextstep) {

  return {
    op: "processing",
    updcargo: updcargo,
    end: false,
    nxstp: nextstep
  }
}

function endStep(updcargo) {

  return {
    op: "processing",
    updcargo: updcargo,
    end: true,
    nxstp: "null"
  }
}

module.exports = (target = "", msgtxt = "", cargo = {}, tokrr = [], isq = false) => {

  let procargo = Object.assign({}, cargo)

  // Normalize tokens once
  const tokens = Array.isArray(tokrr) ? tokrr : []
  const lower = tokens.map(t => String(t).toLowerCase())
  const text = lower.join(" ")

  /*
    ENTRY STEP
  */
  if (target == "ENTRY") {

    // 1️⃣ PING
    if (lower.length === 1 && lower[0] === "ping") {
      return {
        op: "processing",
        updcargo: { resp: "pong" },
        end: true,
        nxstp: "null"
      }
    }

    // 2️⃣ GREETINGS
    const greetset = new Set(["hi","hello","hola","hej","bonjour","ciao","salut","bye","goodbye"])
    const greetMatch = lower.find(t => greetset.has(t))
    if (greetMatch) {
      return {
        op: "processing",
        updcargo: { resp: greetMatch },
        end: true,
        nxstp: "null"
      }
    }

    // 3️⃣ TIME
    if (lower.includes("time")) {
      return {
        op: "processing",
        updcargo: { resp: new Date().toLocaleTimeString() },
        end: true,
        nxstp: "null"
      }
    }

    // 4️⃣ DATE
    if (lower.includes("date") || lower.includes("day")) {
      return {
        op: "processing",
        updcargo: { resp: new Date().toLocaleDateString() },
        end: true,
        nxstp: "null"
      }
    }

    // 5️⃣ MATH
    const mathMatch = text.match(/(-?\d+)\s*(\+|\-|\*|\/)\s*(-?\d+)/)
    if (mathMatch) {
      const a = parseFloat(mathMatch[1])
      const op = mathMatch[2]
      const b = parseFloat(mathMatch[3])

      let result = "undefined"
      if (op === "+") result = a + b
      if (op === "-") result = a - b
      if (op === "*") result = a * b
      if (op === "/") result = b !== 0 ? a / b : "undefined"

      return {
        op: "processing",
        updcargo: { resp: String(result) },
        end: true,
        nxstp: "null"
      }
    }

    // 6️⃣ NAME CAPTURE
    const nameMatch = text.match(/my name is (\w+)/i)
    if (nameMatch) {
      procargo.username = nameMatch[1]
      return {
        op: "processing",
        updcargo: {
          username: nameMatch[1],
          resp: "Nice to meet you " + nameMatch[1]
        },
        end: true,
        nxstp: "null"
      }
    }

    // 7️⃣ RECALL NAME
    if (text.includes("what is my name") && procargo.username) {
      return {
        op: "processing",
        updcargo: {
          resp: "Your name is " + procargo.username
        },
        end: true,
        nxstp: "null"
      }
    }

    // 8️⃣ YES / NO QUESTION DETECTOR
    const auxiliaries = ["is","are","do","does","did","can","will","should"]
    if (auxiliaries.includes(lower[0])) {
      return {
        op: "processing",
        updcargo: { resp: "I am not sure." },
        end: true,
        nxstp: "null"
      }
    }

    // 9️⃣ SENTIMENT
    const positive = ["good","great","awesome","nice","happy"]
    const negative = ["bad","sad","terrible","awful","angry"]

    if (lower.some(t => positive.includes(t))) {
      return {
        op: "processing",
        updcargo: { resp: "That sounds positive." },
        end: true,
        nxstp: "null"
      }
    }

    if (lower.some(t => negative.includes(t))) {
      return {
        op: "processing",
        updcargo: { resp: "That sounds negative." },
        end: true,
        nxstp: "null"
      }
    }

    // 🔟 DEFINITION (Placeholder)
    if (text.startsWith("what is ")) {
      const subject = text.replace("what is ", "")
      return {
        op: "processing",
        updcargo: {
          resp: "You asked about: " + subject
        },
        end: true,
        nxstp: "null"
      }
    }

    // 1️⃣1️⃣ WEATHER INTENT
    if (lower.includes("weather")) {
      return {
        op: "processing",
        updcargo: { resp: "Weather lookup not implemented yet." },
        end: true,
        nxstp: "null"
      }
    }

    // 1️⃣2️⃣ FLIGHT INTENT (OpenSky)
    if (lower.includes("flight")) {
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "flight-input-code"
      }
    }

    if (lower.includes("email")) {


      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "sendmail-input-address"
      } 
    }

    if (lower.includes("note")) {
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "note-input-content"
      }
    }

    if (lower.includes("read") || lower.includes("recall")) {
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "read-input-filename"
      }
    }

    if (lower.includes("listfiles") || lower.includes("filelist") || lower.includes("ls")) {
      procargo.fileops = "listfiles"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }

    if (lower.includes("verifalia")) {
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "verifalia-input-email"
      }
    }

    if (lower.includes("help")) {
      const helpMsg = "I can help you with the following:\n" +
                      
                      "- **time**: returns current time\n" +
                      "- **date/day**: returns current date\n" +
                      "- **flight**: get flight info (callsign required)\n" +
                      "- **email**: send an email\n" +
                      "- **note**: take a note and save it to a file\n" +
                      "- **read/recall**: read a file from the workspace\n" +
                      "- **listfiles/filelist**: list all files in the workspace\n" +
                      "- **verifalia**: validate an email address\n" +
                      "- **ip**: lookup IP address information\n" +
                      "- **llm**: chat with an AI assistant\n" +
                      "- **search**: search the web with DuckDuckGo\n" +
                      "- **textonly**: extract text from a webpage\n" +
                      "- **store**: save the last bot response to a file\n" +
                      "- **reminder**: set a reminder\n" +
                      "- **listreminders**: list all pending reminders\n" +
                      "- **[URL]**: automatically save any link you send\n" +
                      "- **[Short Text]**: search Wikipedia" +
                      "- **reset**: Reset Bot State\n";
      return {
        op: "processing",
        updcargo: { resp: helpMsg },
        end: true,
        nxstp: "null"
      }
    }

    if (lower.includes("llm")) {
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "llm-input-prompt"
      }
    }

    const wantsReminderList =
      lower.includes("listreminders") ||
      text.includes("list reminders") ||
      (lower.includes("list") && (lower.includes("reminder") || lower.includes("reminders")))

    if (wantsReminderList) {
      procargo.sqlite = "listreminders"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }

    const wantsReminderFlow =
      lower.includes("reminder") ||
      lower.includes("reminders") ||
      text.includes("remind me")

    if (wantsReminderFlow) {
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "reminder-input-text"
      }
    }

    if (lower.includes("store")) {
      procargo.captureLastResponse = true
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "store-input-filename"
      }
    }

    if (lower.includes("textonly")) {
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "textonly-input-url"
      }
    }

    if (lower.includes("search")) {
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "search-input-query"
      }
    }

    if (msgtxt == "ip") {

      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "ipstart"
      }
    }

    if (msgtxt.length > 3 && tokrr.length == 1) {   // Do a wikipedia search if message is short and has only one token (heuristic)

      return nextStep(procargo, "wikipedia")
      
    }

    // URL Detection
    const urlRegex = /^(https?:\/\/[^\s$.?#].[^\s]*)$/i;
    if (urlRegex.test(msgtxt.trim())) {
      procargo.link = msgtxt.trim()
      procargo.fileops = "savelink"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }

    if(msgtxt.indexOf(":") < 10){

      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "command"
      }
    }

    // 1️⃣2️⃣ FALLBACK
    return {
      op: "processing",
      updcargo: { resp: "I do not understand." },
      end: true,
      nxstp: "null"
    }
  }
  else if(target === "reminder-input-text"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "remindertext"){
      procargo.inputkey = "remindertext"
      procargo.openstep = "reminder-input-text"
      procargo.resp = "What is the reminder?"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else if (msgtxt.trim().toLowerCase() !== "reminder") {
      procargo.reminderMessage = msgtxt.trim()
      delete procargo.inputkey
      procargo.openstep = "reminder-input-date"
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "reminder-input-date"
      }
    }
    else {
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "reminder-input-date"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "reminderdate"){
      procargo.inputkey = "reminderdate"
      procargo.openstep = "reminder-input-date"
      procargo.resp = "When should I remind you? Try something like 'tomorrow at 9am' or 'next Friday 6pm'."
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else {
      const parsedDate = chrono.parseDate(msgtxt, new Date(), { forwardDate: true })

      if (!parsedDate || !isValid(parsedDate)) {
        procargo.inputkey = "reminderdate"
        procargo.openstep = "reminder-input-date"
        procargo.resp = "I couldn't understand that date. Try something like 'tomorrow at 9am' or 'next Friday 6pm'."
        return {
          op: "processing",
          updcargo: procargo,
          end: true,
          nxstp: "null"
        }
      }

      if (parsedDate.getTime() <= Date.now()) {
        procargo.inputkey = "reminderdate"
        procargo.openstep = "reminder-input-date"
        procargo.resp = "That time is in the past. Please give me a future date and time."
        return {
          op: "processing",
          updcargo: procargo,
          end: true,
          nxstp: "null"
        }
      }

      procargo.reminderDate = formatISO(parsedDate)
      procargo.sqlite = "addreminder"
      procargo.resetstep = true
      delete procargo.inputkey
      delete procargo.openstep

      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "note-input-content"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "notecontent"){
      procargo.inputkey = "notecontent"
      procargo.openstep = "note-input-content"
      procargo.resp = "Write your note"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else if (msgtxt.toLowerCase() !== "note") {
      procargo.notecontent = msgtxt
      procargo.openstep = "note-input-filename"
      delete procargo.inputkey
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "note-input-filename"
      }
    } else {
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "note-input-filename"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "notefilename"){
      procargo.inputkey = "notefilename"
      procargo.openstep = "note-input-filename"
      procargo.resp = "Please provide the filename"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else {
      procargo.notefilename = msgtxt
      procargo.fileops = "savenote"
      delete procargo.inputkey
      delete procargo.openstep
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "read-input-filename"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "readfilename"){
      procargo.inputkey = "readfilename"
      procargo.openstep = "read-input-filename"
      procargo.resp = "Which file do you want to read?"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else if (msgtxt.toLowerCase() !== "read" && msgtxt.toLowerCase() !== "recall") {
      procargo.searchfilename = msgtxt
      procargo.fileops = "searchfile"
      delete procargo.inputkey
      delete procargo.openstep
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    } else {
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "read-confirm"){
    const ans = msgtxt.toLowerCase()
    if(ans === "yes" || ans === "y" || ans === "sure"){
      procargo.readfilename = cargo.pendingfile
      procargo.fileops = "readfile"
      delete procargo.pendingfile
      delete procargo.openstep
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    } else {
      procargo.resp = "Okay, I won't read it."
      delete procargo.pendingfile
      delete procargo.openstep
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "verifalia-input-email"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "verifaliaemail"){
      procargo.inputkey = "verifaliaemail"
      procargo.openstep = "verifalia-input-email"
      procargo.resp = "Which email address do you want to validate?"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else if (msgtxt.toLowerCase() !== "verifalia") {
      procargo.email = msgtxt
      procargo.apic = "verifalia"
      delete procargo.inputkey
      delete procargo.openstep
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    } else {
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "store-input-filename"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "storefilename"){
      procargo.inputkey = "storefilename"
      procargo.openstep = "store-input-filename"
      procargo.resp = "What filename should I use to store the last response?"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else if (msgtxt.toLowerCase() !== "store") {
      procargo.storefilename = msgtxt
      procargo.fileops = "storefile"
      delete procargo.inputkey
      delete procargo.openstep
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    } else {
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "textonly-input-url"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "textonlyurl"){
      procargo.inputkey = "textonlyurl"
      procargo.openstep = "textonly-input-url"
      procargo.resp = "Extract text from webpage:"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else if (msgtxt.toLowerCase() !== "textonly") {
      procargo.url = msgtxt
      procargo.apic = "textonly"
      delete procargo.inputkey
      delete procargo.openstep
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    } else {
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "search-input-query"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "searchquery"){
      procargo.inputkey = "searchquery"
      procargo.openstep = "search-input-query"
      procargo.resp = "What do you want to search for?"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else if (msgtxt.trim().toLowerCase() !== "search") {
      procargo.search = msgtxt.trim()
      procargo.apic = "duckduckgo"
      delete procargo.inputkey
      delete procargo.openstep
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    } else {
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "llm-input-prompt"){

    if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "llmprompt"){
      procargo.inputkey = "llmprompt"
      procargo.openstep = "llm-input-prompt"
      procargo.resp = "What would you like to ask the AI assistant?"
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else if (msgtxt.toLowerCase() !== "llm") {
      procargo.llm_prompt = msgtxt
      procargo.apic = "chat-llm"
      delete procargo.inputkey
      delete procargo.openstep
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    } else {
      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
  }
  else if(target === "ipstart"){

    if(!cargo.hasOwnProperty("ipaddress")){

      procargo.openstep = "iplookup"
      procargo.resp = "Please provide an IP address to look up."

      return {
        op: "processing",
        updcargo: procargo,
        end: true,
        nxstp: "null"
      }
    }
    else{

      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "iplookup"
      }
    }

  }
  else if(target === "iplookup"){

    const ipRegex = /\b(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d)){3}\b/g;

    const matches = msgtxt.match(ipRegex);

    procargo.ipaddress = matches[0]

    procargo.apic = "iplookup"
    delete procargo.openstep;

    return {
      op: "processing",
      updcargo: procargo,
      end: true,
      nxstp: "null"
    }
  }
  else if(target === "sendmail-input-address"){

    if(!cargo.hasOwnProperty("sendmail")){    
      
      if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "sendmail"){ // First time hitting this step, prompt for input

        procargo.openstep = "sendmail-input-address"
        procargo.resp = "Please provide an email address to send to."
        procargo.inputkey = "sendmail"

        return {
          op: "processing",
          updcargo: procargo,
          end: true,
          nxstp: "null"
        }
      }
      else{ // User has provided input, validate and move to next step

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(msgtxt)) {

          procargo.openstep = "sendmail-input-address"
          procargo.resp = "Invalid email address. Please try again."
          return {
            op: "processing",
            updcargo: procargo,
            end: true,
            nxstp: "null"
          }
        }

        procargo.sendmail = msgtxt

        procargo.openstep = "sendmail-input-subject"

        return {
          op: "processing",
          updcargo: procargo,
          end: false,
          nxstp: "sendmail-input-subject"
        }
      }

    }
    else{     

      procargo.openstep = "sendmail-input-subject"

      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "sendmail-input-subject"
      }
    } 

  }
  else if(target === "sendmail-input-subject"){

    if(!cargo.hasOwnProperty("mailsubject")){   

      if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "mailsubject"){

        procargo.inputkey = "mailsubject"
        procargo.openstep = "sendmail-input-subject"
        procargo.resp = "Please provide a subject for the email."

        return {
          op: "processing",
          updcargo: procargo,
          end: true,
          nxstp: "null"
        }
      }
      else{

        procargo.mailsubject = msgtxt

        procargo.openstep = "sendmail-input-content"

        return {
          op: "processing",
          updcargo: procargo,
          end: false,
          nxstp: "sendmail-input-content"
        }
      }
    }
    else{

      procargo.mailsubject = msgtxt
      procargo.openstep = "sendmail-input-content"
      

      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "sendmail-input-content"
      }
    }
  }
  else if(target === "sendmail-input-content"){

    if(!cargo.hasOwnProperty("mailcontent")){  

      if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "mailcontent"){

        procargo.inputkey = "mailcontent"
        procargo.openstep = "sendmail-input-content"
        procargo.resp = "Please provide the email content."

        return {
          op: "processing",
          updcargo: procargo,
          end: true,
          nxstp: "null"
        }
      }
      else{

        procargo.mailcontent = msgtxt

        procargo.openstep = "sendmail-apic"

        return {
          op: "processing",
          updcargo: procargo,
          end: false,
          nxstp: "sendmail-apic"
        }
      }
    }
    else{

      procargo.mailcontent = msgtxt
      procargo.openstep = "sendmail-apic"

      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "sendmail-apic"
      }
    }  
  }
  else if(target === "sendmail-apic"){


    procargo.apic = "sendmail"
    delete procargo.openstep;

    return {
      op: "processing",
      updcargo: procargo,
      end: true,
      nxstp: "null"
    }

  }
  else if(target === "wikipedia"){
  
    procargo.apic = "wikipedia"

    procargo.article = msgtxt

    return endStep(procargo)
    
  }
  else if(target === "command"){

    const cmd = msgtxt.split(":")[0].trim().toLowerCase()

      switch(cmd){

        case "wiki":
          procargo.resp = "Command not implemented: " + cmd;
        break;

        case "llm":
          procargo.resp = "Command not implemented: " + cmd;
        break;

        default:

          procargo.resp = "Unknown command: " + cmd;

      }

    return endStep(procargo)

  }
  else if(target === "flight-input-code"){

    if(!cargo.hasOwnProperty("flightCode")){

      if(!cargo.hasOwnProperty("inputkey") || cargo.inputkey !== "flightCode"){

        procargo.inputkey = "flightCode"
        procargo.openstep = "flight-input-code"
        procargo.resp = "Please provide the flight code (callsign, e.g., AFR123)."

        return {
          op: "processing",
          updcargo: procargo,
          end: true,
          nxstp: "null"
        }
      }
      else {
        procargo.flightCode = msgtxt
        procargo.openstep = "flight-apic"
        
        return {
          op: "processing",
          updcargo: procargo,
          end: false,
          nxstp: "flight-apic"
        }
      }
    }
    else {
      procargo.openstep = "flight-apic"
      return {
        op: "processing",
        updcargo: procargo,
        end: false,
        nxstp: "flight-apic"
      }
    }
  }
  else if(target === "flight-apic"){

    procargo.apic = "opensky"
    delete procargo.openstep;
    delete procargo.inputkey;

    return {
      op: "processing",
      updcargo: procargo,
      end: true,
      nxstp: "null"
    }
  }

  return null
}
