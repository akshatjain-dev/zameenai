# ZameenAi REST API

Base URL for local development: `http://localhost:5000`.

All API responses use JSON. Successful item responses use `{ "success": true, "data": ... }`; successful lists add `meta.pagination` with `page`, `limit`, `total`, and `pages`. Errors use `{ "success": false, "error": { "code": ..., "message": ..., "details": [...] } }` where field details apply.

## Access and safety

There is no general user authentication. Public property browsing is read-only. Direct `POST /api/leads` and all lead management routes are development-only: when `NODE_ENV=production`, they return `503 API_DISABLED`. Customer lead submissions must use a server-side integration route protected by `LEAD_INTEGRATION_API_KEY`; never put this key in browser code. Site visits, conversations, follow-ups, and dashboard endpoints remain development-only where noted. Set `NODE_ENV=production` in every public deployment. The health endpoint remains available. No route calls Kipps.AI or a WhatsApp provider.

Requests must send JSON for write operations. The API rejects unknown body/query fields, enforces a 1 MB JSON limit, and paginates lists with defaults `page=1`, `limit=20` and a maximum `limit=100`. IDs must be 24-character MongoDB ObjectIds. No route accepts raw MongoDB filters or update operators.

## Leads

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/integrations/kipps/leads` | Create a validated, qualified WhatsApp lead; requires integration authentication and supports an optional idempotency key. |
| POST | `/api/integrations/website/leads` | Create a validated, qualified website lead; requires integration authentication and an idempotency key. Used through the Vercel server function after Turnstile verification. |
| POST | `/api/leads` | Development-only legacy lead creation route; returns `503 API_DISABLED` in production. |
| GET | `/api/leads` | Search/filter/paginate leads. |
| GET | `/api/leads/:id` | Retrieve a lead. |
| PATCH | `/api/leads/:id` | Update allowlisted lead fields. |
| DELETE | `/api/leads/:id` | Delete an unreferenced lead; returns `409` if related records exist. |

### Kipps integration lead request

`POST /api/integrations/kipps/leads` requires:

- `Authorization: Bearer <LEAD_INTEGRATION_API_KEY>`
- `Content-Type: application/json`

`Idempotency-Key` is optional for Kipps. When omitted, the server hashes the normalized phone, purpose, city, budget, property type, and BHK to form a deterministic fingerprint. Identical fingerprints return the existing lead during the configured deduplication window, which defaults to 10 minutes (`KIPPS_LEAD_DEDUP_WINDOW_MS=600000`; accepted range: 1000–604800000 ms). After the window expires, a new identical inquiry creates a new lead. The fingerprint is reserved with a unique MongoDB index so concurrent matching requests cannot create duplicate leads. Phone formatting and city casing/whitespace are normalized for matching.

If `Idempotency-Key` is supplied, it must contain 16–128 URL-safe characters. The existing explicit-key behavior applies: the same key and same payload returns the existing lead; the same key with a different payload returns `409 IDEMPOTENCY_KEY_REUSED`. Do not configure one static key in Kipps if you want the fingerprint fallback; omit that header in the Kipps Function. Website submissions continue to require their own caller-supplied key and Turnstile verification.

The API key must be at least 32 bytes and must be configured on the backend. The Kipps request accepts `name`, `phone`, optional `email`, `purpose` (`Buy` or `Rent`), `city`, `budget`, `propertyType`, optional `bhk`, and optional `notes`. `phone`, name, city, purpose, budget, and a supported property type are required. Kipps may send `budget` as a number, which is treated as the maximum (`{ "max": budget }`), or as an object containing numeric `min` and/or `max`. The website integration continues to require the object form. The server maps `city` to `preferredLocation`, sets source to `WhatsApp`, calculates qualification using the existing lead qualifier, and does not accept caller-supplied status or qualification fields.

The first successful request returns `201` with `{ "success": true, "data": <Lead> }`. A replay returns the same lead with `200` and `Idempotency-Replayed: true`. Only SHA-256 digests used for matching are stored; internal digests are not returned.

The website function uses the same server-side key but sends to `/api/integrations/website/leads`, where the server sets source to `Website`. Its public Vercel entrypoint verifies Cloudflare Turnstile before forwarding the request. Direct production `POST /api/leads` is disabled.

Example Kipps request:

```json
{
  "name": "Customer Name",
  "phone": "+91 98765 43210",
  "purpose": "Buy",
  "city": "Jaipur",
  "budget": { "min": 3000000, "max": 4500000 },
  "propertyType": "Apartment",
  "bhk": 2
}
```

List filters: `q` (matches name or phone), `name`, `phone`, `status`, `source`, `preferredLocation`, `budgetMin`, `budgetMax`, `propertyType`, `bhk`, `purpose`, `sortBy`, `sortOrder`, `page`, `limit`.

Development-only legacy create request:

```json
{
  "name": "Customer Name",
  "phone": "+91 98765 43210",
  "budget": { "min": 3000000, "max": 4500000 },
  "preferredLocation": "Vaishali Nagar, Jaipur",
  "propertyType": "Apartment",
  "bhk": 2,
  "purpose": "Buy",
  "source": "Website"
}
```

Example response: `201 { "success": true, "data": { "_id": "...", "phone": "+91 98765 43210", "status": "New", "createdAt": "...", "updatedAt": "..." } }`.

## Properties

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/properties` | Create a property listing. |
| GET | `/api/properties` | Public search for explicitly published listings; unpublished records are excluded. |
| GET | `/api/properties/:id` | Retrieve a listing. |
| PATCH | `/api/properties/:id` | Update allowlisted listing fields. |
| DELETE | `/api/properties/:id` | Delete an unreferenced listing; returns `409` if visits, conversations, or follow-ups refer to it. |
| GET | `/api/properties/search/match` | Match customer requirements and rank available properties. |

Public property browsing returns only records where `isPublished` is `true`. The flag defaults to `false`; it can only be changed through development-only management APIs until authenticated property management is implemented.

Listing filters: `q` (reference code, title, city, or locality), `referenceCode`, `city`, `locality`, `location`, `minPrice`, `maxPrice`, `bhk`, `propertyType`, `availability`, `sortBy`, `sortOrder`, `page`, `limit`.

Example create request:

```json
{
  "referenceCode": "JA-100",
  "title": "Two bedroom apartment",
  "price": 3900000,
  "currency": "INR",
  "location": { "locality": "Vaishali Nagar", "city": "Jaipur", "state": "Rajasthan" },
  "bhk": 2,
  "propertyType": "Apartment",
  "availability": "Available"
}
```

Example create response: `201 { "success": true, "data": { "_id": "...", "referenceCode": "JA-100", "price": 3900000, "availability": "Available" } }`.

Match filters: `budgetMin`, `budgetMax`, `preferredLocation`, `bhk`, `propertyType`, `availability`, `page`, `limit`. The match endpoint always excludes anything whose availability is not `Available`; requesting another availability returns an empty list. Optional filters may be omitted.

Example match request: `GET /api/properties/search/match?budgetMax=4500000&preferredLocation=Jaipur&bhk=2&propertyType=Apartment`.

The authenticated Kipps adapter is `GET /api/integrations/kipps/properties/search` and requires `Authorization: Bearer <LEAD_INTEGRATION_API_KEY>`. It accepts `preferredLocation`, `budgetMin`, `budgetMax`, `bhk`, and `propertyType`. Each returned property includes `propertyId` (the MongoDB ObjectId as a string) for use in `POST /api/integrations/kipps/site-visits`; `ref` remains the listing reference code. Other listing fields remain `title`, `type`, `bhk`, `locality`, `city`, `price_inr`, `price_text`, and `is_demo`. `demo_disclaimer` is included when returned listings contain demo properties.

Example Kipps property item:

```json
{
  "propertyId": "507f1f77bcf86cd799439012",
  "ref": "DEMO-JP-001",
  "title": "DEMO ONLY — 2 BHK Apartment in Vaishali Nagar",
  "type": "Apartment",
  "bhk": 2,
  "locality": "Vaishali Nagar",
  "city": "Jaipur",
  "price_inr": 4500000,
  "price_text": "₹45 lakh",
  "is_demo": true
}
```

Example response: `200 { "success": true, "data": [{ "_id": "...", "referenceCode": "JA-100", "price": 3900000, "availability": "Available" }], "meta": { "pagination": { "page": 1, "limit": 20, "total": 1, "pages": 1 } } }`.

## Site visits

Kipps can submit a visit request using `POST /api/integrations/kipps/site-visits`. This route is protected by the same server-side integration credential as Kipps lead writes; send `Authorization: Bearer <LEAD_INTEGRATION_API_KEY>`. It remains available in production while the general site-visit management routes below remain development-only.

The JSON body requires existing `lead` and `property` MongoDB ObjectId strings, `visitDate` (`YYYY-MM-DD`), and `visitTime` (`HH:mm`, 24-hour). `timeZone` is optional and defaults to `Asia/Kolkata`; `notes` is optional. Unknown fields are rejected. The endpoint always records a new booking as `Requested`; it cannot confirm a visit. Past dates/times and duplicate active lead/property/time bookings are rejected.

Example request:

```http
POST /api/integrations/kipps/site-visits
Authorization: Bearer <LEAD_INTEGRATION_API_KEY>
Content-Type: application/json
```

```json
{
  "lead": "507f1f77bcf86cd799439011",
  "property": "507f1f77bcf86cd799439012",
  "visitDate": "2030-06-10",
  "visitTime": "14:30",
  "timeZone": "Asia/Kolkata",
  "notes": "Customer requested a property walkthrough"
}
```

Success response: `201 { "success": true, "data": { "_id": "...", "lead": "...", "property": "...", "visitDate": "2030-06-10T00:00:00.000Z", "visitTime": "14:30", "timeZone": "Asia/Kolkata", "bookingStatus": "Requested" } }`. Authentication failures return `401`, invalid input returns `400`, missing linked records return `404`, and duplicate active bookings return `409`.

After the site visit is saved, the API creates a unique MongoDB email outbox item and attempts to notify `BROKER_NOTIFICATION_EMAIL` using Resend. The message includes customer and property details and prominently says `REQUESTED — NOT CONFIRMED`. Delivery errors do not change the successful `201` site-visit response. Resend uses `site-visit/<siteVisitId>` as an idempotency key.

Due email items can be retried with `POST /api/integrations/kipps/site-visits/email-retries`, protected by the same `Authorization: Bearer <LEAD_INTEGRATION_API_KEY>` header. The optional body is `{ "limit": 25 }`; valid limits are 1–25, with a default of 25. Response: `200 { "success": true, "data": { "processed": 2, "sent": 1, "failed": 1 } }`. Retries use backoff and stop after five total attempts. Configure server environment variables `RESEND_API_KEY`, `EMAIL_FROM` (defaults to `ZameenAi <onboarding@resend.dev>`), and `BROKER_NOTIFICATION_EMAIL`.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/site-visits` | Book a future visit for an existing Lead and Property. |
| GET | `/api/site-visits` | Filter/paginate visits. |
| GET | `/api/site-visits/:id` | Retrieve a visit. |
| PATCH | `/api/site-visits/:id` | Update an allowlisted visit field. |
| DELETE | `/api/site-visits/:id` | Delete a visit without linked follow-ups. |

List filters: `leadId`, `propertyId`, `status` or `bookingStatus`, `from`, `to`, `sortBy`, `sortOrder`, `page`, `limit`.

Example create request:

```json
{
  "lead": "<lead ObjectId>",
  "property": "<property ObjectId>",
  "visitDate": "2030-06-10",
  "visitTime": "14:30",
  "timeZone": "Asia/Kolkata"
}
```

`visitDate` uses `YYYY-MM-DD`; `visitTime` uses 24-hour `HH:mm` in the supplied IANA timezone. New past visits and duplicate active lead/property/time bookings return `400` or `409`. Example response: `201 { "success": true, "data": { "_id": "...", "bookingStatus": "Requested", "visitDate": "2030-06-10T00:00:00.000Z", "visitTime": "14:30", "timeZone": "Asia/Kolkata" } }`.

## Conversations

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/conversations` | Create a conversation, optionally with initial messages. |
| GET | `/api/conversations` | List conversations; message bodies are omitted from list items. |
| GET | `/api/conversations/:id` | Retrieve the conversation and message history. |
| POST | `/api/conversations/:id/messages` | Append a message to the conversation. |

List filters: `leadId`, `propertyId`, `channel`, `externalConversationId`, `sortBy`, `sortOrder`, `page`, `limit`.

Example create request:

```json
{
  "lead": "<lead ObjectId>",
  "property": "<optional property ObjectId>",
  "channel": "Website",
  "messages": [{ "direction": "Inbound", "sender": "Customer", "content": "I am looking for a home." }]
}
```

Example append-message request: `POST /api/conversations/<id>/messages` with `{ "direction": "Outbound", "sender": "Assistant", "content": "Which area do you prefer?" }`.

Example response: `201 { "success": true, "data": { "_id": "...", "channel": "Website", "messages": [{ "direction": "Inbound", "sender": "Customer", "content": "I am looking for a home.", "sentAt": "..." }] } }`. Provided external message IDs are unique per channel; duplicates return `409`.

## Follow-ups

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/follow-ups` | Schedule a follow-up for a lead. |
| GET | `/api/follow-ups` | Filter/paginate follow-ups. |
| GET | `/api/follow-ups/:id` | Retrieve a follow-up. |
| PATCH | `/api/follow-ups/:id` | Update an allowlisted follow-up field. |
| DELETE | `/api/follow-ups/:id` | Delete a follow-up. |

List filters: `leadId`, `propertyId`, `status` (`Pending`, `Completed`, `Cancelled`, `Snoozed`, or derived `Overdue`), `overdue=true|false`, `priority`, `from`, `to`, `sortBy`, `sortOrder`, `page`, `limit`.

Example create request:

```json
{
  "lead": "<lead ObjectId>",
  "property": "<optional property ObjectId>",
  "type": "Call",
  "scheduledAt": "2030-06-11T10:00:00.000Z",
  "priority": "High",
  "notes": "Discuss viewing availability"
}
```

Setting status to `Completed` records `completedAt` if it is not supplied. Example response: `201 { "success": true, "data": { "_id": "...", "status": "Pending", "scheduledAt": "2030-06-11T10:00:00.000Z", "priority": "High" } }`.

## Dashboard

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/dashboard/stats` | Return lead, property, visit, and follow-up counts. |

Example response:

```json
{
  "success": true,
  "data": {
    "totalLeads": 12,
    "newLeads": 4,
    "qualifiedLeads": 3,
    "convertedLeads": 1,
    "totalProperties": 8,
    "availableProperties": 6,
    "upcomingSiteVisits": 2,
    "pendingFollowUps": 5,
    "completedFollowUps": 7
  }
}
```

The response values above are illustrative only; no seed records are created by the API or tests.

## AI Sales Engine

AI routes process customer-supplied HTTP messages only. They do not send messages through WhatsApp, Kipps.AI, email, phone, or a broker notification service. Each AI route has a 30-request-per-IP/15-minute in-memory limit. The chat endpoint returns a cryptographically random session token once; store it securely and submit it with the conversationId on later requests. The database stores only its SHA-256 hash.

| Method | Path | Description |
| --- | --- | --- |
| POST | /api/ai/chat | Extract explicit preferences, retain context/history, ask for missing details, qualify a linked lead, and recommend real published listings. |
| POST | /api/ai/qualify-lead | Recalculate qualification for the lead associated with the verified AI session. |
| POST | /api/ai/recommend-properties | Search real published and available property records using supplied requirements. |
| POST | /api/ai/book-site-visit | Request a visit for a session-owned lead and a published, available property. |
| POST | /api/ai/handoff | Record a broker assistance request and reason. |

First chat request:

~~~json
{ "message": "I need a 2 BHK apartment in Jaipur under 45 lakh to buy." }
~~~

The response includes conversationId, sessionToken, a follow-up question or recommendations, and qualification details when a Lead has been created. Send both returned session values with the next message:

~~~json
{
  "conversationId": "<conversation ObjectId>",
  "sessionToken": "<returned secret>",
  "message": "My name is Customer Name and my phone number is +91 98765 43210."
}
~~~

Property recommendations accept explicit allowlisted fields:

~~~json
{
  "requirements": {
    "budget": { "min": 3000000, "max": 4500000 },
    "preferredLocation": "Jaipur",
    "bhk": 2,
    "propertyType": "Apartment",
    "purpose": "Buy"
  }
}
~~~

AI site-visit requests require a verified session plus a Lead phone number, a published available property ID or reference code, a future visitDate (YYYY-MM-DD), and visitTime (HH:mm, 24-hour). A successful write creates status Requested; AI does not represent it as broker-confirmed.

Handoff records are stored on Conversation.handoff with status Pending, reason, request time, and brokerNotified=false. No notification integration is configured. In non-production environments, an AI conversation may create a Lead after the customer supplies a valid phone. In production, AI chat sessions do not create new Leads; use the authenticated integration lead endpoint. Existing normal conversation management routes still require an associated Lead and remain disabled in production.

The default AI_PROVIDER=none uses deterministic explicit-value extraction and fixed responses. To configure an LLM, install a backend adapter exporting generateText({ systemPrompt, messages, model, apiKey, baseUrl, signal }) or createProvider(config), then set AI_PROVIDER and AI_PROVIDER_MODULE. Optional credentials/model/URL belong only in the server environment. No provider-specific API or integration is assumed by this repository.
