require('dotenv').config();
const fastify = require('fastify')({ logger: true });
const fastifyWebSocket = require('@fastify/websocket');
const fastifyStatic = require('@fastify/static');
const fastifyFormbody = require('@fastify/formbody');
const fastifyCors = require('@fastify/cors');
const twilio = require('twilio');
const path = require('path');
const chalk = require('chalk');

const TranslationBridge = require('./translation-bridge');
const IntelligenceManager = require('./intelligence-manager');

const PORT = process.env.PORT || 3001;
const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

const translationBridge = new TranslationBridge(process.env.OPENAI_API_KEY);
const intelligenceManager = new IntelligenceManager(twilioClient);

const sessions = new Map();
const dashboardClients = new Set();

// Global participant settings
const participantSettings = {
  participant1: {
    phone: process.env.CUSTOMER_PHONE_NUMBER || '',
    language: 'en-US',
    ttsProvider: 'elevenlabs',
    voice: process.env.ELEVENLABS_VOICE_ID || ''
  },
  participant2: {
    phone: process.env.AGENT_PHONE_NUMBER || '',
    language: 'es-US',
    ttsProvider: 'elevenlabs',
    voice: process.env.ELEVENLABS_VOICE_ID || ''
  }
};

fastify.register(fastifyCors, {
  origin: true
});

fastify.register(fastifyFormbody);
fastify.register(fastifyWebSocket);
fastify.register(fastifyStatic, {
  root: path.join(__dirname, 'public'),
  prefix: '/'
});

function broadcastToDashboard(event, data) {
  const message = JSON.stringify({ event, data });
  dashboardClients.forEach(client => {
    if (client.readyState === 1) {
      client.send(message);
    }
  });
}

function generateSessionId(type) {
  return `${type}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function getLanguageCode(lang) {
  // If already in full format (e.g., "en-US"), return as-is
  if (lang && lang.includes('-')) {
    return lang;
  }

  // Legacy short code mapping (for backward compatibility)
  const languageMap = {
    'en': 'en-US',
    'es': 'es-US',
    'fr': 'fr-FR',
    'pt': 'pt-BR',
    'nl': 'nl-NL',
    'hi': 'hi-IN',
    'ja': 'ja-JP',
    'ko': 'ko-KR',
    'id': 'id-ID',
    'th': 'th-TH',
    'vi': 'vi-VN',
    'bg': 'bg-BG',
    'cs': 'cs-CZ',
    'da': 'da-DK',
    'fi': 'fi-FI',
    'de': 'de-DE',
    'hu': 'hu-HU',
    'it': 'it-IT',
    'pl': 'pl-PL',
    'ro': 'ro-RO',
    'ru': 'ru-RU',
    'sv': 'sv-SE',
    'tr': 'tr-TR',
    'uk': 'uk-UA'
  };

  return languageMap[lang] || 'en-US';
}

fastify.post('/incoming-call', async (request, reply) => {
  const callerPhone = request.body.From;
  const callSid = request.body.CallSid;

  console.log(chalk.blue(`[INCOMING CALL] From: ${callerPhone}, CallSid: ${callSid}`));

  const language = participantSettings.participant1.language;

  const sessionId = generateSessionId('participant1');

  sessions.set(sessionId, {
    sessionId,
    type: 'participant1',
    callSid,
    phone: callerPhone,
    language,
    linkedSessionId: null,
    connection: null,
    conversationHistory: [],
    startTime: Date.now()
  });

  const VoiceResponse = twilio.twiml.VoiceResponse;
  const response = new VoiceResponse();

  // Always connect customer to ConversationRelay immediately
  const connect = response.connect();
  connect.conversationRelay({
    url: `wss://${process.env.NGROK_URL.replace('https://', '')}/ws-participant1?sessionId=${sessionId}`,
    language: getLanguageCode(language),
    ttsProvider: participantSettings.participant1.ttsProvider,
    voice: participantSettings.participant1.voice,
    transcriptionProvider: 'deepgram',
    intelligenceService: process.env.INTELLIGENCE_SERVICE_SID
  });

  reply.type('text/xml');
  return reply.send(response.toString());
});

fastify.register(async function (fastify) {
  fastify.get('/ws-participant1', { websocket: true }, (connection, req) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const sessionId = url.searchParams.get('sessionId');

    if (!sessionId || !sessions.has(sessionId)) {
      console.error(chalk.red('[WS-PARTICIPANT1] Invalid session'));
      connection.close();
      return;
    }

    const session = sessions.get(sessionId);
    session.connection = connection;

    console.log(chalk.green(`[WS-PARTICIPANT1] Connected: ${sessionId}`));

    // Register with intelligence manager
    intelligenceManager.registerSession(
      session.callSid,
      sessionId,
      1,
      session.language
    );

    broadcastToDashboard('participant-update', {
      participant: 1,
      phone: session.phone,
      name: 'Customer',
      language: session.language,
      ttsProvider: participantSettings.participant1.ttsProvider,
      voice: participantSettings.participant1.voice
    });

    setTimeout(async () => {
      const agentSessionId = await initiateDirectCall(sessionId);
      session.linkedSessionId = agentSessionId;
      console.log(chalk.cyan(`[SESSION LINK] Participant1 ${sessionId} <-> Participant2 ${agentSessionId}`));
    }, 2000);

    connection.on('message', async (messageBuffer) => {
      try {
        const message = JSON.parse(messageBuffer.toString());

        if (message.type === 'prompt' && message.voicePrompt) {
          const userText = message.voicePrompt;
          console.log(chalk.yellow(`[PARTICIPANT1 →] ${userText}`));

          broadcastToDashboard('translation-message', {
            type: 'user',
            participant: 1,
            text: userText,
            originalLanguage: session.language,
            timestamp: Date.now()
          });

          if (session.linkedSessionId && sessions.has(session.linkedSessionId)) {
            const linkedSession = sessions.get(session.linkedSessionId);

            const startTime = Date.now();
            const result = await translationBridge.translateAndProcess(
              userText,
              session.language,
              linkedSession.language,
              session.conversationHistory
            );
            const latency = Date.now() - startTime;

            session.conversationHistory.push({ role: 'user', content: userText });
            session.conversationHistory.push({ role: 'assistant', content: result.translatedText });

            console.log(chalk.magenta(`[LLM TRANSLATION] ${result.translatedText} (${latency}ms)`));

            broadcastToDashboard('translation-message', {
              type: 'llm',
              participant: 2, // Translation goes TO participant 2 (agent)
              text: result.translatedText,
              originalLanguage: session.language,
              targetLanguage: linkedSession.language,
              latency,
              timestamp: Date.now()
            });

            if (linkedSession.connection && linkedSession.connection.readyState === 1) {
              linkedSession.connection.send(JSON.stringify({
                type: 'text',
                token: result.translatedText,
                last: true
              }));
            }
          }
        }
      } catch (error) {
        console.error(chalk.red('[PARTICIPANT1 ERROR]'), error);
      }
    });

    connection.on('close', () => {
      console.log(chalk.red(`[WS-PARTICIPANT1] Disconnected: ${sessionId}`));
      if (session.linkedSessionId && sessions.has(session.linkedSessionId)) {
        const linkedSession = sessions.get(session.linkedSessionId);
        if (linkedSession.connection && linkedSession.connection.readyState === 1) {
          linkedSession.connection.close();
        }
      }
      sessions.delete(sessionId);
    });
  });

  fastify.get('/ws-participant2', { websocket: true }, (connection, req) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const sessionId = url.searchParams.get('sessionId');

    if (!sessionId || !sessions.has(sessionId)) {
      console.error(chalk.red('[WS-PARTICIPANT2] Invalid session'));
      connection.close();
      return;
    }

    const session = sessions.get(sessionId);
    session.connection = connection;

    console.log(chalk.green(`[WS-PARTICIPANT2] Connected: ${sessionId}`));

    // Register with intelligence manager
    intelligenceManager.registerSession(
      session.callSid,
      sessionId,
      2,
      session.language
    );

    broadcastToDashboard('participant-update', {
      participant: 2,
      phone: session.phone || participantSettings.participant2.phone,
      name: 'Agent',
      language: session.language,
      ttsProvider: participantSettings.participant2.ttsProvider,
      voice: participantSettings.participant2.voice
    });

    connection.on('message', async (messageBuffer) => {
      try {
        const message = JSON.parse(messageBuffer.toString());

        if (message.type === 'prompt' && message.voicePrompt) {
          const userText = message.voicePrompt;
          console.log(chalk.yellow(`[PARTICIPANT2 →] ${userText}`));

          broadcastToDashboard('translation-message', {
            type: 'agent',
            participant: 2,
            text: userText,
            originalLanguage: session.language,
            timestamp: Date.now()
          });

          if (session.linkedSessionId && sessions.has(session.linkedSessionId)) {
            const linkedSession = sessions.get(session.linkedSessionId);

            const startTime = Date.now();
            const result = await translationBridge.translateAndProcess(
              userText,
              session.language,
              linkedSession.language,
              linkedSession.conversationHistory
            );
            const latency = Date.now() - startTime;

            linkedSession.conversationHistory.push({ role: 'user', content: userText });
            linkedSession.conversationHistory.push({ role: 'assistant', content: result.translatedText });

            console.log(chalk.magenta(`[LLM TRANSLATION] ${result.translatedText} (${latency}ms)`));

            broadcastToDashboard('translation-message', {
              type: 'llm',
              participant: 1, // Translation goes TO participant 1 (customer)
              text: result.translatedText,
              originalLanguage: session.language,
              targetLanguage: linkedSession.language,
              latency,
              timestamp: Date.now()
            });

            if (linkedSession.connection && linkedSession.connection.readyState === 1) {
              linkedSession.connection.send(JSON.stringify({
                type: 'text',
                token: result.translatedText,
                last: true
              }));
            }
          }
        }
      } catch (error) {
        console.error(chalk.red('[PARTICIPANT2 ERROR]'), error);
      }
    });

    connection.on('close', () => {
      console.log(chalk.red(`[WS-PARTICIPANT2] Disconnected: ${sessionId}`));
      if (session.linkedSessionId && sessions.has(session.linkedSessionId)) {
        const linkedSession = sessions.get(session.linkedSessionId);
        if (linkedSession.connection && linkedSession.connection.readyState === 1) {
          linkedSession.connection.close();
        }
      }
      sessions.delete(sessionId);
    });
  });

  fastify.get('/dashboard-ws', { websocket: true }, (connection, req) => {
    console.log(chalk.green('[DASHBOARD] Client connected'));
    dashboardClients.add(connection);

    connection.on('message', async (messageBuffer) => {
      try {
        const message = JSON.parse(messageBuffer.toString());

        if (message.action === 'change-language') {
          const { participant, newLanguage } = message;

          for (const [sessionId, session] of sessions.entries()) {
            if ((participant === 1 && session.type === 'participant1') ||
                (participant === 2 && session.type === 'participant2')) {

              session.language = newLanguage;

              if (session.connection && session.connection.readyState === 1) {
                session.connection.send(JSON.stringify({
                  type: 'switch_language',
                  parameters: {
                    language: getLanguageCode(newLanguage)
                  }
                }));

                console.log(chalk.cyan(`[LANGUAGE CHANGE] Participant ${participant} → ${newLanguage}`));
              }

              const settingsKey = participant === 1 ? 'participant1' : 'participant2';
              broadcastToDashboard('participant-update', {
                participant,
                phone: session.phone || participantSettings[settingsKey].phone,
                name: participant === 2 ? 'Agent' : 'Customer',
                language: newLanguage,
                ttsProvider: participantSettings[settingsKey].ttsProvider,
                voice: participantSettings[settingsKey].voice
              });

              break;
            }
          }
        } else if (message.action === 'update-participant-settings') {
          const { participant, phone, language, voice } = message;

          // Update global settings
          const settingsKey = participant === 1 ? 'participant1' : 'participant2';
          participantSettings[settingsKey] = {
            phone: phone || participantSettings[settingsKey].phone,
            language: language || participantSettings[settingsKey].language,
            ttsProvider: 'elevenlabs',
            voice: voice || participantSettings[settingsKey].voice
          };

          // Update .env file
          const fs = require('fs');
          const envPath = path.join(__dirname, '.env');
          let envContent = fs.readFileSync(envPath, 'utf8');

          // Update phone number
          if (phone) {
            const phoneVar = participant === 1 ? 'CUSTOMER_PHONE_NUMBER' : 'AGENT_PHONE_NUMBER';
            if (envContent.includes(`${phoneVar}=`)) {
              envContent = envContent.replace(new RegExp(`${phoneVar}=.*`, 'g'), `${phoneVar}=${phone}`);
            } else {
              envContent += `\n${phoneVar}=${phone}\n`;
            }
          }

          // Update voice ID if provided
          if (voice) {
            if (envContent.includes('ELEVENLABS_VOICE_ID=')) {
              envContent = envContent.replace(/ELEVENLABS_VOICE_ID=.*/g, `ELEVENLABS_VOICE_ID=${voice}`);
            } else {
              envContent += `\nELEVENLABS_VOICE_ID=${voice}\n`;
            }
          }

          fs.writeFileSync(envPath, envContent, 'utf8');

          // Update process.env
          if (phone) {
            const phoneVar = participant === 1 ? 'CUSTOMER_PHONE_NUMBER' : 'AGENT_PHONE_NUMBER';
            process.env[phoneVar] = phone;
          }
          if (voice) {
            process.env.ELEVENLABS_VOICE_ID = voice;
          }

          console.log(chalk.magenta(`[SETTINGS UPDATE] Participant ${participant} settings saved to .env`));
        }
      } catch (error) {
        console.error(chalk.red('[DASHBOARD ERROR]'), error);
      }
    });

    connection.on('close', () => {
      console.log(chalk.red('[DASHBOARD] Client disconnected'));
      dashboardClients.delete(connection);
    });
  });
});

async function initiateDirectCall(participant1SessionId) {
  const agentSessionId = generateSessionId('participant2');

  sessions.set(agentSessionId, {
    sessionId: agentSessionId,
    type: 'participant2',
    callSid: null,
    phone: null,
    language: participantSettings.participant2.language,
    linkedSessionId: participant1SessionId,
    connection: null,
    conversationHistory: [],
    startTime: Date.now()
  });

  try {
    const agentPhone = participantSettings.participant2.phone || process.env.AGENT_PHONE_NUMBER;

    if (!agentPhone) {
      throw new Error('AGENT_PHONE_NUMBER is required in .env file');
    }

    const call = await twilioClient.calls.create({
      to: agentPhone,
      from: process.env.TWILIO_PHONE_NUMBER,
      twiml: `
        <Response>
          <Connect>
            <ConversationRelay
              url="wss://${process.env.NGROK_URL.replace('https://', '')}/ws-participant2?sessionId=${agentSessionId}"
              language="${getLanguageCode(participantSettings.participant2.language)}"
              ttsProvider="${participantSettings.participant2.ttsProvider}"
              voice="${participantSettings.participant2.voice}"
              transcriptionProvider="deepgram"
              intelligenceService="${process.env.INTELLIGENCE_SERVICE_SID}"
            />
          </Connect>
        </Response>
      `
    });

    const session = sessions.get(agentSessionId);
    session.callSid = call.sid;
    session.phone = agentPhone;

    console.log(chalk.green(`[DIRECT CALL] Initiated to ${agentPhone}: ${call.sid}`));

    return agentSessionId;
  } catch (error) {
    console.error(chalk.red('[DIRECT CALL ERROR]'), error);
    sessions.delete(agentSessionId);
    throw error;
  }
}

fastify.get('/dashboard', (request, reply) => {
  reply.sendFile('dashboard.html');
});

fastify.get('/demo-script', (request, reply) => {
  reply.sendFile('demo-script.html');
});

fastify.get('/api/config', (request, reply) => {
  reply.send({
    customerPhone: participantSettings.participant1.phone,
    agentPhone: participantSettings.participant2.phone,
    customerLanguage: participantSettings.participant1.language,
    agentLanguage: participantSettings.participant2.language,
    voiceId: participantSettings.participant1.voice
  });
});

fastify.get('/', (request, reply) => {
  reply.send({ status: 'ok', message: 'Translation Demo Server' });
});

fastify.post('/intelligence-webhook', async (request, reply) => {
  try {
    const webhookData = request.body;

    console.log(chalk.blue('[INTELLIGENCE WEBHOOK]'), JSON.stringify(webhookData));

    // Handle webhook and fetch transcript
    const result = await intelligenceManager.handleWebhook(webhookData);

    if (result) {
      // Broadcast to dashboard
      intelligenceManager.broadcastTranscript(
        result.session,
        result.transcript,
        dashboardClients
      );

      console.log(chalk.green(`[INTELLIGENCE] Transcript fetched and broadcast for conversation ${webhookData.ConversationSid || webhookData.conversationSid}`));
    }

    reply.send({ status: 'ok' });
  } catch (error) {
    console.error(chalk.red('[INTELLIGENCE WEBHOOK ERROR]'), error);
    reply.status(500).send({ error: error.message });
  }
});

const start = async () => {
  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(chalk.green.bold(`\n🚀 Server running on http://localhost:${PORT}`));
    console.log(chalk.cyan(`📊 Dashboard: http://localhost:${PORT}/dashboard`));
    console.log(chalk.yellow(`📞 Twilio Webhook: ${process.env.NGROK_URL}/incoming-call`));
    console.log(chalk.magenta(`🔀 Agent Phone: ${process.env.AGENT_PHONE_NUMBER || 'Not configured'}`));
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
