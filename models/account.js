import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { setTimeout } from "timers/promises";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class Account {
  constructor(name, browser, proxyService) {
    this.name = name;
    this.browser = browser;
    this.proxyService = proxyService;
    this.page = null;
  }

  async initPage() {
    if (!this.page) {
      const pages = await this.browser.pages();
      this.page = pages.length ? pages[0] : await this.browser.newPage();
      await this.page.setViewport({ width: 1280, height: 800 });
    }
  }

  async browseSubreddit(subredditName, delayMs) {
    await this.initPage();
    const url = `https://www.reddit.com/r/${subredditName}/`;
    await this.page.goto(url, { waitUntil: "domcontentloaded" });
    await setTimeout(delayMs);
  }

  async replyToComment(subredditName, postId, postTitle, commentId, replyText) {
    try {
      await this.initPage();

      const url = `https://www.reddit.com/r/${subredditName}/comments/${postId}/_/${commentId}`;
      await this.page.goto(url, { waitUntil: "domcontentloaded" });

      // Kliknij "Reply"
      await this.page.waitForSelector("shreddit-comment");
      const commentElement = await this.page.$("shreddit-comment");

      const replyButton = await commentElement.$("button[aria-label='Reply']");
      if (replyButton) {
        await replyButton.click();
      } else {
        console.error("❌ Nie znaleziono przycisku Reply");
        return false;
      }

      // Wpisz tekst i wyślij
      await this.page.waitForSelector("textarea");
      await this.page.type("textarea", replyText, { delay: 30 });

      const submitButton = await this.page.$("button[type='submit']");
      if (submitButton) {
        await submitButton.click();
        await this.page.waitForTimeout(3000);
        return true;
      } else {
        console.error("❌ Nie znaleziono przycisku Submit");
        return false;
      }

    } catch (error) {
      console.error("❌ Błąd podczas odpowiadania na komentarz:", error.message);
      return false;
    }
  }

  async upvotePost(subredditName, postId) {
    try {
      await this.initPage();
      const url = `https://www.reddit.com/r/${subredditName}/comments/${postId}`;
      await this.page.goto(url, { waitUntil: "domcontentloaded" });

      await this.page.waitForSelector("shreddit-post", { timeout: 10000 });
      const post = await this.page.$("shreddit-post");

      const upvoteButton = await post.$("button[aria-label='upvote']");
      if (upvoteButton) {
        await upvoteButton.click();
        await this.page.waitForTimeout(1000);
        return true;
      } else {
        console.warn("⚠️ Nie znaleziono przycisku Upvote");
        return false;
      }

    } catch (err) {
      console.error("❌ Błąd przy upvote:", err.message);
      return false;
    }
  }

  async closeSession() {
    try {
      await this.browser.close();
    } catch (err) {
      console.warn("⚠️ Nie udało się zamknąć przeglądarki:", err.message);
    }
  }

  copy() {
    return new Account(this.name, this.browser, this.proxyService);
  }

}
