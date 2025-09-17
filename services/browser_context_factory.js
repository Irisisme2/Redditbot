import { GoLogin } from 'gologin';
import puppeteer from 'puppeteer-core';
import logger from './logger.js';

export default async function browserContextFactory(proxy, email, shouldUseProxies) {
  logger.info('🌐 Starting real browserContextFactory');

  const token = "qAZXSWEDCVFRTGB123";
  const username = "nanapawel98@gmail.com";

  const gologin = new GoLogin({
    token,
    username,
    // Opcjonalnie: jeśli masz ID profilu GoLogin:
    // profile_id: "PROFILE_ID_TUTAJ",
  });

  const { wsUrl } = await gologin.start();

  const browser = await puppeteer.connect({
    browserWSEndpoint: wsUrl,
  });

  const context = await browser.createIncognitoBrowserContext();

  // Podłącz proxy jeśli trzeba
  if (shouldUseProxies && proxy) {
    logger.info(`🌐 Using proxy: ${proxy}`);
  }

  return {
    pages: async () => {
      const page = await context.newPage();
      await page.setViewport({ width: 1280, height: 800 });
      return [page];
    },
    close: async () => {
      await context.close();
      await browser.disconnect();
      await gologin.stop();
      logger.info('🌐 Browser context closed');
    },
  };
}
