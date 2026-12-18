// Injected by the backend at /api-config.js (API_BASE env var). The literal
// fallback keeps opening index.html without a server behaving like before.
const API_BASE = (typeof window !== "undefined" && window.CYL_API_BASE) || "http://localhost:8000";

export const Apiservice = {
    async fetchScore() {
        try {
            const response = await fetch(`${API_BASE}/score`);
            return await response.json();
        } catch (e) {
            console.error("Error fetching score:", e);
            return null;
        }
    },

    async fetchStartNumbers() {
        try {
            const response = await fetch(`${API_BASE}/start-numbers`);
            return await response.json();
        } catch (e) {
            console.error("Error fetching numbers:", e);
            throw e;
        }
    },

    async fetchStartLetters(vowelCount = 3) {
        try {
            const response = await fetch(`${API_BASE}/start-letters?vowel_count=${vowelCount}`);
            return await response.json();
        } catch (e) {
            console.error("Error fetching letters:", e);
            throw e;
        }
    },

    async submitNumbers(data) {
        try {
            const response = await fetch(`${API_BASE}/submit-numbers`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            return await response.json();
        } catch (e) {
            console.error("Error submitting numbers:", e);
            throw e;
        }
    },

    async submitLetters(data) {
        try {
            const response = await fetch(`${API_BASE}/submit-letters`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            return await response.json();
        } catch (e) {
            console.error("Error submitting letters:", e);
            throw e;
        }
    },

    async resetScore() {
        try {
            const response = await fetch(`${API_BASE}/reset-score`);
            return await response.json();
        } catch (e) {
            console.error("Error resetting score:", e);
            throw e;
        }
    },

    // Shared POST helper that surfaces FastAPI validation details as Errors.
    async _postJson(url, body) {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if (!response.ok) {
            let detail = `HTTP ${response.status}`;
            try {
                const j = await response.json();
                if (j && j.detail) detail = j.detail;
            } catch (_) { /* keep the generic message */ }
            throw new Error(detail);
        }
        return await response.json();
    },

    async fetchFreeStartNumbers(numbers, target) {
        try {
            return await this._postJson(`${API_BASE}/free-start-numbers`, { numbers, target });
        } catch (e) {
            console.error("Error starting free numbers round:", e);
            throw e;
        }
    },

    async fetchFreeLetters(consonants, vowelCount) {
        try {
            return await this._postJson(`${API_BASE}/free-start-letters`, { consonants, vowel_count: vowelCount });
        } catch (e) {
            console.error("Error starting free letters round:", e);
            throw e;
        }
    }
};