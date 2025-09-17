const VariedScroller = require('./varied_scroller');
const { randomInt, randomFloat } = require('./utils'); 

class PageReader extends VariedScroller {
  /**
   * @param {import('puppeteer').Page} page
   * @param {object} options
   * @param {number} options.scrollPause 
   * @param {number} options.scrollPauseSd 
   * @param {number} options.detourChance 
   */
  constructor(page, options = {}) {
    super(page);
    this.scrollPause = options.scrollPause 
    this.scrollPauseSd = options.scrollPauseSd || 625;
    this.detourChance = options.detourChance || 0;
  }

  async takeDetour() {

  }

  async scrollToBottom() {
    while (await this._shouldContinueScrolling()) {
      await super.scroll();
      await this.randomDelay(this.scrollPause, this.scrollPauseSd);

      if (Math.random() < this.detourChance) {
        await this.takeDetour();
      }
    }
  }

  async _shouldContinueScrolling() {
    const current = await this.getCurrentScroll();
    const maxScroll = await this.getMaxScroll();
    return current < maxScroll;
  }

  async getCurrentScroll() {
    return await this.page.evaluate(() => window.scrollY || window.pageYOffset);
  }

  async getMaxScroll() {
    return await this.page.evaluate(() => document.body.scrollHeight - window.innerHeight);
  }

  async randomDelay(mean, sigma) {
    const delay = Math.max(0, this.normalRandom(mean, sigma));
    return new Promise(resolve => setTimeout(resolve, delay));
  }

  normalRandom(mean, sigma) {
    let u = 0, v = 0;
    while(u === 0) u = Math.random();
    while(v === 0) v = Math.random();
    let num = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    return mean + sigma * num;
  }
}

module.exports = PageReader;
