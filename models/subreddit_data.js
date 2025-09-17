import { SubmissionData } from './models/submission_data.js';
import { createLogger } from './logger.js';

export class SubredditData {
  constructor(name) {
    this.logger = createLogger('redditBotLogger');
    this.name = name;
    this.submissions = [];
  }

  async fillSubmissionsData(redditInstance, submissionLimit) {
    this.logger.info(`Getting ${submissionLimit} hottest submissions from ${this.name}`);

    const subreddit = await redditInstance.getSubreddit(this.name);

    for await (const submission of subreddit.hot({ limit: submissionLimit })) {
      await submission.load(); 

      const comments = await submission.getComments();

      const commentsList = comments.list(); 

      const submissionData = new SubmissionData(
        submission.selftext,
        submission.id,
        submission.title,
        commentsList.length
      );

      await submissionData.populateCommentQueue(commentsList);

      this.submissions.push(submissionData);

      this.logger.info(`Added submission ${submissionData.id} "${submissionData.title}" with ${submissionData.commentsAmount} comments`);
    }
  }

  getHigherScoredSubmission() {
    if (this.submissions.length === 0) return null;

    return this.submissions.reduce((max, current) =>
      current.commentsAmount > max.commentsAmount ? current : max
    );
  }
}
