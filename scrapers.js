
const cheerio = require("cheerio");

const { z } = require("zod")

async function scrape(url) {

    try {

        const response = await fetch(url,{
                                            headers: {
                                                "User-Agent": "LiteBot"
                                            }
                                        });

        if (!response.ok) {
            const error = new Error(`HTTP error! Status: ${response.status}`);
            error.status = response.status;
            throw error;
        }

        const html = await response.text();

        return {
            ok: true,
            html
        };

    }
    catch (error) {

        console.error("Error scraping:", error.message);
        return {
            ok: false,
            status: error.status || null,
            error: error.message
        };
    }
}

module.exports = (target="",dyd={}) => {

    return new Promise(async (resolve,reject)=>{

        switch(target){

            case "wikipedia":

                // zod dyd.article string required

                const schema = z.object({
                    article: z.string().min(1)
                });

                const parseResult = schema.safeParse(dyd);

                if(!parseResult.success){
                    reject("Invalid input: " + parseResult.error.errors.map(e => e.message).join(", "));
                    return;
                }

                const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(dyd?.article)}`;

                const res = await scrape(url);

                if(!res.ok) {
                    if (res.status === 404) {
                        resolve({
                            title: dyd?.article,
                            firstParagraph: "Wikipedia: Article not found",
                            headings: []
                        });
                        return;
                    }

                    return reject(`Failed to fetch content: ${res.error || "Unknown error"}`);
                }

                const $ = cheerio.load(res.html);

                const title = $("#firstHeading").text().trim();

                // First paragraph
                const firstParagraph = $("#mw-content-text .mw-parser-output > p")
                .filter((i, el) => $(el).text().trim().length > 0) // skip empty p
                .first()
                .text()
                .trim();

                // Headings (h2 sections)
                const headings = [];
                $("#mw-content-text .mw-parser-output > h2").each((i, el) => {

                    const heading = $(el).find(".mw-headline").text().trim();
                    if (heading) headings.push(heading);
                });

                resolve({
                            title,
                            firstParagraph,
                            headings
                        })

            break;

            case "textonly":

                const { convert } = require('html-to-text');

                const options = {
                    wordwrap: 130,
                    selectors: [
                        // Remove useless sections
                        { selector: 'nav', format: 'skip' },
                        { selector: 'header', format: 'skip' },
                        { selector: 'footer', format: 'skip' },
                        { selector: 'aside', format: 'skip' },
                        { selector: 'script', format: 'skip' },
                        { selector: 'style', format: 'skip' },

                        // Keep only meaningful text blocks
                        { selector: 'p', format: 'paragraph' }
                    ]
                };

                // Validate URL input using zod

                const urlSchema = z.object({
                    url: z.url()
                });

                const urlParseResult = urlSchema.safeParse(dyd);

                if(!urlParseResult.success){
                    reject("Invalid input: " + urlParseResult.error.errors.map(e => e.message).join(", "));
                    return;
                }

                const htmlResult = await scrape(dyd?.url);

                if (!htmlResult.ok) {
                    reject(`Failed to fetch content: ${htmlResult.error || "Unknown error"}`);
                    return;
                }

                const text = convert(htmlResult.html, options);

                resolve({"txt": text})

            break;

            case "vidal":

                resolve({})

            break;

            default:
                reject("Unknown target: " + target);
        }

    })
}