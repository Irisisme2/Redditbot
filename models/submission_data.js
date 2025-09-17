import { createLogger } from './logger.js';

class AsyncQueue {
  constructor() {
    this._queue = [];
    this._resolvers = [];
  }

  enqueue(item) {
    if (this._resolvers.length > 0) {
      const resolve = this._resolvers.shift();
      resolve(item);
    } else {
      this._queue.push(item);
    }
  }

  dequeue() {
    return new Promise(resolve => {
      if (this._queue.length > 0) {
        const item = this._queue.shift();
        resolve(item);
      } else {
        this._resolvers.push(resolve);
      }
    });
  }

  isEmpty() {
    return this._queue.length === 0;
  }
}

export class SubmissionData {
  constructor(content, submissionId, submissionTitle, commentsAmount) {
    this.logger = createLogger('redditBotLogger');
    this.id = submissionId;
    this.title = submissionTitle;
    this.content = content;
    this.commentsAmount = commentsAmount;
    this.commentsQueue = new AsyncQueue();
  }

  async populateCommentQueue(comments) {
    for (const comment of comments) {
      this.commentsQueue.enqueue([comment.id, comment.body]);
    }
    this.logger.info(`Filled comments data for submission ${this.id}`);
  }

  async getNextComment() {
    if (this.commentsQueue.isEmpty()) {
      this.logger.info(`No more comments to reply in submission ${this.id}, returned null`);
      return null;
    }
    return await this.commentsQueue.dequeue();
  }
}
