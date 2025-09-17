import fs from "fs/promises";
import path from "path";
import dotenv from "dotenv";
import OpenAI from "openai";
import { GologinApi } from "gologin";

dotenv.config();
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const gologinToken = process.env.GOLOGIN_API_KEY;

const profilesFolder = "./profiles";

function log(logCb, message) {
  console.log(message);
  if (logCb) logCb(message);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchSubredditRules(page, subreddit, logCb) {
  try {
    log(logCb, `Wchodzę na r/${subreddit}`);
    await page.goto(`https://www.reddit.com/r/${subreddit}/`, { waitUntil: "networkidle2", timeout: 30000 });
    let rules = [];
    try {
      await page.waitForSelector('div[tabindex="-1"].flex.justify-between.relative', { timeout: 5000 });
      rules = await page.$$eval('div[tabindex="-1"].flex.justify-between.relative', nodes =>
        nodes.map(node => {
          const title = node.querySelector('h2.i18n-translatable-text')?.innerText.trim() || "";
          const description = node.querySelector('span.text-12.text-secondary-weak')?.innerText.trim() || "";
          return { title, description };
        })
      );
    } catch {}
    rules.forEach((r, i) => log(logCb, `${i + 1}. ${r.title}${r.description ? ": " + r.description : ""}`));
    return rules.map(r => `${r.title}: ${r.description}`).join("\n- ");
  } catch (err) {
    log(logCb, "⚠️ Błąd przy pobieraniu subreddita:", err.message);
    return "";
  }
}

async function scrollRandomly(page, logCb) {
  const steps = Math.floor(Math.random() * 5) + 2;
  for (let i = 0; i < steps; i++) {
    const dir = Math.random() < 0.5 ? 1 : -1;
    await page.evaluate(d => window.scrollBy(0, d * window.innerHeight * (Math.random() * 0.5 + 0.5)), dir);
    log(logCb, dir === 1 ? `⬇️ Scroll w dół (${i + 1}/${steps})` : `⬆️ Scroll w górę (${i + 1}/${steps})`);
    await sleep(Math.floor(Math.random() * 1500) + 500);
  }
}

async function visitSubreddit(page, name, logCb) {
  const rules = await fetchSubredditRules(page, name, logCb);
  await scrollRandomly(page, logCb);

  let postLinks = [];
  try {
    postLinks = (await page.$$eval('a[slot="full-post-link"]', nodes =>
      nodes.map(n => n.href.startsWith("http") ? n.href : "https://www.reddit.com" + n.getAttribute("href"))
    )) || [];
  } catch (err) {
    log(logCb, `⚠️ Błąd przy pobieraniu linków do postów: ${err.message}`);
  }

  if (!postLinks || postLinks.length === 0) {
    log(logCb, "⚠️ Brak postów do wybrania, kontynuuję...");
    return null; 
  }

  const randomPost = postLinks[Math.floor(Math.random() * postLinks.length)];
  log(logCb, "📄 Kliknięto losowy post:", randomPost);

  try {
    await page.goto(randomPost, { waitUntil: "networkidle2", timeout: 30000 });
  } catch {
    log(logCb, "⚠️ Timeout przy wchodzeniu na post");
  }

  let content = "";
  try {
    const title = await page.$eval("h1", el => el.innerText);
    content += title || "";
    const selfText = await page.$eval("div[data-test-id=post-content]", el => el.innerText);
    if (selfText) content += "\n\n" + selfText;
  } catch {}

  return { content, rules };
}

async function getRandomCommentFromFile() {
  try {
    const data = await fs.readFile("./comments.txt", "utf8");
    const comments = data.split("\n").map(c => c.trim()).filter(c => c.length > 0);
    if (!comments.length) return null;
    return comments[Math.floor(Math.random() * comments.length)];
  } catch (err) {
    console.error("⚠️ Błąd przy czytaniu comments.txt:", err.message);
    return null;
  }
}
async function visitRedditHome(page, logCb) {
  try {
    await page.goto("https://www.reddit.com/", { waitUntil: "networkidle2", timeout: 20000 });
    log(logCb, "🏠 Powrót na główną Reddita");
    await scrollRandomly(page, logCb);
    return true;
  } catch (err) {
    log(logCb, `⚠️ Nie udało się wrócić na główną: ${err.message}`);
    return false;
  }
}

async function trySendComment(page, commentText, logCb) {
  if (!commentText) return false;

  let commentButton = null;
  try {
    const shadowHost = await page.$("shreddit-post");
    if (shadowHost) {
      commentButton = await shadowHost.evaluateHandle(el =>
        el.shadowRoot.querySelector('button[data-post-click-location="comments-button"]')
      );
    }
  } catch {}

  if (!commentButton) {
    const fallbackSelectors = [
      'button[data-post-click-location="comments-button"]',
      'button[name="comments-action-button"]'
    ];
    for (const sel of fallbackSelectors) {
      try {
        commentButton = await page.$(sel);
        if (commentButton) break;
      } catch {}
    }

    if (!commentButton) {
      const [btn] = await page.$x('//button[contains(text(), "Przejdź do komentarzy")]');
      if (btn) commentButton = btn;
    }
  }

  if (commentButton) {
    await commentButton.click();
    log(logCb, "➡️ Przechodzę do komentarzy...");
    await sleep(1500);
  }

  const commentSelectors = [
    'div[data-test-id="comment-textarea"] textarea',
    'faceplate-form.m-0 textarea',
    'p.first\\:mt-0.last\\:mb-0'
  ];

  let commentBox = null;
  for (const selector of commentSelectors) {
    try {
      commentBox = await page.waitForSelector(selector, { timeout: 5000 });
      if (commentBox) break;
    } catch {}
  }

  if (!commentBox) return false;

  await commentBox.focus();
  log(logCb, "⌨️ Wpisuję komentarz...");
  await humanType(commentBox, commentText);

  try {
    const submitButton = await page.waitForSelector('button[slot="submit-button"]', { timeout: 5000 });
    if (submitButton) await submitButton.click();
    log(logCb, "✅ Komentarz wysłany!");
    return true;
  } catch {
    log(logCb, "⚠️ Nie udało się wysłać komentarza");
    return false;
  }
}


async function humanType(element, text) {
  for (const char of text) {
    const action = Math.random();
    if (action < 0.02) {
      const randomChar = String.fromCharCode(97 + Math.floor(Math.random() * 26));
      await element.type(randomChar, { delay: 50 });
      await sleep(200);
      await element.press("Backspace");
    }
    await element.type(char, { delay: 30 + Math.random() * 120 });
  }
}
async function safeAction(action, logCb, description = "Akcja") {
  try {
    return await action();
  } catch (err) {
    log(logCb, `⚠️ ${description} nie powiodła się: ${err.message}`);
    return null;
  }
}

async function visitRandomPost(page, logCb) {
  let postLinks = [];
  try {
    postLinks = await page.$$eval('a[data-click-id="body"]', nodes =>
      nodes.map(n => n.href.startsWith("http") ? n.href : "https://www.reddit.com" + n.getAttribute("href"))
    );
  } catch (err) {
    log(logCb, `⚠️ Błąd przy pobieraniu postów: ${err.message}`);
  }

  if (!postLinks || !postLinks.length) return false;

  const randomPost = postLinks[Math.floor(Math.random() * postLinks.length)];
  log(logCb, "📄 Otwieram losowy post:", randomPost);
  try {
    await page.goto(randomPost, { waitUntil: "networkidle2", timeout: 30000 });
    await scrollRandomly(page, logCb);
    return true;
  } catch {
    return false;
  }
}
async function visitRandomProfile(page, logCb) {
  let profileLinks = [];
  try {
    profileLinks = await page.$$eval('a[href*="/user/"]', nodes => nodes.map(n => n.href)) || [];
  } catch (err) {
    log(logCb, `⚠️ Błąd przy pobieraniu profili: ${err.message}`);
  }

  if (!profileLinks || !profileLinks.length) {
    log(logCb, "⚠️ Brak profili do odwiedzenia, kontynuuję...");
    return false; 
  }

  const randomProfile = profileLinks[Math.floor(Math.random() * profileLinks.length)];
  log(logCb, "👤 Otwieram losowy profil:", randomProfile);
  try {
    await page.goto(randomProfile, { waitUntil: "networkidle2", timeout: 20000 });
    await scrollRandomly(page, logCb);
    return true;
  } catch {
    return false;
  }
}


async function exploreRedditRandomized(page, durationMinutes, limits, logCb, commentSource, chosenSubs) {
  const { maxComments = 5, maxUpvotes = 5 } = limits || {};
  let commentsMade = 0;
  let upvotesDone = 0;
  const endTime = Date.now() + durationMinutes * 60 * 1000;

  if (!chosenSubs || !chosenSubs.length) {
    log(logCb, "⚠️ Brak wybranych subredditów, kończę sesję.");
    return;
  }

  const actions = [
    async () => { 
      const steps = Math.floor(Math.random() * 10) + 5;
      log(logCb, `📜 Scrolluję losowo przez ${steps} kroków`);
      for (let i = 0; i < steps; i++) {
        await scrollRandomly(page, logCb);
        await sleep(Math.floor(Math.random() * 2000) + 500);
      }
    },
    async () => { 
      const success = await visitRandomPost(page, logCb);
      if (success && Math.random() < 0.5) {
        const scrollTime = (Math.floor(Math.random() * 5) + 1) * 60 * 1000;
        log(logCb, `📜 Dodatkowe scrollowanie w poście przez ${Math.floor(scrollTime / 60000)} min`);
        const start = Date.now();
        while (Date.now() - start < scrollTime) {
          await scrollRandomly(page, logCb);
          await sleep(Math.floor(Math.random() * 2000) + 1000);
        }
      }
    },
    async () => { 
      await visitRandomProfile(page, logCb);
    },
    
    async () => { 
      const sub = chosenSubs[Math.floor(Math.random() * chosenSubs.length)];
      const postData = await visitSubreddit(page, sub, logCb);
      if (!postData) return;
      const choice = Math.random();
      if (choice < 0.4) log(logCb, "👀 Tylko przeglądam post");
      else if (choice < 0.7 && commentsMade < maxComments) {
        const commentText = await generateComment(postData.content, postData.rules, logCb, commentSource);
        const commented = await trySendComment(page, commentText, logCb);
        if (commented) commentsMade++;
      } else if (upvotesDone < maxUpvotes) {
        const done = await randomUpvote(page);
        if (done) upvotesDone++;
      }
    },
    async () => { 
      const pauseMs = (Math.floor(Math.random() * 10) + 1) * 60 * 1000;
      log(logCb, `⏸️ Pauza na ${Math.floor(pauseMs / 60000)} min`);
      await sleep(pauseMs);
    },
    async () => {
      log(logCb, "🔄 Odświeżam stronę");
      try {
        await page.reload({ waitUntil: "networkidle2" });
      } catch (err) {
        log(logCb, `⚠️ Problem przy reloadzie: ${err.message}`);
      }
      
    },
    async () => { 
    if (Math.random() < 0.3) { 
      await visitRedditHome(page, logCb);
    }
  }
];
  while (Date.now() < endTime) {
    const action = actions[Math.floor(Math.random() * actions.length)];
    await action();

    // krótka przerwa między akcjami
    await sleep(Math.floor(Math.random() * 10000) + 1000);
  }
}



async function generateComment(postContent, subredditRules = "", logCb, commentSource = "gpt") {
  if (commentSource === "file") {
    const comment = await getRandomCommentFromFile();
    if (comment) {
      log(logCb, "✅ Komentarz wzięty z pliku:", comment);
      return comment;
    }
    log(logCb, "⚠️ Brak komentarzy w pliku, fallback do GPT");
  }
  log(logCb, "🤖 Generuję komentarz przez GPT...");
  const systemPrompt = subredditRules
    ? `You are a subreddit user, please follow these rules and generate a comment:\n${subredditRules}`
    : "You are a subreddit user.";

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Generate comment for the post:\n\n${postContent}` }
    ],
    max_tokens: 120
  });

  const comment = completion.choices[0].message.content.trim();
  log(logCb, "✅ Komentarz wygenerowany przez GPT:", comment);
  return comment;
}

async function runBotForProfileSeparateBrowser(profilePath, durationMinutes, chosenSubs, limits, logCb, commentSource = "gpt") {
  let profileData = {};
  try {
    profileData = JSON.parse(await fs.readFile(profilePath, "utf8")) || {};
  } catch {
    log(logCb, `⚠️ Nie udało się wczytać profilu ${profilePath}, używam pustego`);
  }

  const gologin = GologinApi({ token: gologinToken });
  const profile = await gologin.createProfileRandomFingerprint(profileData.name || "Temp Profile");
  const profileId = profile.id;

  const { browser } = await gologin.launch({ profileId });
  const page = await browser.newPage();

  if (!Array.isArray(profileData.cookies) || profileData.cookies.length === 0) {
    await page.goto("https://www.reddit.com/login", { waitUntil: "networkidle2" });
    log(logCb, `🔑 Brak cookies w profilu ${profileData?.name || "Unknown"}, zaloguj się ręcznie i naciśnij ENTER.`);
    await new Promise(resolve => process.stdin.once("data", resolve));
    profileData.cookies = await page.cookies();
    await fs.writeFile(profilePath, JSON.stringify(profileData, null, 2));
  } else {
    await page.setCookie(...profileData.cookies);
    log(logCb, `🍪 Załadowano cookies dla ${profileData.name}`);
  }

  await exploreRedditRandomized(page, durationMinutes, limits, logCb, commentSource, chosenSubs);

  if (profile?.id) await gologin.deleteProfile(profile.id);
  await browser.close();
  log(logCb, `🔴 Sesja dla ${profileData.name || "Unknown"} zakończona.`);
}

export async function runBot({ profileName, durationMinutes, chosenSubs, limits, logCb, commentSource = "gpt" }) {
  const profilePath = path.join(profilesFolder, `${profileName}.json`);
  await runBotForProfileSeparateBrowser(profilePath, durationMinutes, chosenSubs, limits, logCb, commentSource);
}

export async function runBots({ profileNames, durationMinutes, chosenSubs, limits, logCb, commentSource = "gpt" }) {
  const promises = profileNames.map(profileName => {
    const profilePath = path.join(profilesFolder, `${profileName}.json`);
    return runBotForProfileSeparateBrowser(
      profilePath,
      durationMinutes,
      chosenSubs,
      limits,
      logCb,
      commentSource
    ).catch(err => log(logCb, `❌ Błąd w profilu ${profileName}: ${err.message}`));
  });

  await Promise.all(promises);
  log(logCb, "✅ Wszystkie sesje zakończone");
}

