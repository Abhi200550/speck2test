# Spec2Test

Turn short requirements into draft manual tests in your browser. Start with the sample registration suite or enter a new suite name and one rule per line.

```text
Password must contain between 8 and 24 characters
A valid email is required
Allow at most 4 items
```

Open a case to edit its expected result, record a manual outcome and add notes. Filter by status to review failures. Export CSV includes the entire selected suite, including hidden rows.

## Run locally with Node 24

```sh
cd frontend
npm ci --ignore-scripts
node --test planner.test.mjs
npm run dev
```

Use the local URL printed by Vite. Run `npm run build` to create `frontend/dist`.

## Limits

The planner recognizes simple English integer limits, email formats and required fields. Split compound requirements into separate lines. Review all drafts, especially exceptions and negative wording. Unrecognized lines need manual expectations. Status changes record your observations. The planner does not execute tests.

Suites stay in local browser storage for this origin. Clearing site data removes them. Export before changing browsers and avoid sensitive data.

The optional API lab uses a separate Python server. Some legacy tools still return sample data. See [Architecture](ARCHITECTURE.md) before enabling integrations.
