const OpenAI = require('openai');

class TranslationBridge {
  constructor(openaiApiKey) {
    this.openai = new OpenAI({ apiKey: openaiApiKey });
  }

  buildSystemPrompt(sourceLang, targetLang) {
    return `You are a professional real-time translator.

Your task: Translate the exact words spoken from ${sourceLang} to ${targetLang}.

CRITICAL RULES:
- Translate ONLY what was actually said
- Do NOT add greetings, names, or extra context
- Do NOT generate responses or suggestions
- Do NOT act as an assistant
- Translate word-for-word as literally as possible
- Preserve the original speaker's tone and intent
- Keep medical terminology accurate

Input will be transcribed speech (may contain errors). Translate it literally.`;
  }

  async translateAndProcess(text, sourceLang, targetLang, conversationHistory) {
    const systemPrompt = this.buildSystemPrompt(sourceLang, targetLang);

    const messages = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory,
      { role: 'user', content: text }
    ];

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',  // Faster model than gpt-4
        messages: messages
      });

      const translatedText = response.choices[0].message.content;

      return {
        translatedText: translatedText,
        toolCalls: null,
        toolResults: null
      };
    } catch (error) {
      console.error('Translation error:', error);
      throw error;
    }
  }

}

module.exports = TranslationBridge;
