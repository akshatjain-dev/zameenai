# ZameenAi API

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set a MongoDB Atlas URI for the ZameenAi database.
3. Start the API with `npm run dev` or `npm start`.

The server validates required configuration at startup. It does not contain database credentials; keep them in the ignored `.env` file or the deployment environment. Management APIs are development-only until authentication is added and are disabled when `NODE_ENV=production`.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection URI for ZameenAi. |
| `PORT` | No | HTTP port; defaults to `5000`. |
| `NODE_ENV` | No | `development`, `test`, or `production`; defaults to `development`. |
| `CORS_ORIGINS` | Production | Comma-separated frontend origins. Development defaults to Vite on localhost port `5173`. |
| `TRUST_PROXY` | No | `false` by default; set a fixed hop count only when the API is behind known trusted proxies. |

## Endpoints

- `GET /` retains the original backend status response.
- `GET /api/health` returns service and MongoDB connection status without exposing connection details.
- See [docs/api.md](./docs/api.md) for management API routes, filters, request examples, response formats, and the development-only deployment guard.

Public customer endpoints include lead submission and explicitly published property search. Lead reads/writes (except submission), property management, and the broker workspace APIs are disabled in production until authentication is implemented. API requests use Helmet security headers, configured CORS, JSON body limits, and an in-memory rate limit. Configure proxy trust only to match the deployment topology. The in-memory limiter is per process; use a shared store if the API is horizontally scaled.

## Data models

- **Lead** retains the existing contact, budget, location, property preference, source, and status fields, with qualification details added.
- **Property** stores a unique reference code, asking price/currency, location, BHK, property type, and availability.
- **SiteVisit** references one Lead and one Property. Its `visitDate` and `visitTime` are interpreted in `timeZone` (default `Asia/Kolkata`).
- **Conversation** references a Lead and optionally a Property, with a channel, optional external conversation ID, and timestamped messages.
- **FollowUp** references a Lead and may separately reference a Conversation, Property, or SiteVisit.

Unique indexes apply to property reference codes and to provided conversation IDs within a channel. Lead phone numbers are deliberately non-unique because one person may make multiple enquiries. Other indexes support status, property search, visit schedules, and follow-up queues.

Run `npm test` to validate model fields, references, timestamps, and index definitions. These tests use in-memory Mongoose documents and do not insert records into MongoDB.

### AI Sales Engine

The AI routes are POST /api/ai/chat, /api/ai/qualify-lead, /api/ai/recommend-properties, /api/ai/book-site-visit, and /api/ai/handoff. The chat endpoint creates anonymous, token-owned conversations and returns the raw session token once; store it securely and send it with the conversation ID on later requests. Only its hash is stored in MongoDB. A phone number supplied by the customer links that session to a newly created or session-owned Lead; the engine never looks up a Lead by an unverified phone number.

With AI_PROVIDER=none (the default), message understanding and replies use deterministic English/Hindi/Hinglish rules. An optional provider adapter must be installed and configured server-side. It must export generateText({ systemPrompt, messages, model, apiKey, baseUrl, signal }) or createProvider(config) returning that interface. The adapter must honor signal. Provider output is used only for a constrained follow-up question; extraction, recommendations, booking decisions, and handoff state are controlled by server logic. If no adapter is configured, no external LLM calls are made. If an adapter fails or times out, the session gets a pending handoff record; no broker notification is claimed.

AI provider environment variables are backend-only: AI_PROVIDER, AI_PROVIDER_MODULE, AI_API_KEY, AI_MODEL, AI_BASE_URL, and AI_TIMEOUT_MS. The example defaults to AI_PROVIDER=none. No provider adapter or provider-specific API is bundled. Install an operator-selected adapter, set AI_PROVIDER and AI_PROVIDER_MODULE, and optionally configure its credential/model/endpoint in the server environment. Never put these values in VITE_* frontend variables.

AI endpoints are public customer flows and limited to 30 requests per IP in 15 minutes with an in-memory limiter. They do not provide channel delivery: requests are HTTP messages only. This phase does not connect WhatsApp, Kipps.AI, or a broker notification provider. Configure provider privacy and retention settings before sending customer content to it; direct contact details are redacted from provider conversation history.

Site visits created by AI are always stored as Requested; the reply is returned only after the existing site-visit service successfully creates the record. Broker confirmation remains pending. The Conversation schema adds optional AI context/session/handoff fields and permits an unlinked Lead for anonymous sessions; existing records and API-created conversations retain their prior behavior.
