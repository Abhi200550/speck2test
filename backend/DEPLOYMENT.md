# Owner-only API

Install requirements.txt. For isolated development set APP_ENV=local and bind uvicorn main:app to 127.0.0.1 only. This disables authentication and allows browser audits. Audit only trusted pages.

For hosting, leave APP_ENV unset and inject SPEC2TEST_PASSWORD (at least 20 random characters), FRONTEND_ORIGINS (exact HTTPS origin, no trailing slash), GEMINI_API_KEY and GEMINI_MODEL through the server environment. Keep secrets out of frontend builds. Serve the frontend and API behind one HTTPS origin. Visit /docs and sign in as owner before using the API. Proxy /api, /docs, /openapi.json and /health to uvicorn main:app. Limit uploads at the proxy to 6 MiB and rate limit requests. Health only checks that the process responds. AI calls can incur charges.

Run python -m pytest -q test_deployment.py from backend for offline tests.
