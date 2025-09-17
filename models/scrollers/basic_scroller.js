class Scroller {
  /**
  @param {import('puppeteer').Page} page


  /**
   * @returns {Promise<number>}
   */
  async getMaxScroll() {
    return await this.page.evaluate(() => {
      return document.documentElement.scrollHeight - document.documentElement.clientHeight;
    });
  }

  /**
   * @returns {Promise<number>}
   */
  async getCurrentScroll() {
    return await this.page.evaluate(() => window.scrollY);
  }

  /**
   * @returns {Promise<void>}
   */
  async scrollRotation() {
    await this.page.mouse.wheel({ deltaX: 0, deltaY: this.SCROLL_UNITS_PER_ROTATION });
  }
}

module.exports = Scroller;
