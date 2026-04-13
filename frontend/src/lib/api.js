import axios from "axios";

/** Must match backend /health `spec2test_api` — old servers on :8000 omit this. */
export const SPEC2TEST_API_VERSION = 2;

/**
 * Browser → FastAPI directly on 127.0.0.1 (CORS allowed in main.py for Vite ports).
 * Dev no longer relies on the Vite proxy, so "Backend not reachable" goes away if the API is up.
 *
 * Override: VITE_BACKEND_URL (dev) or VITE_API_URL (any).
 */
function initialBaseUrl() {
    if (import.meta.env.VITE_API_URL) {
        return String(import.meta.env.VITE_API_URL).replace(/\/$/, "");
    }
    if (import.meta.env.DEV) {
        const u = import.meta.env.VITE_BACKEND_URL;
        if (u) return String(u).replace(/\/$/, "");
        return "http://127.0.0.1:8001";
    }
    return "http://127.0.0.1:8001";
}

const API_URL = initialBaseUrl();

const api = axios.create({
    baseURL: API_URL,
    timeout: 120000,
});

/** Prefer 8001 (this repo default); 8000 last so an old zombie API is never chosen first. */
function healthCheckBases() {
    if (import.meta.env.VITE_API_URL) {
        return [String(import.meta.env.VITE_API_URL).replace(/\/$/, "")];
    }
    const preferred = initialBaseUrl();
    const rest = [
        "http://127.0.0.1:8001",
        "http://localhost:8001",
        "http://127.0.0.1:8000",
        "http://localhost:8000",
    ];
    const ordered = [preferred, ...rest];
    return [...new Set(ordered)];
}

function isSpec2testV2Health(data) {
    return data && Number(data.spec2test_api) === SPEC2TEST_API_VERSION;
}

export const testBackendConnection = async () => {
    let lastError;
    for (const base of healthCheckBases()) {
        try {
            const response = await axios.get(`${base}/health`, { timeout: 8000 });
            const data = response.data;
            if (!isSpec2testV2Health(data)) {
                lastError = new Error(
                    `Not Spec2Test API v${SPEC2TEST_API_VERSION} at ${base} (found old app or wrong service — use backend/start_backend.cmd)`,
                );
                continue;
            }
            api.defaults.baseURL = base;
            return data;
        } catch (error) {
            lastError = error;
        }
    }
    console.error("Backend connection failed (need Spec2Test API v2 on port 8001)", lastError);
    throw lastError;
};

/** Use on app load / before Analyze — API may start a few seconds after Vite when using npm run dev:stack. */
export async function waitForBackend({ attempts = 12, intervalMs = 500 } = {}) {
    let lastError;
    for (let i = 0; i < attempts; i += 1) {
        try {
            return await testBackendConnection();
        } catch (e) {
            lastError = e;
            if (i < attempts - 1) {
                await new Promise((r) => setTimeout(r, intervalMs));
            }
        }
    }
    throw lastError;
}

export const generateScenarios = async (sourceType, sourceData) => {
    const apiType = sourceType === "jira" ? "jira_link" : "prd_text";
    try {
        const response = await api.post("/api/generate-scenarios", {
            type: apiType,
            data: sourceData,
        });
        return response.data;
    } catch (error) {
        console.error("Failed to generate scenarios", error);
        throw error;
    }
};

export const uploadPrdFile = async (file) => {
    try {
        const formData = new FormData();
        formData.append("file", file);
        const response = await api.post("/api/upload-prd", formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });
        return response.data;
    } catch (error) {
        console.error("Failed to upload PRD file", error);
        throw error;
    }
};

export const syncToJira = async (scenarios) => {
    try {
        const response = await api.post("/api/sync-jira", { scenarios });
        return response.data;
    } catch (error) {
        console.error("Failed to sync to Jira", error);
        throw error;
    }
};

export const reportBug = async (scenarioId) => {
    try {
        const response = await api.post("/api/report-bug", { scenario_id: scenarioId });
        return response.data;
    } catch (error) {
        console.error("Failed to report bug", error);
        throw error;
    }
};

export const exportTests = async (scenarios, framework) => {
    try {
        const response = await api.post("/api/export", { scenarios, framework });
        return response.data;
    } catch (error) {
        console.error("Failed to export tests", error);
        throw error;
    }
};

export const sendChatMessage = async (message, history, context) => {
    try {
        const response = await api.post("/api/chat", { message, history, context });
        return response.data;
    } catch (error) {
        throw error;
    }
};

/** Same fingerprint as TestDataGenerator — old /api/generate-data body. */
function isLegacyGenerateDataTable(text) {
    return (
        typeof text === "string" &&
        text.includes("Mock Data Table") &&
        text.includes("test@spec2test.com")
    );
}

export const generateTestDataAsync = async (data_type, count) => {
    const postOnce = () => api.post("/api/generate-data", { data_type, count });
    try {
        let response = await postOnce();
        let payload = response.data;
        if (isLegacyGenerateDataTable(payload?.table)) {
            await testBackendConnection();
            response = await postOnce();
            payload = response.data;
        }
        return payload;
    } catch (error) {
        throw error;
    }
};

export const generateDocsAsync = async (doc_type, context) => {
    try {
        const response = await api.post("/api/generate-docs", { doc_type, context });
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const visualAuditAsync = async (url) => {
    try {
        // Playwright + slow pages can exceed the default client timeout (120s).
        const response = await api.post("/api/visual-audit", { url }, { timeout: 180000 });
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const logRegressionRun = async (scenarios_tested, passed, failed) => {
    try {
        const response = await api.post("/api/regression/log", { scenarios_tested, passed, failed });
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const getRegressionStats = async () => {
    try {
        const response = await api.get("/api/regression/stats");
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const comparePrd = async (old_prd_text, new_prd_text, existing_scenarios) => {
    try {
        const response = await api.post("/api/compare-prd", {
            old_prd_text,
            new_prd_text,
            existing_scenarios,
        });
        return response.data;
    } catch (error) {
        throw error;
    }
};

export default api;
