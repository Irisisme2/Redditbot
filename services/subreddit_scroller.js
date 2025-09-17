import path from "path";
import { PageReader } from "./models/scrollers.js"; 
export class RedditSubredditReader extends PageReader {
  static POST_LINK_SELECTOR = '[data-event-action="comments"]';
  static NEXT_BUTTON_SELECTOR = ".next-button";

  /**
   * @param {import('puppeteer').BrowserContext} context
   * @param {import('puppeteer').Page} page
   * @param {number} detourChance
   */
  constructor(context, page, detourChance = 0.3) {
    super(page, detourChance);
    this.context = context;
    this.postLinks = [];
  }

  async cachePostLinks() {
    this.postLinks = await this.page.$$(RedditSubredditReader.POST_LINK_SELECTOR);
  }

  async takeDetour() {
    if (this.postLinks.length === 0) return false;

    const post = this._getRandomPost();
    const originalScroll = await this.getCurrentScroll();

    await post.evaluate(el => el.scrollIntoView({ behavior: "smooth", block: "center" }));

    const postPage = await this._openPostInNewTab(post);
    await this._readPostContent(postPage);
    await this._returnToOriginalPosition(originalScroll);

    return true;
  }

  _getRandomPost() {
    const index = Math.floor(Math.random() * this.postLinks.length);
    const [post] = this.postLinks.splice(index, 1); 
    return post;
  }

  async _openPostInNewTab(post) {
    const [newPagePromise] = await Promise.all([
      this.context.waitForEvent("page"),
      post.click({ button: "middle" }),
    ]);
    await newPagePromise.waitForLoadState?.(); 
    await newPagePromise.waitForNavigation({ waitUntil: "load" }).catch(() => {});
    return newPagePromise;
  }

  async _readPostContent(postPage) {
    await postPage.bringToFront();

    const reader = new PageReader(postPage, 5000);
    reader.minRotations = 3;

    await reader.scrollToBottom();

    await postPage.close();
  }

  async _returnToOriginalPosition(originalScroll) {
    await this.page.evaluate(y => window.scrollTo(0, y), originalScroll);
  }

  async scrollEntireSubreddit() {
    await this.page.waitForLoadState?.("load").catch(() => {}); // Puppeteer nie ma waitForLoadState, można zamienić na waitForNavigation albo timeout

    await this.cachePostLinks();
    await super.scrollToBottom();

    try {
      const nextButton = await this.page.$(RedditSubredditReader.NEXT_BUTTON_SELECTOR);
      if (!nextButton) return true;

      await Promise.all([
        this.page.waitForNavigation({ waitUntil: "load" }),
        nextButton.click(),
      ]);
      return false;
    } catch {
      return true;
    }
  }
}
