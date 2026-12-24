import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:8000" : "");

const api = axios.create({
    baseURL: API_URL,
    timeout: 60000,
});

export const testBackendConnection = async () => {
    try {
        const response = await api.get("/health");
        return response.data;
    } catch (error) {
        console.error("Backend connection failed", error);
        throw error;
    }
};

export const generateScenarios = async (sourceType, sourceData) => {
    // sourceType: 'jira_link' or 'prd_text'
    try {
        const response = await api.post("/api/generate-scenarios", {
            type: sourceType,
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
                'Content-Type': 'multipart/form-data'
            }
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
    // framework: 'playwright' or 'cypress'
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

export const generateTestDataAsync = async (data_type, count) => {
    try {
        const response = await api.post("/api/generate-data", { data_type, count });
        return response.data;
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
        const response = await api.post("/api/visual-audit", { url });
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const logRegressionRun = async (scenarios_tested, passed, failed) => {
    try {
        const response = await api.post("/api/regression/log", { scenarios_tested, passed, failed });
        return response.data;
    } catch (error) { throw error; }
};

export const getRegressionStats = async () => {
    try {
        const response = await api.get("/api/regression/stats");
        return response.data;
    } catch (error) { throw error; }
};

export const comparePrd = async (old_prd_text, new_prd_text, existing_scenarios) => {
    try {
        const response = await api.post("/api/compare-prd", { old_prd_text, new_prd_text, existing_scenarios });
        return response.data;
    } catch (error) { throw error; }
};

export default api;