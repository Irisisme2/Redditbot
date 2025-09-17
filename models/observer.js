import Snoowrap from 'snoowrap';
import fetch from 'node-fetch';
import HttpsProxyAgent from 'https-proxy-agent';

export class Observer {
  constructor(submissionsLimit) {
    this.submissionsLimit = submissionsLimit;
    this.redditInstance = null;
    this.proxyService = null;
  }

  initialize(proxyService, clientId, clientSecret, password, userAgent, username, turnOffProxies) {
    this.proxyService = proxyService;

    let requestOptions = {};
    if (!turnOffProxies) {
      const proxy = proxyService.getWorkingProxy();
      const proxyUrl = `http://${proxy.username}:${proxy.password}@${proxy.server}`;
      const agent = new HttpsProxyAgent(proxyUrl);
      requestOptions = { agent };
    }

    this.redditInstance = new Snoowrap({
      userAgent,
      clientId,
      clientSecret,
      username,
      password,
      requestOptions,
    });

    console.log(`Initialized observer with proxy setting - ${turnOffProxies}`);
  }

  async testConnection() {
    const user = await this.redditInstance.getMe();
    console.log(`Logged in as observer user - ${user.name}`);
  }

  async getSubreddit(subredditName, limit = this.submissionsLimit) {
    const subreddit = await this.redditInstance.getSubreddit(subredditName);
    const posts = await subreddit.getHot({ limit });
    return posts;
  }

  async closeConnection() {
    console.log("Connection closed");
  }

  async isShadowAccountBanned(accountName) {
    try {
      const user = await this.redditInstance.getUser(accountName).fetch();
      return false; 
    } catch (e) {
      return true; 
    }
  }
}
