import { randomInt } from "crypto";
import logger from "./logger.js";

/**
 * @param {number} ms 
 */
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export class RedditWebsiteActionsManager {
  static REDDIT_OLD_URL = "https://old.reddit.com";

  /**
   * @param {function(): string} proxyGenerator
   * @param {(proxy: string, accountName: string, shouldUseProxies: boolean) => Promise<import('puppeteer').BrowserContext>} browserContextFactory
   * @param {boolean} shouldUseProxies
   */
  constructor(proxyGenerator, browserContextFactory, shouldUseProxies) {
    this.logger = logger;
    this.proxyGenerator = proxyGenerator;
    this.shouldUseProxies = shouldUseProxies;
    this.sessionOpened = false;

    this.currentSubmissionId = null;
    this.currentCommentId = null;
    this.page = null;
    this.browserContext = null;
    this.browserContextFactory = browserContextFactory;
  }

  async goToSubredditFrontpage(subreddit) {
    await this.page.goto(
      `${RedditWebsiteActionsManager.REDDIT_OLD_URL}/r/${subreddit}`,
      { waitUntil: "domcontentloaded" }
    );
  }

  async _goToSubmissionDirect(submissionId) {
    if (this.currentSubmissionId === submissionId) return;

    await this.page.goto(
      `${RedditWebsiteActionsManager.REDDIT_OLD_URL}/${submissionId}`,
      { waitUntil: "domcontentloaded" }
    );
    this.currentSubmissionId = submissionId;
  }

  async goToSubmissionSearch(subreddit, submissionId, submissionTitle) {
    await this.goToSubredditFrontpage(subreddit);

    const searchInput = await this.getSearchInput();
    await searchInput.type(submissionTitle, { delay: 100 });

    const searchCheckbox = await this.getSearchCheckbox();
    if (searchCheckbox) {
      const isChecked = await (
        await searchCheckbox.getProperty("checked")
      ).jsonValue();
      if (!isChecked) {
        await searchCheckbox.click();
      }
    }

    await this.page.keyboard.press("Enter");

    await this.page.waitForNavigation({ waitUntil: "domcontentloaded" });

    const postSelector = `div[data-fullname*="${submissionId}"]`;
    const post = await this.page.$(postSelector);
    if (!post) {
      this.logger.error(
        `Could not find submission with title "${submissionTitle}" and id ${submissionId}`
      );
      return;
    }

    const headerLink = await post.$("div > header > a");
    if (headerLink) {
      await Promise.all([
        this.page.waitForNavigation({ waitUntil: "load" }),
        headerLink.click(),
      ]);
    }
    this.currentSubmissionId = submissionId;
  }

  async getSearchInput() {
    return await this.page.$('input[placeholder="search"]');
  }

  async getSearchCheckbox() {
    const labels = await this.page.$$("label");
    for (const label of labels) {
      const rawText = await label.evaluate(el => el.textContent);
      const text = rawText ? rawText.toString() : "";
      if (typeof text === "string" && text.toLowerCase().includes("limit my search to")) {
        const checkbox = await label.$("input[type=checkbox]");
        if (checkbox) return checkbox;
      }
    }
    return null;
  }

  async goToComment(subreddit, submissionId, submissionTitle, commentId) {
    await this.goToSubmissionSearch(subreddit, submissionId, submissionTitle);

    const commentDiv = await this.getCommentDiv(commentId);
    if (commentDiv) {
      await commentDiv.evaluate((el) =>
        el.scrollIntoView({ behavior: "smooth", block: "center" })
      );
    }

    this.currentCommentId = commentId;
  }

  async getCommentDiv(commentId) {
    return await this.page.$(`div[data-permalink*="${commentId}"]`);
  }

  async closeSession() {
    this.sessionOpened = false;
    this.currentSubmissionId = null;
    this.currentCommentId = null;
    if (this.browserContext) {
      await this.browserContext.close();
      this.browserContext = null;
    }
  }

  async clickReplyButton(commentDiv) {
    try {
      await delay(2000);
      const replyButton = await commentDiv.$(".reply-button");
      if (!replyButton) throw new Error("Reply button not found");
      await replyButton.click();
      return true;
    } catch (e) {
      this.logger.error(`Failed to click reply button: ${e.message}`);
      return false;
    }
  }

  async clickSaveButton(commentDiv) {
    try {
      await delay(2000);
      const saveButton = await commentDiv.$(".save");
      if (!saveButton) throw new Error("Save button not found");
      await saveButton.click();
      return true;
    } catch (e) {
      this.logger.error(`Failed to click save button: ${e.message}`);
      return false;
    }
  }

  async replyToComment(
    subreddit,
    submissionId,
    submissionTitle,
    commentId,
    message
  ) {
    await this.goToComment(subreddit, submissionId, submissionTitle, commentId);
    const commentDiv = await this.getCommentDiv(commentId);

    if (!commentDiv) {
      this.logger.error("Comment div not found");
      return false;
    }

    const clickedReply = await this.clickReplyButton(commentDiv);
    if (!clickedReply) return false;

    await this.page.keyboard.type(message, { delay: randomInt(50, 100) });

    const clickedSave = await this.clickSaveButton(commentDiv);

    return clickedSave;
  }

  async connectToReddit() {
    this.page = this.browserContext.pages()[0];
    await this.page.goto(RedditWebsiteActionsManager.REDDIT_OLD_URL, {
      timeout: 60000,
      waitUntil: "load",
    });
    this.logger.info(
      `Connected to ${RedditWebsiteActionsManager.REDDIT_OLD_URL}`
    );
  }

  async addCookies(cookies) {
    await this.page.context().addCookies(cookies);
  }

  async isLoggedIn() {
    try {
      const userElement = await this.page.$(
        "#header-bottom-right .user a"
      );
      if (!userElement) return false;
      const text = await userElement.evaluate(el => el.textContent);
      return Boolean(text);
    } catch {
      return false;
    }
  }

  async loadSession(cookies, email) {
    let proxy = null;
    if (this.shouldUseProxies) {
      proxy = this.proxyGenerator();
    }

    this.browserContext = await this.browserContextFactory(
      proxy,
      email,
      this.shouldUseProxies
    );
    await this.connectToReddit();
    await this.addCookies(cookies);
    this.logger.info("Added cookies");

    await delay(2000);
    await this.page.reload({ waitUntil: "load" });

    if (!(await this.isLoggedIn())) {
      this.logger.error("Failed to retrieve name, this account might be banned");
      return;
    }

    this.logger.info("Successfully loaded session");
    this.sessionOpened = true;
  }
}