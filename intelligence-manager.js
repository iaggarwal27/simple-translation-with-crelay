const chalk = require('chalk');

class IntelligenceManager {
  constructor(twilioClient) {
    this.twilioClient = twilioClient;
    this.sessionMap = new Map(); // conversationSid -> { sessionId, participant, language }
  }

  // Store session metadata when call starts
  registerSession(conversationSid, sessionId, participant, language) {
    this.sessionMap.set(conversationSid, {
      sessionId,
      participant,
      language,
      timestamp: Date.now()
    });

    console.log(chalk.cyan(`[INTELLIGENCE] Registered session: ${conversationSid} -> P${participant} (${language})`));
  }

  // Handle webhook notification
  async handleWebhook(webhookData) {
    const conversationSid = webhookData.ConversationSid || webhookData.conversationSid;
    const status = webhookData.Status || webhookData.status;

    if (status !== 'completed') {
      console.log(chalk.yellow(`[INTELLIGENCE] Ignoring webhook with status: ${status}`));
      return;
    }

    const session = this.sessionMap.get(conversationSid);
    if (!session) {
      console.log(chalk.yellow(`[INTELLIGENCE] No session found for conversation: ${conversationSid}`));
      return;
    }

    try {
      // Fetch transcript from Twilio API
      const transcript = await this.fetchTranscript(conversationSid);

      console.log(chalk.green(`[INTELLIGENCE] Transcript fetched for P${session.participant}: ${transcript.length} sentences`));

      return {
        session,
        transcript
      };
    } catch (error) {
      console.error(chalk.red('[INTELLIGENCE] Error fetching transcript:'), error.message);
      throw error;
    }
  }

  // Fetch transcript from Twilio Intelligence API
  async fetchTranscript(conversationSid) {
    try {
      // Use Twilio API to get transcript
      // https://www.twilio.com/docs/voice/intelligence/api
      const transcript = await this.twilioClient
        .intelligence.v2
        .transcripts(conversationSid)
        .fetch();

      console.log(chalk.cyan(`[INTELLIGENCE] Full transcript structure:`), JSON.stringify(transcript, null, 2));

      // Extract all sentences (includes both human and virtual agent)
      const sentences = transcript.sentences || [];

      console.log(chalk.cyan(`[INTELLIGENCE] Total sentences: ${sentences.length}`));

      // Log each sentence to see what we have
      sentences.forEach((sentence, idx) => {
        console.log(chalk.gray(`  [${idx}] Channel: ${sentence.channel}, Text: "${sentence.text}"`));
      });

      return sentences;
    } catch (error) {
      console.error(chalk.red(`[INTELLIGENCE] API error for ${conversationSid}:`), error.message);
      throw error;
    }
  }

  // Broadcast transcript to dashboard
  broadcastTranscript(session, transcript, dashboardClients) {
    const message = JSON.stringify({
      event: 'intelligence-transcript',
      data: {
        participant: session.participant,
        language: session.language,
        transcript: transcript
      }
    });

    let broadcastCount = 0;
    dashboardClients.forEach(client => {
      if (client.readyState === 1) {
        client.send(message);
        broadcastCount++;
      }
    });

    console.log(chalk.magenta(`[INTELLIGENCE] Broadcast to ${broadcastCount} dashboard client(s)`));
  }

  // Clean up old sessions (prevent memory leak)
  cleanup() {
    const now = Date.now();
    const MAX_AGE = 24 * 60 * 60 * 1000; // 24 hours

    let cleanedCount = 0;
    for (const [conversationSid, session] of this.sessionMap.entries()) {
      if (now - session.timestamp > MAX_AGE) {
        this.sessionMap.delete(conversationSid);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.log(chalk.gray(`[INTELLIGENCE] Cleaned up ${cleanedCount} old session(s)`));
    }
  }
}

module.exports = IntelligenceManager;
