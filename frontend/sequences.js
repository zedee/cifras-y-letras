// sequences.js - Browser-local buffer for "Guardar secuencias".
//
// Primary storage for the analytics toggle: entries live in localStorage so
// they survive reloads without any server volume. A "Descargar JSON" button
// (wired in app.js) exports them as a portable file; the optional server
// mirror (POST /store-sequence) remains fire-and-forget in game.js and only
// matters when data/ is mounted on a persistent volume.

const KEY = 'cyg_sequences';
const CAP = 3000; // guard against unbounded growth if nobody ever exports
let mem = null;  // lazy-loaded mirror of localStorage (or plain array if LS blocked)

function load() {
    if (mem !== null) return mem;
    try {
        const raw = localStorage.getItem(KEY);
        mem = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(mem)) mem = [];
    } catch (e) { // storage blocked/private mode: stay functional, non-persistent
        mem = [];
    }
    return mem;
}

function save() {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* quota/full */ }
}

/** Push one answer record into the buffer (adds a UTC timestamp). Returns the entry. */
export function record(entry) {
    load();
    const e = Object.assign({ ts: new Date().toISOString() }, entry);
    mem.push(e);
    while (mem.length > CAP) mem.shift();
    save();
    return e;
}

export function count() { return load().length; }

export function clear() { mem = []; save(); }

/** Trigger a JSON download of the whole buffer (newest included, oldest first). */
export function downloadJson() {
    load();
    const d = new Date();
    const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
                  String(d.getDate()).padStart(2, '0') + '_' +
                  String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
    const payload = { app: 'cifrasyletras', exported_at: d.toISOString(), count: mem.length, sequences: mem };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cifrasyletras-secuencias-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}
