// renderer.js - Handles all DOM manipulations

export const elements = {
    score: document.getElementById('score'),
    powerPoints: document.getElementById('power-points'),
    timer: document.getElementById('timer'),
    roundTitle: document.getElementById('round-title'),
    roundDescription: document.getElementById('round-description'),
    contentArea: document.getElementById('content-area'),
    userInput: document.getElementById('user-input'),
    inputHint: document.getElementById('input-hint'),
    actionBtn: document.getElementById('action-btn'),
    startBtn: document.getElementById('start-game-btn'),
    pauseBtn: document.getElementById('pause-btn'),
    controlsContainer: document.getElementById('controls-container'),
    interactionUI: document.getElementById('number-interaction-ui'),
    historyEl: document.getElementById('calc-history'),
    addCalcBtn: document.getElementById('add-calc-btn'),
    removeCalcBtn: document.getElementById('remove-calc-btn'),
    opBtns: document.querySelectorAll('.op-btn'),
    // New row elements
    originalRow: document.getElementById('original-numbers-row'),
    calculatedRow: document.getElementById('calculated-numbers-row')
};

// State to track when to rebuild the DOM
let lastRenderedLength = 0;

// Helper Functions
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

export function updateScore(score, powerPoints) {
    elements.score.innerText = score;
    elements.powerPoints.innerText = powerPoints;
}

export function setLoading(isLoading, message = "") {
    elements.actionBtn.disabled = isLoading;
    elements.userInput.disabled = isLoading;
    if (isLoading) {
        elements.contentArea.innerHTML = `<div class="loading-spinner">${message}</div>`;
    }
}

export function setRoundInfo(title, description, hint) {
    elements.roundTitle.innerText = title;
    elements.roundDescription.innerText = description;
    elements.inputHint.innerText = hint;
}

export function setInput(value, isReadOnly = false, state = "") {
    elements.userInput.value = value;
    elements.userInput.readOnly = isReadOnly;
    // Visual states live in CSS classes instead of inline styles.
    elements.userInput.classList.toggle('input-computed', state === 'computed');
}

export function getInputValue() {
    return elements.userInput.value.trim();
}

export function clearContent() {
    elements.contentArea.innerHTML = "";
    elements.historyEl.innerHTML = "";
    elements.originalRow.innerHTML = "";
    elements.calculatedRow.innerHTML = "";
    lastRenderedLength = 0;
}

export function createTargetNumber(target) {
    const targetDiv = document.createElement('div');
    targetDiv.className = 'target-number'; // stacking lives in style.css
    // Label on top, value below (parent is a flex column); the number gets
    // its own span so it can be sized independently.
    const labelSpan = document.createElement('span');
    labelSpan.className = 'target-label';
    labelSpan.textContent = 'Objetivo:';
    const valueSpan = document.createElement('span');
    valueSpan.className = 'target-value';
    valueSpan.textContent = String(target);
    targetDiv.append(labelSpan, valueSpan);
    elements.contentArea.appendChild(targetDiv);
    return targetDiv;
}

export function setTargetVisibility(targetDiv, isVisible) {
    // Single mechanism: the global .hidden rule (display:none !important).
    targetDiv.classList.toggle('hidden', !isVisible);
}

/* ---- Target-number "slot machine" reveal ------------------------------
   While the starting figures appear one by one, the target shows random
   digits; when the last figure lands it settles onto the real value with a
   small pop. Reduced-motion users skip straight to the settled state. */
let targetFlickerTimer = null;

function stopTargetFlicker() {
    if (targetFlickerTimer !== null) {
        clearInterval(targetFlickerTimer);
        targetFlickerTimer = null;
    }
}

function randomDigits(count) {
    let out = '';
    for (let i = 0; i < count; i++) {
        const d = i === 0 ? 1 + Math.floor(Math.random() * 9) : Math.floor(Math.random() * 10);
        out += String(d);
    }
    return out;
}

export function startTargetFlicker(targetDiv, target) {
    stopTargetFlicker();
    const valueEl = targetDiv.querySelector('.target-value');
    if (!valueEl) return; // legacy markup without the spans: keep old behaviour
    setTargetVisibility(targetDiv, true); // visible and spinning during the reveal
    const digits = String(target).length;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        valueEl.textContent = String(target);
        return;
    }
    targetFlickerTimer = setInterval(() => {
        if (!valueEl.isConnected) { stopTargetFlicker(); return; }
        valueEl.textContent = randomDigits(digits);
    }, 90);
}

export function settleTarget(targetDiv, target) {
    stopTargetFlicker();
    const valueEl = targetDiv.querySelector('.target-value');
    if (!valueEl) return;
    valueEl.textContent = String(target);
    // Restart the pop animation even if it is still applied from a previous round.
    valueEl.classList.remove('settled');
    void valueEl.offsetWidth; // force reflow so the CSS animation replays
    valueEl.classList.add('settled');
}

export async function animateNumbers(numbers, delay) {
    elements.originalRow.innerHTML = "";
    elements.calculatedRow.innerHTML = "";
    
    for (let i = 0; i < numbers.length; i++) {
        const chip = document.createElement('div');
        chip.className = 'chip';
        chip.innerText = numbers[i].value;
        chip.onclick = () => window.handleChipClick(i);
        elements.originalRow.appendChild(chip);
        await sleep(delay);
    }
    lastRenderedLength = numbers.length;
}

/**
 * Renders or updates the number chips.
 * @param {Array} numbers - The current list of numbers
 * @param {number|null} selectedA - Index of first selection
 * @param {number|null} selectedB - Index of second selection
 * @param {boolean} forceRebuild - If true, clears the rows and recreates chips
 */
export function renderChips(numbers, selectedA, selectedB, forceRebuild = false) {
    // Rebuild if forced OR if the number of items has changed
    if (forceRebuild || numbers.length !== lastRenderedLength || lastRenderedLength === 0) {
        elements.originalRow.innerHTML = "";
        elements.calculatedRow.innerHTML = "";
        
        numbers.forEach((num, index) => {
            const chip = document.createElement('div');
            chip.className = `chip ${num.isUsed ? 'used' : ''} ${selectedA === index ? 'selected' : ''} ${selectedB === index ? 'selected' : ''}`;
            chip.innerText = num.value;
            chip.onclick = () => {
                window.handleChipClick(index);
            };
            
            if (num.isOriginal) {
                elements.originalRow.appendChild(chip);
            } else {
                elements.calculatedRow.appendChild(chip);
            }
        });
        lastRenderedLength = numbers.length;
    } else {
        // If data hasn't changed, only update the visual "selected" classes
        const allChips = [...elements.originalRow.children, ...elements.calculatedRow.children];
        
        allChips.forEach((chip, index) => {
            chip.classList.remove('selected');
            if (index === selectedA || index === selectedB) {
                chip.classList.add('selected');
            }
        });
    }
    
    elements.interactionUI.classList.remove('hidden');
}

export function updateHistory(history) {
    elements.historyEl.innerHTML = "";
    history.forEach(item => {
        const div = document.createElement('div');
        div.className = 'history-item';
        div.innerText = item.stepStr;
        elements.historyEl.appendChild(div);
    });
    elements.historyEl.scrollTop = elements.historyEl.scrollHeight;
}

// ---------------------------------------------------------------------------
// Non-blocking toast: brief status notices that must NOT wipe the play area
// (e.g. the Practice Mode time-out reminder). Fixed near the top of the page.
// ---------------------------------------------------------------------------

let toastTimer = null;

export function showToast(message, durationMs = 2500) {
    const existing = document.getElementById('global-toast');
    if (existing) existing.remove();
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }

    const toast = document.createElement('div');
    toast.id = 'global-toast';
    toast.className = 'global-toast';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);

    toastTimer = setTimeout(() => {
        toast.classList.add('leaving');
        setTimeout(() => toast.remove(), 350); // matches the CSS fade-out
    }, durationMs);
}

// Suggestions now live in the reveal modal (showWordSuggestionsModal), so the
// play-area feedback stays a clean two-line summary: headline + one caller-
// supplied line (points won, current total, whatever fits the context).
export function showFeedback(message, secondaryLine = '') {
    elements.contentArea.innerHTML = `
        <div class="feedback-wrap">
            <h2 class="feedback-message">${message}</h2>
            ${secondaryLine ? `<p>${secondaryLine}</p>` : ''}
        </div>
    `;
}

export function toggleControls(isVisible) {
    if (elements.controlsContainer) {
        if (isVisible) elements.controlsContainer.classList.remove('hidden');
        else elements.controlsContainer.classList.add('hidden');
    }
}

export function setInteractionUIVisibility(isVisible) {
    elements.interactionUI.classList.toggle('hidden', !isVisible);
}

export function setOpBtnActive(op) {
    elements.opBtns.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.op === op);
    });
}

export function setOpBtnNone() {
    elements.opBtns.forEach(btn => btn.classList.remove('active'));
}

// NOTE: the former setContentText() helper was removed — it was unused and
// the only place injecting inline font styles; use clearContent()/setRoundInfo().

/**
 * Renders letters as individual spans inside a wrapper to allow for dimming effects.
 */
export function renderLetters(letters) {
    closeAccentPicker(); // dismiss any lingering accent popover from the prior round
    elements.contentArea.innerHTML = ""; // Clear previous content
    const wrapper = document.createElement('div');
    wrapper.id = "letters-pool-wrapper";
    wrapper.className = "letters-pool-wrapper"; // styling lives in style.css

    letters.forEach(char => {
        const span = document.createElement('span');
        span.innerText = char;
        span.className = "letter-chip";
        span.dataset.char = char;
        // Mobile-friendly: tapping a tile appends it to the answer field
        // (manual typing keeps working, with the same availability limits).
        // Selecting any non-vowel letter also dismisses a pending accent
        // choice ("pick another letter and it disappears").
        span.addEventListener('click', () => {
            appendPoolLetterToInput(char);
            if (!'AEIOU'.includes(normalizePoolChar(char))) closeAccentPicker();
        });
        wrapper.appendChild(span);
    });

    elements.contentArea.appendChild(wrapper);
}

/**
 * Dims letters in the pool that have been used in the current input.
 * Handles multiple letters and both typing/deleting correctly.
 * @param {string} inputValue - The current text in the input field.
 */
export function dimLetters(inputValue) {
    const spans = elements.contentArea.querySelectorAll('.letter-chip');

    // Create a frequency map of letters used in the input, accent-normalized:
    // typed 'Á' must consume/dim the plain 'A' tile exactly like the pool
    // sanitizer does ('REÑIRÁ' dims both A and Ñ tiles).
    const charCounts = {};
    for (const char of String(inputValue ?? '')) {
        const key = normalizePoolChar(char);
        charCounts[key] = (charCounts[key] || 0) + 1;
    }

    // Reset all chips, then dim the ones already consumed by the input.
    spans.forEach(span => span.classList.remove('dimmed'));

    spans.forEach(span => {
        const char = span.dataset.char;
        if (charCounts[char] > 0) {
            span.classList.add('dimmed');
            charCounts[char]--;
        }
    });
}

// ---------------------------------------------------------------------------
// Letter-pool interaction: tap-to-type + per-tile availability limits.
// The tiles rendered by renderLetters() are the source of truth for which
// letters exist and how many copies there are; anything typed or tapped must
// fit within that stock (e.g. a single 'A' tile can never produce "AA").
// ---------------------------------------------------------------------------

/** Maps a typed character onto the tile letter it may consume. */
export function normalizePoolChar(ch) {
    const upper = ch.toUpperCase();
    if (upper === 'Ñ') return 'Ñ';   // Ñ is its own tile letter
    // Tiles are never accented, so 'a' consumes an 'A' tile and an accented
    // keystroke ('á', etc.) does too.
    return upper.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Letter -> available copies, read from the chips currently rendered. */
function getPoolLetterCounts() {
    const counts = {};
    elements.contentArea.querySelectorAll('.letter-chip').forEach(span => {
        const char = span.dataset.char;
        counts[char] = (counts[char] || 0) + 1;
    });
    return counts;
}

/** Pure filter: keeps only characters that fit within `counts` stock. */
export function filterValueToPool(value, counts) {
    const used = {};
    let out = '';
    for (const ch of String(value ?? '')) {
        const key = normalizePoolChar(ch);
        if (!counts[key]) continue;                       // not a tile letter
        if ((used[key] || 0) >= counts[key]) continue;    // stock exhausted
        used[key] = (used[key] || 0) + 1;
        out += ch;                                        // keep the typed glyph
    }
    return out;
}

function shakeInput() {
    const el = elements.userInput;
    if (!el) return;
    el.classList.remove('input-rejected');
    // Force a reflow so repeat rejects within the animation window re-trigger.
    void el.offsetWidth;
    el.classList.add('input-rejected');
}

/** Appends one tapped tile letter to the answer field, respecting stock. */
export function appendPoolLetterToInput(char) {
    const inputEl = elements.userInput;
    if (!inputEl || inputEl.disabled) return false;

    const available = getPoolLetterCounts();
    const key = normalizePoolChar(char);
    const typedCount = [...(inputEl.value || '')]
        .filter(c => normalizePoolChar(c) === key).length;

    if (typedCount >= (available[key] || 0)) {
        shakeInput();   // no copies left of this tile
        return false;
    }

    inputEl.value = (inputEl.value || '') + char;
    inputEl.focus();
    // Reuse the existing pipeline: dimming (game.js) and the sanitizer below.
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));

    // Touch devices have no reliable accent long-press, so a tapped vowel
    // gets a one-tap upgrade to its accented form ('A' -> 'Á').
    if ('AEIOU'.includes(key)) showAccentPicker(key);
    return true;
}

// One-time guard on typing/pasting: strip anything the tiles cannot supply so
// a 3rd 'A' (with only two available) simply never enters the field. Runs
// before the dimming listener because it is attached first.
elements.userInput?.addEventListener('input', (e) => {
    const clean = filterValueToPool(e.target.value, getPoolLetterCounts());
    if (clean !== e.target.value) {
        e.target.value = clean;
        shakeInput();
    }
});

// Any letter written while an accent choice is pending ends it. Listens for
// 'input' (fires only on real changes), so tapping into the field to type does
// NOT dismiss it by accident — the picker survives until a character lands.
elements.userInput?.addEventListener('input', () => closeAccentPicker());

// ---------------------------------------------------------------------------
// Accent picker for tapped vowels (touch devices lack an accent long-press).
// One picker at a time. It stays put on purpose — no timeout, no dismiss on
// tapping away — and is closed only by: picking the accent, pressing ✕,
// typing another letter, or tapping any other tile. It upgrades the trailing
// letter only if that is still the one just tapped.
// ---------------------------------------------------------------------------

const ACCENTED_FORMS = { A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' };

let accentPickerEl = null;

export function closeAccentPicker() {
    if (accentPickerEl) { accentPickerEl.remove(); accentPickerEl = null; }
}

export function showAccentPicker(baseChar) {
    const accentChar = ACCENTED_FORMS[baseChar];
    if (!accentChar) return;   // consonants (and Ñ) carry no accents

    closeAccentPicker();       // single instance: a newer tap replaces the old one

    const picker = document.createElement('div');
    picker.className = 'accent-picker';
    picker.setAttribute('role', 'group');
    picker.setAttribute('aria-label', `Acentuar ${baseChar}`);

    const hint = document.createElement('span');
    hint.className = 'accent-picker-hint';
    hint.textContent = '¿Con tilde?';

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'accent-pick-btn';
    pickBtn.textContent = `${baseChar} \u2192 ${accentChar}`;
    pickBtn.addEventListener('click', () => {
        applyAccentToLastLetter(baseChar, accentChar);
        closeAccentPicker();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'accent-picker-close';
    closeBtn.textContent = '\u2715';
    closeBtn.setAttribute('aria-label', 'Cerrar');
    closeBtn.addEventListener('click', closeAccentPicker);

    picker.append(hint, pickBtn, closeBtn);
    document.body.appendChild(picker);
    accentPickerEl = picker;

    // Dock the picker just left of the answer field so it sits beside where
    // the player types. If there is no room (very narrow viewports), fall
    // back to floating above the controls bar.
    const group = elements.controlsContainer?.querySelector('.input-group');
    let placed = false;
    if (group) {
        const r = group.getBoundingClientRect();
        const left = Math.round(r.left - picker.offsetWidth - 10);
        if (left >= 4) {
            const top = Math.round(r.top + r.height / 2 - picker.offsetHeight / 2);
            picker.style.left = `${left}px`;
            picker.style.top = `${Math.max(8, Math.min(window.innerHeight - picker.offsetHeight - 8, top))}px`;
            placed = true;
        }
    }
    if (!placed) {
        const topHint = group ? Math.round(group.getBoundingClientRect().top - picker.offsetHeight - 12)
                              : Math.round(window.innerHeight * 0.35);
        // margin-based centring so the pop animation's transform can't fight it
        picker.style.left = '50%';
        picker.style.marginLeft = `-${Math.round(picker.offsetWidth / 2)}px`;
        picker.style.top = `${Math.max(8, topHint)}px`;
    }

    // No timeout / tap-away dismissal on purpose: the picker waits until the
    // player acts again (see the input listener below and tile taps).
}

function applyAccentToLastLetter(baseChar, accentChar) {
    const inputEl = elements.userInput;
    if (!inputEl) return;

    const chars = [...(inputEl.value || '')];
    const last = chars.at(-1);
    // Only upgrade when the tapped letter is still trailing; otherwise the
    // player has typed ahead and we silently do nothing.
    if (!last || normalizePoolChar(last) !== baseChar) return;

    chars[chars.length - 1] = /[a-z]/.test(last)
        ? accentChar.toLowerCase()
        : accentChar;
    inputEl.value = chars.join('');
    inputEl.focus();
    // Re-run dimming/sanitizing so the accented glyph is accounted for.
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
}

export function showVowelSelection() {
    elements.contentArea.innerHTML = `
        <div class="centered-panel">
            <h3>Elige el número de vocales:</h3>
            <div class="vowel-choice-row">
                <button class="vowel-btn" data-count="3">3</button>
                <button class="vowel-btn" data-count="4">4</button>
                <button class="vowel-btn" data-count="5">5</button>
                <button class="vowel-btn" data-count="6">6</button>
            </div>
        </div>
    `;

    const buttons = elements.contentArea.querySelectorAll('.vowel-btn');
    buttons.forEach(btn => {
        btn.onclick = () => {
            const count = parseInt(btn.dataset.count);
            window.onVowelSelected(count);
        };
    });
}

// ---------------------------------------------------------------------------
// Modo Libre setup screens (user-chosen numbers / consonants)
// ---------------------------------------------------------------------------
export const FREE_NUMBER_POOL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 25, 50, 75, 100];

function renderFreeError(container, error) {
    // Set via textContent so API details can never inject markup.
    if (!error) return;
    const el = document.createElement('p');
    el.className = 'free-error';
    el.textContent = error;
    container.insertBefore(el, container.children[1] || null);
}

export function showFreeCategoryChooser() {
    elements.contentArea.innerHTML = `
        <div class="free-setup">
            <h3>¿Qué quieres practicar?</h3>
            <p class="free-setup-sub">Tú eliges las cifras o letras.</p>
            <div class="free-choice-row">
                <button class="free-choice-btn" data-cat="numbers">🔢 Números</button>
                <button class="free-choice-btn" data-cat="letters">🔤 Letras</button>
            </div>
        </div>
    `;
    elements.contentArea.querySelectorAll('.free-choice-btn').forEach(btn => {
        btn.onclick = () => window.onFreeCategoryPicked && window.onFreeCategoryPicked(btn.dataset.cat);
    });
}

export function showNumberSelectionScreen({ onConfirm, error = "", initial = null } = {}) {
    const selection = [];
    // Prefill with the last tried combination so quick variations are one tap away.
    if (initial && Array.isArray(initial.numbers)) {
        for (const v of initial.numbers.slice(0, 6)) {
            if (selection.length < 6 && FREE_NUMBER_POOL.includes(v)) selection.push(v);
        }
    }
    elements.contentArea.innerHTML = `
        <div class="free-setup">
            <h3>Elige tus 6 cifras</h3>
            <p class="free-setup-sub">Pulsa para añadir una cifra (se permiten repeticiones, como en el programa).</p>
            <div id="free-pool" class="free-pool"></div>
            <div id="free-selection" class="free-selection"></div>
            <div id="free-counter" class="free-counter"></div> <!-- filled by refresh() -->
            <div class="free-target-row">
                <input type="number" id="free-target-input" min="1" max="999" step="1" placeholder="Objetivo (p. ej. 748)">
                <button id="free-numbers-play" disabled>Jugar</button>
                <button type="button" id="free-numbers-clear" class="free-clear-btn">Limpiar</button>
            </div>
            <button id="free-back-to-chooser" class="free-link-btn">← Tipos de ronda</button>
        </div>
    `;
    document.getElementById('free-back-to-chooser').onclick =
        () => window.onFreeBackToChooser && window.onFreeBackToChooser();

    renderFreeError(elements.contentArea.querySelector('.free-setup'), error);

    const poolEl = document.getElementById('free-pool');
    const selEl = document.getElementById('free-selection');
    const counterEl = document.getElementById('free-counter');
    const targetInput = document.getElementById('free-target-input');
    const playBtn = document.getElementById('free-numbers-play');
    // Limpiar: wipe picks + target in place (no detour via the level-1 chooser).
    document.getElementById('free-numbers-clear').onclick = () => {
        selection.length = 0;
        targetInput.value = "";
        refresh();
    };

    const refresh = () => {
        counterEl.innerText = `${selection.length} / 6 seleccionadas`;
        selEl.innerHTML = selection
            .map((v, i) => `<button class="free-token" data-idx="${i}" title="Quitar">${v} ×</button>`)
            .join('');
        selEl.querySelectorAll('.free-token').forEach(tok => {
            tok.onclick = () => { selection.splice(Number(tok.dataset.idx), 1); refresh(); };
        });
        const t = Number(targetInput.value);
        playBtn.disabled = !(selection.length === 6 && Number.isInteger(t) && t >= 1 && t <= 999);
    };

    FREE_NUMBER_POOL.forEach(value => {
        const chip = document.createElement('div');
        chip.className = 'free-chip';
        chip.innerText = value;
        chip.onclick = () => { if (selection.length < 6) { selection.push(value); refresh(); } };
        poolEl.appendChild(chip);
    });

    targetInput.addEventListener('input', refresh);
    playBtn.onclick = () => {
        if (!playBtn.disabled && onConfirm) onConfirm(selection.slice(), Number(targetInput.value));
    };
    if (initial && initial.target != null) targetInput.value = String(initial.target);
    refresh();
}

export function showLetterSelectionScreen({ onConfirm, error = "", initialLetters = "" } = {}) {
    // Placeholder: a fresh random example that always obeys the rules —
    // 3–6 vowels plus just enough consonants to total exactly 10 letters.
    const makeExample = () => {
        const VOWELS = ['A', 'E', 'I', 'O', 'U'];
        const CONSONANTS = [...'BCDFGHJKLMNPQRSTVWXYZÑ'];
        const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
        const nVowels = 3 + Math.floor(Math.random() * 4); // 3, 4, 5 or 6
        const letters = [];
        for (let i = 0; i < nVowels; i++) letters.push(pick(VOWELS));
        while (letters.length < 10) letters.push(pick(CONSONANTS));
        // Fisher–Yates so vowels don't clump at the front like they always do.
        for (let i = letters.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [letters[i], letters[j]] = [letters[j], letters[i]];
        }
        return letters.join('');
    };

    elements.contentArea.innerHTML = `
        <div class="free-setup">
            <h3>Tus letras</h3>
            <p class="free-setup-sub">Escribe hasta 10 letras — vocales y consonantes mezcladas, como en el programa.</p>
            <input type="text" id="free-letters-input" placeholder="p. ej. ${makeExample()}" maxlength="10" autocomplete="off" spellcheck="false">
            <p id="free-letters-hint" class="free-counter"></p>
            <div class="free-target-row">
                <button type="button" id="free-letters-play" disabled>Jugar</button>
                <button type="button" id="free-letters-clear" class="free-clear-btn">Limpiar</button>
                <button type="button" id="free-back-to-chooser" class="free-link-btn">← Tipos de ronda</button>
            </div>
        </div>
    `;

    renderFreeError(elements.contentArea.querySelector('.free-setup'), error);
    const input = document.getElementById('free-letters-input');
    const hint = document.getElementById('free-letters-hint');
    const playBtn = document.getElementById('free-letters-play');
    if (initialLetters) input.value = initialLetters;

    // Any mix of vowels and consonants, 5–10 letters (the dictionary's minimum
    // word length is 5, so shorter sets could never form a valid answer).
    const cleanLetters = () => (input.value || '').toUpperCase().replace(/\s+/g, '');
    const stateOf = () => {
        const s = cleanLetters();
        if (s.length && ![...s].every(c => /^[A-ZÑ]$/.test(c))) {
            return { ok: false, message: 'Solo letras (A-Z y Ñ), sin espacios ni acentos.' };
        }
        const vowels = [...s].filter(c => "AEIOU".includes(c)).length;
        if (vowels < 3 || vowels > 6) {
            return { ok: false, message: `Usa entre 3 y 6 vocales (tienes ${vowels}).` };
        }
        if (s.length > 10) return { ok: false, message: 'Máximo 10 letras en total.' };
        if (s.length < 5) return { ok: false, message: `Escribe al menos 5 letras (llevas ${s.length}).` };
        return { ok: true, message: `Listo — ${s.length} de 10 letras (${vowels} vocales).`, letters: s };
    };

    const refresh = () => {
        const st = stateOf();
        hint.innerText = st.message;
        playBtn.disabled = !st.ok;
    };

    document.getElementById('free-back-to-chooser').onclick =
        () => window.onFreeBackToChooser && window.onFreeBackToChooser();

    // Limpiar: empty the field in place; validation state refreshes to "empty".
    document.getElementById('free-letters-clear').onclick = () => {
        input.value = "";
        refresh();
    };

    playBtn.onclick = () => {
        const st = stateOf();
        if (!st.ok) { hint.innerText = st.message; return; }
        if (onConfirm) onConfirm(st.letters);
    };

    input.addEventListener('input', refresh);
    refresh();
    input.focus();
}