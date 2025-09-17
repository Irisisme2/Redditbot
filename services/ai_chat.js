import OpenAI from "openai";

export class AIChat {
  constructor() {
    this.apiKey = process.env.AI_API_KEY;
    this.baseUrl = process.env.AI_BASE_URL;
    this.model = process.env.AI_MODEL;
    this.prompt = process.env.AI_PROMPT;

    this.client = new OpenAI({
      apiKey: this.apiKey,
      baseURL: this.baseUrl,
    });

    this.reset();
  }

  reset() {
    this.messages = [
      { role: "system", content: this.prompt }
    ];
  }

  setContext(submissionContent, commentContent) {
    this.reset();
    this.messages.push({
      role: "system",
      content: `Submission content:\n${submissionContent}`
    });
    this.messages.push({
      role: "user",
      content: `Comment to reply to:\n${commentContent}`
    });
  }

  async getResponse(instruction = "Write a reply to the above comment based on the post.") {
    const messages = [
      ...this.messages,
      { role: "user", content: instruction }
    ];

    const response = await this.client.chat.completions.create({
      model: this.model,
      messages,
      temperature: 1.3
    });

    return response.choices[0].message.content;
  }
}
