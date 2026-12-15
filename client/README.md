# ZameenAi frontend

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_API_BASE_URL` to the backend API base URL and `VITE_DEV_API_PROXY_TARGET` to the backend origin for local Vite proxying.
3. Configure the server-only integration and Turnstile values for local submissions. Use Cloudflare's documented test keys locally; never prefix secrets with `VITE_`.
4. Run `npm install`, then `npm run dev`.

For Vercel, keep the project root at `client` so `/api/leads` is deployed as a server function. Configure `VITE_TURNSTILE_SITE_KEY` (public site key) and the server-side `TURNSTILE_SECRET_KEY`, `LEAD_INTEGRATION_API_KEY`, and `ZAMEENAI_API_BASE_URL` in the Vercel environment. Set the same `LEAD_INTEGRATION_API_KEY` in Render. The backend key and Turnstile secret must not use a `VITE_` prefix. Restrict the Turnstile site key to the production frontend hostname. Redeploy after setting environment variables.

The public form submits to the Vercel function, which verifies Turnstile and forwards the request to the authenticated Render endpoint. The direct production `POST /api/leads` route is disabled. Other frontend API calls continue to use the configured API base URL.

`VITE_DEV_API_PROXY_TARGET` is only for local development; Vite routes `/api/leads` through the same server-side proxy handler and sends other `/api` requests through its backend proxy. `/dashboard` remains a security gate and makes no management API requests because user authentication and role authorization are not implemented.

Run `npm test`, `npm run lint`, and `npm run build` to verify the frontend.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
