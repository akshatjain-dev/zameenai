# ZameenAi frontend

## Local setup

1. Copy `.env.example` to `.env`.
2. Set `VITE_API_BASE_URL` to the backend API base URL, and `VITE_DEV_API_PROXY_TARGET` to the backend origin for local Vite proxying.
3. Run `npm install`, then `npm run dev`.

For a deployed Vercel frontend, `VITE_API_BASE_URL` defaults to `https://zameen-ai.onrender.com/api` in production. You can also set that value explicitly in Vercel's project environment variables, then redeploy. Configure the backend's `CORS_ORIGINS` with the exact Vercel origin. `VITE_DEV_API_PROXY_TARGET` is only for local development; local requests continue to use `/api` through the Vite proxy to `http://localhost:5000`.

Only public inquiry submission and explicitly published property search are connected for unauthenticated users. `/dashboard` is a security gate and makes no management API requests because authentication and role authorization are not implemented. Do not expose broker APIs or add a client-side-only login as a substitute for server-side authorization.

Run `npm test`, `npm run lint`, and `npm run build` to verify the frontend.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
