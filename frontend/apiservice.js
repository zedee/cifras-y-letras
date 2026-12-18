// Injected by the backend at /api-config.js (API_BASE env var). The literal
// fallback keeps opening index.html without a server behaving like before.
const API_BASE = (typeof window !== "undefined" && window.CYL_API_BASE) || "http://localhost:8000";

// Hardening against two real failure modes seen in testing:
//  1. A request that never settles would leave the UI frozen on a spinner
//     forever ("Enviando respuesta..." with no end). Every call is now capped
//     at REQUEST_TIMEOUT_MS, after which it rejects and callers show errors.
//  2. Non-2xx responses used to be parsed as if they were data: a 500's
//     detail object flowed into scoring with main_score undefined. Now every
//     non-ok response becomes a thrown Error carrying the FastAPI detail.
const REQUEST_TIMEOUT_MS = 15000;

async function fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

async function requestJson(url, options = {}) {
    const response = await fetchWithTimeout(url, options);
    if (!response.ok) {
        let detail = "HTTP " + response.status;
        try {
            const j = await response.json();
            if (j && j.detail) detail = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail);
        } catch (_) { /* keep the generic message */ }
        throw new Error(detail);
    }
    return await response.json();
}

const jsonPost = (body) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
});

export const Apiservice = {
    async fetchScore() {
        try {
            return await requestJson(`${API_BASE}/score`);
        } catch (e) {
            console.error("Error fetching score:", e);
            return null;
        }
    },

    async fetchStartNumbers() {
        try {
            return await requestJson(`${API_BASE}/start-numbers`);
        } catch (e) {
            console.error("Error fetching numbers:", e);
            throw e;
        }
    },

    async fetchStartLetters(vowelCount = 3) {
        try {
            return await requestJson(`${API_BASE}/start-letters?vowel_count=${vowelCount}`);
        } catch (e) {
            console.error("Error fetching letters:", e);
            throw e;
        }
    },

    async submitNumbers(data) {
        try {
            return await requestJson(`${API_BASE}/submit-numbers`, jsonPost(data));
        } catch (e) {
            console.error("Error submitting numbers:", e);
            throw e;
        }
    },

    async submitLetters(data) {
        try {
            return await requestJson(`${API_BASE}/submit-letters`, jsonPost(data));
        } catch (e) {
            console.error("Error submitting letters:", e);
            throw e;
        }
    },

    async resetScore() {
        try {
            return await requestJson(`${API_BASE}/reset-score`);
        } catch (e) {
            console.error("Error resetting score:", e);
            throw e;
        }
    },

    // Shared POST helper for the free-mode endpoints (same hardened core).
    async _postJson(url, body) {
        return requestJson(url, jsonPost(body));
    },

    async fetchFreeStartNumbers(numbers, target) {
        try {
            return await this._postJson(`${API_BASE}/free-start-numbers`, { numbers, target });
        } catch (e) {
            console.error("Error starting free numbers round:", e);
            throw e;
        }
    },

    async fetchFreeLetters(letters) {
        try {
            // One free-form string of 5–10 letters (any vowel/consonant mix).
            return await this._postJson(`${API_BASE}/free-start-letters`, { letters });
        } catch (e) {
            console.error("Error starting free letters round:", e);
            throw e;
        }
    },

    /** Optional analytics ping — failure must never break the game flow. */
    async storeSequence(payload) {
        return await this._postJson(`${API_BASE}/store-sequence`, payload);
    }
};
