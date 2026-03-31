# Real-Time Translation Call Bridge 🌐

**A lightweight demo application** showcasing real-time translation between two participants using Twilio ConversationRelay, OpenAI GPT-4o-mini, and ElevenLabs TTS.

Perfect for demonstrating multilingual customer service, medical interpretation, or any scenario requiring instant language translation over phone calls.

---

## 📸 Dashboard Preview

![Translation Dashboard](screenshots/dashboard-live.png)

**Three-panel dashboard:**
- **Left**: Configure participant settings (phone, language, voice)
- **Middle**: Live translation feed with latency metrics
- **Right**: Post-call transcripts with speaker separation

---

## ✨ Features

- ⚡ **Real-time translation** between 30+ languages
- 🎯 **Pure translation mode** - word-for-word, no AI assistance
- 🎙️ **Natural TTS** with ElevenLabs voices
- 📊 **Live monitoring** dashboard with WebSocket updates
- 📝 **Post-call transcripts** via Twilio Intelligence Service
- 🔄 **Dual sessions** - separate ConversationRelay for each participant

---

## 🚀 Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Create a `.env` file:

```env
# Twilio
TWILIO_ACCOUNT_SID=ACxxxxx
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=+18667052903
INTELLIGENCE_SERVICE_SID=GAxxxxx

# Participants
CUSTOMER_PHONE_NUMBER=+15556667584
AGENT_PHONE_NUMBER=+14128991883

# OpenAI (for translation)
OPENAI_API_KEY=sk-xxxxx

# ElevenLabs (for TTS)
ELEVENLABS_VOICE_ID=your-voice-id-turbo_v2_5

# Public URL (ngrok)
NGROK_URL=https://your-subdomain.ngrok.io
```

### 3. Start the Server

```bash
node server.js
```

### 4. Start ngrok

```bash
ngrok http 3001 --domain=your-subdomain.ngrok.io
```

### 5. Configure Twilio Webhook

In [Twilio Console](https://console.twilio.com/us1/develop/phone-numbers/manage/incoming), set your phone number's webhook:

```
Voice Webhook: https://your-subdomain.ngrok.io/incoming-call
Method: POST
```

### 6. Test It!

1. Open dashboard: `http://localhost:3001/dashboard`
2. Call your Twilio number from the customer phone
3. Agent phone rings automatically
4. Speak in your language - hear instant translation!

---

## 🏗️ Architecture

```
Customer (English)                    Agent (Spanish)
       ↓                                    ↓
ConversationRelay                    ConversationRelay
       ↓                                    ↓
  Deepgram STT                         Deepgram STT
       ↓                                    ↓
    ┌────────────────────────────────────────┐
    │   Translation Bridge (GPT-4o-mini)     │
    └────────────────────────────────────────┘
       ↓                                    ↓
  ElevenLabs TTS                       ElevenLabs TTS
       ↓                                    ↓
"Hola, buenos días"                "Hello, good morning"
```

---

## 🌍 Supported Languages

English, Spanish, French, Portuguese, Dutch, Hindi, Japanese, Korean, Indonesian, Thai, Vietnamese, Bulgarian, Czech, Danish, Finnish, German, Hungarian, Italian, Polish, Romanian, Russian, Swedish, Turkish, Ukrainian, and more.

---

## 📁 Project Structure

```
├── server.js                    # Main Fastify server
├── translation-bridge.js        # GPT-4o-mini translation
├── intelligence-manager.js      # Transcript management
├── public/
│   └── dashboard.html          # Real-time dashboard UI
├── package.json
└── .env                        # Configuration (not in git)
```

---

## 🔧 Tech Stack

- **Backend**: Node.js, Fastify, WebSockets
- **Translation**: OpenAI GPT-4o-mini
- **Voice**: Twilio ConversationRelay, Deepgram STT, ElevenLabs TTS
- **Intelligence**: Twilio Conversational Intelligence Service

---

## 📝 Notes

- This is a **demo application** for showcasing translation capabilities
- Uses `gpt-4o-mini` for fast, cost-effective translation
- Participant phone numbers configured in `.env` file
- Intelligence Service provides post-call transcripts
- Dashboard updates in real-time via WebSockets

---

## 📄 License

MIT

---

## 🙏 Credits

Built with [Twilio ConversationRelay](https://www.twilio.com/docs/voice/conversationrelay), [OpenAI GPT-4o-mini](https://platform.openai.com/docs/models), and [ElevenLabs](https://elevenlabs.io/).
