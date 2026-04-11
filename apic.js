
const process = require("node:process");

const { VerifaliaRestClient } = require('verifalia');

const { tavily } = require('@tavily/core');

const { z } = require("zod")


module.exports = (target="",dyd={})=>{

    return new Promise(async (resolve, reject) => {

        try {

            switch(target){

                case "flightdata":

                // Avaitionstack API

                break;

                case "opensky":

                let flightCode = dyd?.flightCode?.trim().toUpperCase();

                if(!flightCode){
                    reject("No flight code provided");
                    return;
                }

                // Map common IATA (2-letter) to ICAO (3-letter)
                const iataToIcao = {
                    "TK": "THY", // Turkish Airlines
                    "AF": "AFR", // Air France
                    "BA": "BAW", // British Airways
                    "LH": "DLH", // Lufthansa
                    "EK": "UAE", // Emirates
                    "QR": "QTR", // Qatar Airways
                    "AA": "AAL", // American Airlines
                    "DL": "DAL", // Delta
                    "UA": "UAL", // United
                    "RY": "RYR", // Ryanair
                    "U2": "EZY", // EasyJet
                };

                // Check if it looks like IATA (2 letters + numbers)
                const iataMatch = flightCode.match(/^([A-Z0-9]{2})(\d+)$/);
                if (iataMatch) {
                    const prefix = iataMatch[1];
                    if (iataToIcao[prefix]) {
                        console.log(`[OpenSky] Converting IATA ${flightCode} to ICAO ${iataToIcao[prefix]}${iataMatch[2]}`);
                        flightCode = iataToIcao[prefix] + iataMatch[2];
                    }
                }

                // OpenSky API uses callsign (8 characters, space padded if shorter)
                // Or we can just search and filter. 
                // Using the /states/all endpoint with callsign filtering is not direct in the URL params
                // usually we get all and filter in JS if it's a small set, 
                // but OpenSky prefers icao24. However, they have a way to filter.
                
                const openSkyUrl = `https://opensky-network.org/api/states/all`;
                
                const fetchOptions = {};
                if(process.env?.OPENSKY_USER && process.env?.OPENSKY_PASS){
                    const auth = Buffer.from(`${process.env.OPENSKY_USER}:${process.env.OPENSKY_PASS}`).toString('base64');
                    fetchOptions.headers = {
                        'Authorization': `Basic ${auth}`
                    };
                }

                try {
                    const osResponse = await fetch(openSkyUrl, fetchOptions);
                    if (!osResponse.ok) {
                        throw new Error(`OpenSky API error: ${osResponse.status}`);
                    }
                    const osData = await osResponse.json();
                    
                    console.log(`[OpenSky] Total states received: ${osData.states?.length || 0}`);
                    console.log(`[OpenSky] Searching for callsign: "${flightCode}"`);

                    // Filter by callsign in the returned states array
                    // State vector: [icao24, callsign, origin_country, time_position, last_contact, longitude, latitude, baro_altitude, on_ground, velocity, true_track, vertical_rate, sensors, geo_altitude, squawk, spi, position_source]
                    const flight = osData.states?.find(state => {
                        const callsign = state[1] ? state[1].trim() : "";
                        return callsign === flightCode;
                    });

                    if (flight) {
                        resolve({
                            icao24: flight[0],
                            callsign: flight[1].trim(),
                            origin_country: flight[2],
                            longitude: flight[5],
                            latitude: flight[6],
                            altitude: flight[7],
                            velocity: flight[9],
                            on_ground: flight[8]
                        });
                    } else {
                        resolve({ error: "Flight not found or not currently active" });
                    }
                } catch (osErr) {
                    reject(osErr);
                }

                break;

                case "sendmail":

                // Brevo API

                if(!process.env?.BREVO_KEY){
                    reject("BREVO_KEY not set in environment variables");
                    return;
                }

                const url = 'https://api.brevo.com/v3/smtp/email';

                const payload = {
                sender: {
                    name: "SynLaunch Admin",
                    email: "admin@synlaunch.com"
                },
                to: [
                    {
                    email: dyd?.sendto,
                    name: "Amir Unsec"
                    }
                ],
                subject: dyd?.subject || "Hello from LiteBot",
                htmlContent: `
                    <html>
                    <head></head>
                    <body>
                        <p>${dyd?.content || "No message provided"}</p>
                    </body>
                    </html>
                `
                };

                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                    'accept': 'application/json',
                    'api-key': process.env?.BREVO_KEY,
                    'content-type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                });

                const data = await response.json();
                console.log(data);
                resolve(data);

                break;

                case "ipify":

                if(!process.env?.IPIFY_KEY){
                    reject("IPIFY_KEY not set in environment variables");
                    return;
                }

                if(!dyd?.ip){
                    reject("No IP address provided for lookup");
                    return;
                }

                const lookup = await fetch(`https://geo.ipify.org/api/v2/country,city?apiKey=${process.env?.IPIFY_KEY}&ipAddress=${dyd?.ip || ""}`)
                const ipdata = await lookup.json()
                resolve(ipdata)

                break;

                case "tavily":

                // tavily search api

                if(!process.env?.TAVILY_KEY){
                    reject("TAVILY_KEY not set in environment variables");
                    return;
                }

                const client = tavily({ apiKey: process.env?.TAVILY_KEY });

                const res = await client.search(dyd?.search, {
                    searchDepth: "advanced"
                })

                resolve(res)

                break;

                case "airtable":

                // airtable oauth api

                break;

                case "elevenlabs":

                // ElevenLabs text-to-speech API

                break;

                case "duckduckgo":

                // DuckDuckGo search API

                if(!dyd?.search){
                    reject("No search query provided");
                    return;
                }

                const query = encodeURIComponent(dyd?.search);

                const qres = await fetch(`https://api.duckduckgo.com/?q=${query}&format=json&no_html=1&skip_disambig=1`)
                if(!qres.ok){
                    reject("Failed to fetch DuckDuckGo search results");
                    return;
                }

                resolve(await qres.json())

                break;

                case "verifalia":

                // Verifalia email validation API

                if(!process.env?.VERIFALIA_USER || !process.env?.VERIFALIA_PASS){
                    reject("VERIFALIA_USER or VERIFALIA_PASS not set in environment variables");
                    return;
                }

                const verifalia = new VerifaliaRestClient({
                    username: process.env?.VERIFALIA_USER,
                    password: process.env?.VERIFALIA_PASS
                });

                const result = await verifalia
                .emailValidations
                .submit([dyd?.email]);

                const entry = result.entries[0];
                resolve({
                    email: entry.input,
                    status: entry.status,
                    classification: entry.classification,
                    suggestion: entry.suggestion,
                    isCatchAll: entry.isCatchAll,
                    isDisposable: entry.isDisposable,
                    isRoleAccount: entry.isRoleAccount,
                    isFreeEmail: entry.isFreeEmail
                });

                break;

                case "wikipedia":

                // Wikipedia also has an api

                break;

                case "xano":

                // xano api

                break;

                default:
                    reject("Unknown target: " + target);
            }

        } catch (err) {
            reject(err);
        }
    })
}