import fs from 'fs/promises';
import path from 'path';
import RedditAccount from '../models/reddit_account.js'; 
import logger from './logger.js';

export class AccountsManager {
  constructor() {
    this.logger = logger('redditBotLogger');
    this.accountsDirectory = 'accounts';
    this.accounts = [];
    this.logger.info('Initialized accounts manager');
  }

  async removeAccount(account) {
    const index = this.accounts.indexOf(account);
    if (index !== -1) {
      this.accounts.splice(index, 1);
      await account.closeSession();
      this.logger.info(`Removed account: ${account.name}`);
    }
  }

  async loadAccounts(proxyService, browserContextFactory, shouldUseProxies) {
    try {
      try {
        await fs.access(this.accountsDirectory);
      } catch {
        this.logger.warn(`Directory ${this.accountsDirectory} does not exist`);
        return;
      }

      const files = await fs.readdir(this.accountsDirectory);

      for (const filename of files) {
        if (filename.endsWith('.json')) {
          const filePath = path.join(this.accountsDirectory, filename);
          try {
            const fileContent = await fs.readFile(filePath, 'utf8');
            const fileJson = JSON.parse(fileContent);

            const account = await RedditAccount.loadAccountFromFile(
              browserContextFactory,
              proxyService,
              fileJson,
              shouldUseProxies
            );
            this.accounts.push(account);
            this.logger.info(`Loaded account: ${account.name}`);
          } catch (err) {
            this.logger.error(`Error loading account from ${filename}: ${err.message}`);
          }
        }
      }
    } catch (err) {
      this.logger.error(`Error loading accounts: ${err.message}`);
    } finally {
      this.logger.info(`Loaded ${this.accounts.length} accounts`);
    }
  }

  async closeAllAccounts() {
    for (const account of this.accounts) {
      if (account.sessionOpened) {
        await account.closeSession();
      }
    }
  }
}
