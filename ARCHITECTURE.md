# speck2test

## How it works

Set VITE_API_URL to the backend origin. Development falls back to localhost:8000. Production defaults to /api and needs a proxy that strips the prefix. Keep Jira and model credentials in backend/.

Start with [frontend/src/lib/api.js](frontend/src/lib/api.js).

## Build and verify

Use Node 24. Run these commands from the repository root.

```sh
cd frontend
npm ci --ignore-scripts
npm run build
```

The web output is in `frontend/dist/`. Check /health through the configured base URL with a test backend.

The root amplify.yml builds the web client only. It does not create a backend, a database or a proxy. Keep local .env files out of Git.
