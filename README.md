# Real-Time Translation Call Bridge

A Twilio-powered real-time translation system that enables seamless multilingual conversations between two participants using ConversationRelay, OpenAI GPT-4, and ElevenLabs TTS.

## Features

- **Real-Time Translation**: Instant translation between English, Spanish, and 30+ other languages
- **Pure Translation Mode**: Direct word-for-word translation without AI assistance
- **Dual Participant Support**: Separate ConversationRelay sessions for customer and agent
- **Live Dashboard**: Real-time monitoring with participant controls and translation feed
- **Conversational Intelligence**: Post-call transcript analysis with speaker separation
- **Voice Synthesis**: Natural-sounding speech with ElevenLabs Turbo v2.5
- **Webhook Integration**: Automated transcript retrieval via Intelligence Service

## Dashboard Preview

![Translation Dashboard](screenshots/dashboard-live.png)

The dashboard provides real-time monitoring with three main panels:

- **Left Panel**: Configure participant settings (phone numbers, language selection, TTS provider, voice ID)
- **Middle Panel**: Live translation feed showing real-time message flow with latency metrics
- **Right Panel**: Post-call transcripts from Intelligence Service with speaker separation (Human vs Virtual Agent)

## Architecture

```
Customer (Participant 1)          Agent (Participant 2)
       ↓                                  ↓
ConversationRelay 1              ConversationRelay 2
       ↓                                  ↓
  Deepgram STT                       Deepgram STT
       ↓                                  ↓
    ┌──────────────────────────────────────┐
    │    Translation Bridge (GPT-4)        │
    └──────────────────────────────────────┘
       ↓                                  ↓
  ElevenLabs TTS                     ElevenLabs TTS
       ↓                                  ↓
Translated Audio                   Translated Audio
```

## Tech Stack

- **Backend**: Node.js, Fastify
- **Translation**: OpenAI GPT-4
- **Voice**: Twilio ConversationRelay, Deepgram, ElevenLabs
- **Intelligence**: Twilio Conversational Intelligence Service
- **Frontend**: Vanilla JavaScript, WebSockets

## Setup

### Prerequisites

- Node.js 18+
- Twilio account with ConversationRelay enabled
- OpenAI API key
- ElevenLabs API key (voice ID)
- Ngrok or public URL for webhooks

### Installation

```bash
npm install
```

### Configuration

Create a `.env` file:

```env
# Server
PORT=3001

# OpenAI
OPENAI_API_KEY=your_openai_key

# ElevenLabs Voice
ELEVENLABS_VOICE_ID=your_voice_id

# Twilio
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=your_twilio_number

# Participants
CUSTOMER_PHONE_NUMBER=+1234567890
AGENT_PHONE_NUMBER=+1234567890

# Ngrok
NGROK_URL=https://your-subdomain.ngrok.io

# Conversational Intelligence
INTELLIGENCE_SERVICE_SID=your_service_sid
```

### Running

```bash
# Start the server
node server.js

# Start ngrok (separate terminal)
ngrok http 3001 --domain=your-subdomain.ngrok.io
```

### Twilio Configuration

1. **Configure Webhook**: Set incoming call webhook to `https://your-domain.ngrok.io/incoming-call`
2. **Intelligence Service**: Configure webhook URL `https://your-domain.ngrok.io/intelligence-webhook` for `transcript.completed` events

## Usage

### Making a Call

1. Customer calls your Twilio number
2. System automatically dials agent
3. Real-time translation begins
4. Monitor via dashboard at `http://localhost:3001/dashboard`

### Dashboard Features

- **Left Panel**: Participant settings (phone, language, voice)
- **Middle Panel**: Live translation feed
- **Right Panel**: Post-call transcripts from Intelligence Service

### Supported Languages

English, Spanish, French, Portuguese, Dutch, Hindi, Japanese, Korean, Indonesian, Thai, Vietnamese, Bulgarian, Czech, Danish, Finnish, German, Hungarian, Italian, Polish, Romanian, Russian, Swedish, Turkish, Ukrainian

## API Endpoints

- `GET /` - Health check
- `POST /incoming-call` - Twilio webhook for incoming calls
- `GET /ws-participant1` - WebSocket for customer session
- `GET /ws-participant2` - WebSocket for agent session
- `GET /dashboard-ws` - WebSocket for dashboard updates
- `POST /intelligence-webhook` - Intelligence Service webhook
- `GET /dashboard` - Dashboard UI
- `GET /api/config` - Current configuration

## Project Structure

```
├── server.js                    # Main server and routing
├── translation-bridge.js        # GPT-4 translation logic
├── intelligence-manager.js      # Transcript management
├── public/
│   └── dashboard.html          # Real-time dashboard
├── package.json
└── .env
```

## License

MIT

## Credits

Built with Twilio ConversationRelay, OpenAI GPT-4, and ElevenLabs.
