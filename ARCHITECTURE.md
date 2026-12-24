# Spec2Test architecture

React renders the local planner by default. The pure functions in frontend/src/lib/planner.js generate checks and escape CSV cells. Studio keeps suite state in memory and attempts to save it to localStorage. The default planner needs no cloud services or credentials.

## Optional API lab

The lab loads on demand. Set VITE_API_URL to the backend origin without a trailing /api before building. Development defaults to http://localhost:8000 and production uses the current origin. A reverse proxy should preserve /api/* and /health paths. The root amplify.yml builds only the web client.

Set GEMINI_API_KEY and GEMINI_MODEL in the server environment for live generation. Choose a model available to your account. FRONTEND_ORIGINS accepts comma-separated origins without spaces and defaults to local Vite origins. Keep secrets out of Git and browser variables.

```sh
cd backend
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Check /health before using the lab. Provider requests may incur charges. Use synthetic data only. Keep this unauthenticated development API private. Add authentication, access controls, rate limits and monitoring before exposing it.
