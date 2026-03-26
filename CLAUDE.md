# Project Context for Claude

## Overview

This is a **real-time translation call bridge** built with Twilio ConversationRelay. It enables seamless multilingual conversations between two participants by translating speech in real-time.

## Architecture

### Core Components

1. **server.js** - Main Fastify server
   - Handles incoming calls via Twilio webhook
   - Manages WebSocket connections for both participants
   - Orchestrates translation and intelligence services
   - Serves dashboard UI

2. **translation-bridge.js** - Translation layer
   - Uses OpenAI GPT-4 for translation
   - **Pure translation mode** - word-for-word translation, NO AI assistance
   - Maintains conversation history for context
   - Critical: Should NOT add greetings, suggestions, or act as assistant

3. **intelligence-manager.js** - Transcript management
   - Handles Twilio Intelligence Service webhook notifications
   - Fetches post-call transcripts via Intelligence API
   - Broadcasts transcripts to dashboard
   - Maps conversationSid to internal session IDs

4. **public/dashboard.html** - Real-time monitoring UI
   - Left panel: Participant settings
   - Middle panel: Live translation feed (real-time)
   - Right panel: Post-call transcripts from Intelligence Service

### Call Flow

```
1. Customer calls Twilio number
   ↓
2. server.js receives /incoming-call webhook
   ↓
3. Create ConversationRelay session for Participant 1 (customer)
   ↓
4. After 2 seconds, initiate outbound call to agent
   ↓
5. Create ConversationRelay session for Participant 2 (agent)
   ↓
6. Both sessions connected with intelligenceService parameter
   ↓
7. Real-time translation loop:
   - Customer speaks → Deepgram STT → GPT-4 translation → ElevenLabs TTS → Agent hears
   - Agent speaks → Deepgram STT → GPT-4 translation → ElevenLabs TTS → Customer hears
   ↓
8. Call ends → Intelligence Service processes
   ↓
9. Webhook fires → Fetch transcripts → Display in dashboard
```

## Key Technical Decisions

### Why Two ConversationRelay Sessions?

- Each participant gets their own session with separate language settings
- Enables independent transcript generation (one per participant)
- Each transcript includes: human speech + virtual agent translations

### Why POST-CALL Transcripts?

- Intelligence Service processes transcripts after call ends
- Higher quality with speaker separation
- Includes both human speech and virtual agent (TTS) utterances
- Webhook-based (not real-time events)

### Translation Strategy

- **Direct translation only** - no appointment scheduling, no AI assistance
- Translation-bridge maintains conversation history for context
- System prompt enforces literal word-for-word translation
- Preserves speaker's intent and tone

## Environment Variables

Required in `.env`:
- `OPENAI_API_KEY` - GPT-4 for translation
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` - Twilio credentials
- `TWILIO_PHONE_NUMBER` - Your Twilio number
- `ELEVENLABS_VOICE_ID` - Voice for TTS (format: `voice-id-turbo_v2_5-params`)
- `CUSTOMER_PHONE_NUMBER`, `AGENT_PHONE_NUMBER` - Participant phones
- `NGROK_URL` - Public webhook URL
- `INTELLIGENCE_SERVICE_SID` - Twilio Intelligence Service SID

## Important Implementation Notes

### ConversationRelay Configuration

Each session requires:
```javascript
{
  url: 'wss://your-domain/ws-participant1?sessionId=...',
  language: 'en-US',  // Full locale format
  ttsProvider: 'elevenlabs',
  voice: 'voice-id-turbo_v2_5-params',
  transcriptionProvider: 'deepgram',
  intelligenceService: 'GAxxxxx'  // Intelligence Service SID
}
```

### Session Management

- `sessions` Map stores: sessionId → { callSid, phone, language, connection, conversationHistory }
- `intelligenceManager` maps: conversationSid → { sessionId, participant, language }
- Dashboard clients tracked in `dashboardClients` Set

### WebSocket Message Types

**From ConversationRelay:**
- `prompt` - Contains `voicePrompt` with transcribed speech (for translation)
- `transcriptionCompleted` - Not currently used (webhook approach instead)

**To Dashboard:**
- `participant-update` - Participant settings changed
- `translation-message` - Real-time translation occurred
- `intelligence-transcript` - Post-call transcript from Intelligence Service

### Common Pitfalls

1. **Don't use `connection.socket`** - Use `connection` directly for WebSocket operations
2. **Language format** - Use full locale (e.g., `en-US`) not short code (e.g., `en`)
3. **CallSid vs ConversationSid** - Intelligence Service uses same ID as call
4. **Webhook timing** - Transcripts arrive 30s-2min after call ends
5. **Translation mode** - Must be pure translation, no AI assistance or suggestions

## File Locations

- Main server: `server.js`
- Translation logic: `translation-bridge.js`
- Intelligence/transcripts: `intelligence-manager.js`
- Dashboard UI: `public/dashboard.html`
- Configuration: `.env` (not in git)

## Testing

1. Start server: `node server.js`
2. Start ngrok: `ngrok http 3001 --domain=your-subdomain.ngrok.io`
3. Configure Twilio webhook: `https://your-domain/incoming-call`
4. Configure Intelligence webhook: `https://your-domain/intelligence-webhook`
5. Open dashboard: `http://localhost:3001/dashboard`
6. Make test call to Twilio number

## Supported Languages

30+ languages including: English, Spanish, French, Portuguese, Dutch, Hindi, Japanese, Korean, German, Italian, Polish, Russian, Turkish, and more.

Full list in `getLanguageCode()` function in server.js.

## Future Enhancements

- [ ] Real-time transcript display (currently post-call only)
- [ ] Multiple Intelligence Services (separate for each participant)
- [ ] Call recording and playback
- [ ] Analytics dashboard with sentiment analysis
- [ ] Support for more TTS providers
