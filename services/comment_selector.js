import fs from 'fs';
import path from 'path';

class CommentSelector {
  constructor(filePath = 'comments.txt', shuffle = true, logger = console) {
    this.logger = logger;
    this.filePath = filePath;
    this.shuffle = shuffle;
    this.index = 0;
    this.comments = [];

    if (!fs.existsSync(this.filePath)) {
      this.logger.warn(`Comment file ${this.filePath} not found.`);
      return;
    }

    try {
      const data = fs.readFileSync(this.filePath, { encoding: 'utf-8' });
      this.comments = data
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0);

      if (this.comments.length === 0) {
        this.logger.warn('No comments loaded from file.');
      }

      if (this.shuffle) {
        this._shuffleComments();
      }

      this.logger.info(`Loaded ${this.comments.length} comments from ${this.filePath}`);
    } catch (e) {
      this.logger.error(`Failed to load comments from ${this.filePath}: ${e.message}`);
    }
  }

  _shuffleComments() {
    for (let i = this.comments.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.comments[i], this.comments[j]] = [this.comments[j], this.comments[i]];
    }
  }

  getNext() {
    if (this.comments.length === 0) {
      return null;
    }

    if (this.index >= this.comments.length) {
      this.index = 0;
      if (this.shuffle) {
        this._shuffleComments();
      }
    }

    const comment = this.comments[this.index];
    this.index++;
    return comment;
  }
}

export default CommentSelector;
