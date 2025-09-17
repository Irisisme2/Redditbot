import fs from 'fs/promises';
import path from 'path';
import { RedditWebsiteActionsManager } from "../services/reddit_website_actions_manager.js";

export default class RedditAccount extends RedditWebsiteActionsManager {
  constructor(browserContextFactory, {
    name, email, password, proxy, cookies, lastRefresh, uh, proxyService, shouldUseProxies
  }) {
    super(() => this.getProxy(), browserContextFactory, shouldUseProxies);

    this.name = name;
    this.email = email;
    this.password = password;
    this.proxy = proxy;
    this.cookies = cookies;
    this.lastRefresh = lastRefresh;
    this.uh = uh;
    this.proxyService = proxyService;
    this.shouldUseProxies = shouldUseProxies;

    this.commentsTimeout = new Date(0);
    this.subredditScroller = null;
  }

  copy() {
    return new RedditAccount(this.browserContextFactory, {
      name: this.name,
      email: this.email,
      password: this.password,
      proxy: this.proxy,
      cookies: [...this.cookies],
      lastRefresh: this.lastRefresh,
      uh: this.uh,
      proxyService: this.proxyService,
      shouldUseProxies: this.shouldUseProxies,
    });
  }

  getProxy() {
    if (!this.proxyService.testProxy(this.proxy)) {
      this.proxy = this.proxyService.getWorkingProxy();
    }
    return this.proxyService.parseProxy(this.proxy);
  }

  async ensureSessionOpen() {
    if (this.sessionOpened) return;
    await super.loadSession(this.cookies, this.email);
  }

  async replyToComment(subreddit, submissionId, submissionTitle, commentId, messageFunc) {
    await this.ensureSessionOpen();
    const message = await messageFunc();
    const result = await super.replyToComment(subreddit, submissionId, submissionTitle, commentId, message);
    try {
      this.logger.info(`Reply to comment ${commentId} completed with result: ${result}`);
      this.commentsTimeout = new Date();
    } catch (e) {
      this.logger.error(`Error posting comment: ${e.message}`);
    }
    return result;
  }

  async browseSubreddit(subreddit, timeDeltaMs, readPostOdds = 0.5) {
    await this.ensureSessionOpen();

    if (!this.subredditScroller) {
      await this.goToSubredditFrontpage(subreddit);
      this.subredditScroller = new RedditSubredditReader(this.browserContext, this.page, readPostOdds);
    }

    const startTime = Date.now();
    const endTime = startTime + timeDeltaMs;

    while (Date.now() < endTime) {
      this.logger.info("Scrolling subreddit...");
      const endOfSubreddit = await this.subredditScroller.scrollEntireSubreddit();
      if (endOfSubreddit) {
        this.logger.info("Reached end of subreddit, going back to frontpage");
        await this.goToSubredditFrontpage(subreddit);
      }
      await new Promise(r => setTimeout(r, 1000)); // drobne opóźnienie
    }
  }

  static async loadAccountFromFile(browserContextFactory, proxyService, filePath, shouldUseProxies) {
    const dataRaw = await fs.readFile(filePath, 'utf-8');
    const data = JSON.parse(dataRaw);
    return RedditAccount.loadAccountFromJson(browserContextFactory, proxyService, data, shouldUseProxies);
  }

  static loadAccountFromJson(browserContextFactory, proxyService, data, shouldUseProxies) {
    return new RedditAccount(browserContextFactory, {
      name: data.name,
      email: data.email,
      password: data.password,
      proxy: data.proxy,
      cookies: data.cookies,
      lastRefresh: data.lastRefresh,
      uh: data.uh,
      proxyService,
      shouldUseProxies
    });
  }

  async saveAccount(name, dir = 'accounts') {
    const accountData = {
      name: this.name,
      email: this.email,
      password: this.password,
      proxy: this.proxy,
      cookies: this.cookies,
      lastRefresh: new Date().toISOString(),
      uh: this.uh,
    };

    try {
      await fs.mkdir(dir, { recursive: true });
      const filePath = path.join(dir, `${name}_details.json`);
      await fs.writeFile(filePath, JSON.stringify(accountData, null, 2), 'utf-8');
      this.logger.info(`Account details saved to ${filePath}`);
    } catch (e) {
      this.logger.error(`Failed to save account details: ${e.message}`);
    }
  }
}
