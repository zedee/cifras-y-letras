// game.js - Handles state, logic, and API calls
import { Apiservice } from './apiservice.js';
import * as renderer from './renderer.js';
import * as Sequences from './sequences.js';

// Game State
export const state = {
    score: 0,
    powerPoints: 0,
    currentRound: 0,
    currentRoundType: "numbers", // NEW: Explicitly track the type
    timer: 0,
    timerInterval: null,
    isLoading: false,
    isPaused: false,
    currentData: null,
    solutionSteps: [],
    free_mode: false,           // live DOM read is authoritative (freeModeEnabled())
    free_preferred: null,      // 'numbers' | 'letters' | 'alternate'
    free_last_category: null,  // last round played in the free loop
    currentFreeCategory: null, // category of the round currently in play
    free_last_numbers: null,   // {numbers, target} — prefill for the picker
    free_last_letters: null    // {consonants, vowelCount} — prefill for the input
};

// Number Round Interaction State
let currentNumbers = []; 
let selectedA = null;   
let selectedB = null;   
let selectedOp = null;  
let calculationHistory = []; 

const numberShowDelay = 250;

// Helper
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// Round timer (game-rules.md: 40 s for numbers, 30 s for letters)
// ---------------------------------------------------------------------------
const ROUND_TIME_LIMITS = { numbers: 40, letters: 30 };
const TIMER_TICK_MS = 1000;

function timersEnabled() {
    const el = document.getElementById('timers_toggle');
    return !el || el.checked;
}

// ---------------------------------------------------------------------------
// End-of-round solution steps
// Shown whenever the engine found an exact route to the target — regardless of
// whether the player actually hit it (exact hit, close miss or time-out).
// ---------------------------------------------------------------------------
const SOLUTION_READ_TIME = 10; // seconds to read the steps before auto-advancing
let solutionCountdownInterval = null;

function solutionStepsEnabled() {
    const el = document.getElementById('show_solution_toggle');
    return !el || el.checked;
}

export function dismissSolutionOverlay() {
    if (solutionCountdownInterval) {
        clearInterval(solutionCountdownInterval);
        solutionCountdownInterval = null;
    }
    const overlay = document.getElementById('solution-overlay');
    if (overlay) overlay.classList.add('hidden');
}

// Shared reveal-modal machinery (countdown bar, pause toggle, skip/auto-advance).
// Used by BOTH the numbers optimal-trail modal and the letters word reveal so
// they behave identically; `.onclick` assignments (not addEventListener) mean
// re-binding replaces old listeners and can never accumulate across rounds.
function startModalCountdown(overlay, resolve) {
    const fillEl = document.getElementById('solution-countdown-fill');
    const skipBtn = document.getElementById('solution-skip-btn');
    const pauseBtn = document.getElementById('solution-pause-btn');
    let overlayPaused = false; // reset each time the overlay opens
    if (pauseBtn) pauseBtn.innerText = '⏸ Pausa';
    let remaining = SOLUTION_READ_TIME;

    const paintCountdown = () => {
        const ratio = Math.max(remaining, 0) / SOLUTION_READ_TIME;
        fillEl.style.width = (ratio * 100) + '%';
        skipBtn.innerText = remaining > 0 ? `Siguiente ronda (${remaining} s)` : 'Continuar ▶';
    };

    const closeOverlay = () => {
        if (solutionCountdownInterval) {
            clearInterval(solutionCountdownInterval);
            solutionCountdownInterval = null;
        }
        skipBtn.onclick = null;
        if (pauseBtn) pauseBtn.onclick = null;
        overlay.classList.add('hidden');
        resolve();
    };

    const togglePause = () => {
        overlayPaused = !overlayPaused;
        pauseBtn.innerText = overlayPaused ? '▶ Reanudar' : '⏸ Pausa';
        overlay.classList.toggle('countdown-paused', overlayPaused);
    };

    const tickCountdown = () => {
        if (overlayPaused || state.isPaused) return; // Freeze while paused.
        remaining -= 1;
        paintCountdown();
        if (remaining <= 0) closeOverlay();
    };

    skipBtn.onclick = closeOverlay;
    if (pauseBtn) pauseBtn.onclick = togglePause;
    paintCountdown();
    solutionCountdownInterval = setInterval(tickCountdown, 1000);
}

export function showSolutionOverlay(wasExact = false) {
    const overlay = document.getElementById('solution-overlay');
    if (!overlay) return Promise.resolve(); // Markup missing: never block progression.

    return new Promise(resolve => {
        dismissSolutionOverlay(); // Clean any previous countdown before starting.

        const steps = Array.isArray(state.currentData?.steps) ? state.currentData.steps : [];
        const target = state.currentData?.target;
        const solvable = Boolean(state.currentData?.solvable_exact);
        const titleEl = document.getElementById('solution-title');
        const listEl = document.getElementById('solution-steps');
        const subtitleEl = document.getElementById('solution-subtitle');

        const stepHtml = steps.map(s => `<li>${s.expr} = <strong>${s.result}</strong></li>`).join('');

        if (!solvable) {
            // No exact route existed for this round: say so plainly, and still
            // show the closest trail the engine could find (if any).
            titleEl.innerText = steps.length ? 'La mejor aproximación posible:' : 'Sin solución exacta';
            subtitleEl.innerText = 'No se podía conseguir el número exacto con estas cifras.';
            listEl.innerHTML = stepHtml;
        } else if (steps.length === 0) {
            // The target was already one of the original numbers.
            titleEl.innerText = '¡Objetivo sin operaciones!';
            subtitleEl.innerText = `Uno de tus números ya era ${target}.`;
            listEl.innerHTML = '';
        } else if (wasExact) {
            titleEl.innerText = '¡Objetivo alcanzado!';
            subtitleEl.innerText = `Así llegabas a ${target}:`;
            listEl.innerHTML = stepHtml;
        } else {
            titleEl.innerText = 'La solución óptima era:';
            subtitleEl.innerText = `Se podía obtener el número ${target} de esta manera:`;
            listEl.innerHTML = stepHtml;
        }

        // Green for an achieved goal; amber when revealing the answer after a miss or timeout.
        titleEl.classList.toggle('solution-title-miss', !wasExact);

        overlay.classList.remove('hidden');

        startModalCountdown(overlay, resolve);
    });
}

// Letters round: reveal the possible words in the SAME modal style as the
// numbers trail (countdown bar, pause, skip). When no word at all could be
// formed from the tiles, says so plainly instead of leaving an empty card.
export function showWordSuggestionsModal(suggestions = []) {
    const overlay = document.getElementById('solution-overlay');
    if (!overlay) return Promise.resolve(); // Markup missing: never block progression.

    dismissSolutionOverlay(); // Clean any previous countdown before starting.

    // Longest first, then alphabetical — a tidy reveal, not DB row order.
    const sorted = [...suggestions].sort(
        (a, b) => b.length - a.length || a.localeCompare(b)
    );

    const titleEl = document.getElementById('solution-title');
    const subtitleEl = document.getElementById('solution-subtitle');
    const listEl = document.getElementById('solution-steps');
    listEl.classList.remove('word-reveal');

    if (sorted.length === 0) {
        titleEl.innerText = 'Ronda de letras';
        titleEl.classList.add('solution-title-miss'); // amber: nothing was possible
        subtitleEl.innerText = 'No se podía formar ninguna palabra con esas letras.';
        listEl.innerHTML = '';
    } else {
        titleEl.innerText = 'Posibles palabras con esas letras:';
        titleEl.classList.toggle('solution-title-miss', false);
        subtitleEl.innerText = 'Una por longitud, de mayor a menor:';
        // Word + letter count, e.g. "mengano (7)".
        listEl.innerHTML = sorted.map(w =>
            `<li>${w} <span class="word-count">(${w.length})</span></li>`
        ).join('');
        listEl.classList.add('word-reveal'); // unnumbered: these are words, not steps
    }

    overlay.classList.remove('hidden');
    return new Promise(resolve => startModalCountdown(overlay, resolve));
}

export function startRoundTimer(seconds) {
    stopRoundTimer();
    state.roundOver = false;
    state.timerRemaining = seconds;
    state.roundTimeLimit = seconds;
    showTimeBar(true);
    updateTimerDisplay();
    state.timerInterval = setInterval(tickTimer, TIMER_TICK_MS);
}

function tickTimer() {
    if (state.isPaused || state.roundOver) return; // freeze while paused/finished
    if (state.timerRemaining <= 0) return;
    state.timerRemaining -= 1;
    updateTimerDisplay();
    if (state.timerRemaining <= 0) {
        stopRoundTimer();
        handleTimeUp();
    }
}

// Timer shows plain seconds only (rounds always run in whole seconds).
function formatSeconds(totalSeconds) {
    return String(Math.max(Math.round(totalSeconds), 0));
}

function updateTimerDisplay() {
    if (renderer.elements.timer) {
        renderer.elements.timer.innerText = state.isPaused
            ? '--'
            : formatSeconds(state.timerRemaining);
    }
    const wrap = document.getElementById('time-bar-wrapper');
    const fill = document.getElementById('time-bar-fill');
    if (!wrap || !fill) return;
    const total = state.roundTimeLimit || 1;
    const ratio = Math.max(state.timerRemaining, 0) / total;
    fill.style.width = (ratio * 100) + '%'; // genuinely dynamic: kept inline
    // Colour thresholds live in CSS classes instead of inline styles.
    fill.classList.toggle('bar-amber', ratio > 0.2 && ratio <= 0.45);
    fill.classList.toggle('bar-red', ratio > 0 && ratio <= 0.2);
    wrap.classList.toggle('timebar-low', ratio > 0 && ratio <= 0.2);
}

// Shows/hides the whole timer row (numeric seconds + bar together).
function showTimeBar(visible) {
    const row = document.getElementById('timer-row');
    if (row) row.classList.toggle('hidden', !visible);
}

export function stopRoundTimer() {
    if (state.timerInterval !== null) {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
    }
    showTimeBar(false);
}

function handleTimeUp() {
    // Practice Mode: a time-out changes nothing about the round itself — no
    // lock, no advance, no scoring impact. Just a brief notice, then play on.
    if (state.practice_mode) {
        renderer.showToast('¡Tiempo agotado! Puedes seguir practicando.');
        return;
    }

    state.roundOver = true;
    renderer.elements.userInput.disabled = true;
    renderer.elements.actionBtn.disabled = true;
    if (state.currentRoundType === "numbers") {
        renderer.setInteractionUIVisibility(false);
    }
    renderer.showFeedback('¡Tiempo agotado!', `Puntos actuales: ${state.score}.`);

    // Even without an answer, reveal the optimal trail when one existed.
    // Shown for EVERY numbers round (steps toggle on): exact hits get the
    // trail, unsolvable ones get an explanatory message + closest route.
    const canShowSteps = state.currentRoundType === "numbers" &&
        solutionStepsEnabled();

    if (canShowSteps) {
        setTimeout(() => showSolutionOverlay(false).then(advanceToNextRound), 800);
    } else {
        setTimeout(advanceToNextRound, 2000);
    }
}

export function setPaused(isPaused) {
    state.isPaused = isPaused;
    const container = document.getElementById('game-container');
    if (container) container.classList.toggle('paused', isPaused);
    updateTimerDisplay();
}

// Shared end-of-round flow (used by submitAnswer and handleTimeUp).
function advanceToNextRound() {
    renderer.setInput("", false);

    if (freeModeEnabled()) {
        startFreeSetup(); // Same category as the round just played ('alternate' flips it)
        return;
    }

    if (state.practice_mode) {
        state.currentRound++;
        renderer.setRoundInfo("Ronda " + state.currentRound, "Cargando...", "");
        setTimeout(() => {
            startGame(); 
        }, 1000);
    } else {
        if (state.currentRound > 6) {
            alert("¡Juego Terminado!");
            location.reload();
        } else {
            state.currentRound++;
            renderer.setRoundInfo("Ronda " + state.currentRound, "Cargando...", "");
            setTimeout(() => {
                startGame(); 
            }, 1000);
        }
    }
}

export async function loadInitialScore() {
    const data = await Apiservice.fetchScore();
    if (data) {
        state.score = data.main_score;
        state.powerPoints = data.power_points;
        renderer.updateScore(state.score, state.powerPoints);
    }
}

export async function resetScore() {
    const data = await Apiservice.resetScore();
    if (data) {
        state.score = data.main_score;
        state.powerPoints = data.power_points;
        renderer.updateScore(state.score, state.powerPoints);
    }
}

// Selection model: an ordered list of up to two chips (first-picked is operand A).
// - Clicking an unhighlighted chip appends it.
// - Clicking a highlighted chip TOGGLES IT OFF (the other keeps its slot,
//   preserving relative order, e.g. removing A promotes B to A).
// - With both slots full, clicking a third chip starts over with just it
//   (same as the previous behaviour).
export function handleChipClick(index) {
    if (state.roundOver || currentNumbers[index].isUsed) return;

    let sel = [selectedA, selectedB].filter(v => v !== null);

    if (sel.includes(index)) {
        sel = sel.filter(v => v !== index);      // toggle off
    } else if (sel.length < 2) {
        sel.push(index);                          // append
    } else {
        sel = [index];                            // both full: restart with this one
    }

    selectedA = sel[0] ?? null;
    selectedB = sel[1] ?? null;
    renderer.renderChips(currentNumbers, selectedA, selectedB);
}

export function selectOperation(op) {
    if (state.roundOver) return;
    selectedOp = op;
    renderer.setOpBtnActive(op);
}

export function addCalculation() {
    if (state.roundOver) return;
    if (selectedA === null || selectedB === null || selectedOp === null) {
        alert("Selecciona dos números y una operación.");
        return;
    }

    const valA = currentNumbers[selectedA].value;
    const valB = currentNumbers[selectedB].value;
    let result = 0;

    switch (selectedOp) {
        case '+': result = valA + valB; break;
        case '-': result = Math.abs(valA - valB); break;
        case '*': result = valA * valB; break;
        case '/': result = (valB !== 0 && valA % valB === 0) ? valA / valB : null; break;
    }

    if (result === null || result === 0) {
        alert("Operación no válida o resultado no es entero.");
        return;
    }

    currentNumbers[selectedA].isUsed = true;
    currentNumbers[selectedB].isUsed = true;
    
    const stepStr = `${valA} ${selectedOp} ${valB} = ${result}`;
    calculationHistory.push({
        stepStr, valA, valB, valA_idx: selectedA, valB_idx: selectedB, result
    });
    
    renderer.updateHistory(calculationHistory);

    currentNumbers.push({
        value: result,
        id: Date.now().toString(),
        isUsed: false
        // isOriginal is undefined/false here, so it goes to the bottom row automatically
    });

    if (state.currentRoundType === "numbers") {
        renderer.setInput(result, true, "computed");
    }

    selectedA = null;
    selectedB = null;
    selectedOp = null;
    renderer.setOpBtnNone();
    renderer.renderChips(currentNumbers, null, null, true); // Force rebuild because list changed
}

export function removeCalculation() {
    if (calculationHistory.length === 0) return;

    const lastEntry = calculationHistory.pop();
    currentNumbers[lastEntry.valA_idx].isUsed = false;
    currentNumbers[lastEntry.valB_idx].isUsed = false;
    currentNumbers.pop();
    
    renderer.updateHistory(calculationHistory);
    renderer.renderChips(currentNumbers, null, null, true); // Force rebuild because list changed
}

// ---------------------------------------------------------------------------
// Shared round renderers (used by normal/practice AND Modo Libre flows)
// ---------------------------------------------------------------------------
async function playNumbersRound(data, roundLabel) {
    state.currentRoundType = "numbers"; // UPDATE STATE
    state.currentData = data;
    state.solutionSteps = Array.isArray(data.steps) ? data.steps : [];

    renderer.setRoundInfo(roundLabel, "Logra el número objetivo con las cifras dadas.",
                          "Usa los botones para realizar cálculos.");

    const targetNumberDiv = renderer.createTargetNumber(data.target);
    const freeRun = freeModeEnabled();
    if (freeRun) {
        // Known values, no theatrics: the real number is visible immediately.
        renderer.setTargetVisibility(targetNumberDiv, true);
    } else {
        // The target spins random digits while the figures appear.
        renderer.startTargetFlicker(targetNumberDiv, data.target);
    }
    renderer.setTargetVisibility(document.getElementById('numbers-grid-wrapper'), true);

    currentNumbers = data.numbers.map((val, idx) => ({
        value: val,
        id: `n-${idx}`,
        isUsed: false,
        isOriginal: true
    }));

    // Free mode: figures appear instantly (no staggered reveal).
    await renderer.animateNumbers(currentNumbers, freeRun ? 0 : numberShowDelay);
    if (!freeRun) renderer.settleTarget(targetNumberDiv, data.target); // lock in + pop
    if (freeModeEnabled()) attachFreeBackButton();

    // No clock in Free Mode; practice/normal honour the toggle (a practice
    // time-out is advisory only — see handleTimeUp).
    if (!freeModeEnabled() && timersEnabled()) {
        startRoundTimer(ROUND_TIME_LIMITS.numbers);
    } else {
        stopRoundTimer();
    }

    // Every path must re-show the answer row (Modo Libre used to leave it hidden).
    renderer.toggleControls(true);

    // Modo Directo hides Enviar entirely (TV-side practice, no submission).
    // The toggle form restores the button automatically on normal rounds.
    renderer.elements.actionBtn.classList.toggle('hidden', !!freeRun);
    if (freeRun) {
        renderer.elements.actionBtn.disabled = true; // inert even if ever re-shown
        renderer.elements.inputHint.textContent =
            'Modo Directo: aquí no se envía nada — comprueba tú el resultado con el programa.';
    }
}

async function playLetterRound(data, roundLabel) {
    state.currentRoundType = "letters"; // UPDATE STATE
    state.currentData = data;
    renderer.clearContent();
    renderer.setRoundInfo(roundLabel, "Forma la palabra más larga con estas letras.",
                          "Escribe la palabra más larga que puedas formar.");
    renderer.renderLetters(data.letters);
    renderer.setInteractionUIVisibility(false);
    if (freeModeEnabled()) attachFreeBackButton();

    // Real-time dimming of unused letters (listener attached only once)
    const inputEl = document.getElementById('user-input');
    if (inputEl && !inputEl.dataset.dimAttached) {
        inputEl.addEventListener('input', (e) => {
            renderer.dimLetters(e.target.value);
        });
        inputEl.dataset.dimAttached = '1';
    }

    // Practice mode honours the toggle too; its time-out only notifies.
    if (!freeModeEnabled() && timersEnabled()) {
        startRoundTimer(ROUND_TIME_LIMITS.letters);
    } else {
        stopRoundTimer();
    }

    // Every path must re-show the answer row (Modo Libre used to leave it hidden).
    renderer.toggleControls(true);

    const freeRunLetters = freeModeEnabled();
    renderer.elements.actionBtn.classList.toggle('hidden', freeRunLetters);
    if (freeRunLetters) {
        // No submission in Modo Directo: button gone, typing stays for practice.
        renderer.elements.actionBtn.disabled = true; // inert even if ever re-shown
        renderer.elements.inputHint.textContent =
            'Modo Directo: aquí no se envía nada — escribe y comprueba tú con el programa.';
    }
}

// ---------------------------------------------------------------------------
// Modo Libre — user-chosen numbers/consonants, no timer, looped setups
// ---------------------------------------------------------------------------
// Selected play mode: "normal" | "practice" | "directo". Default when the DOM
// is not ready (or a stray value) is "normal", never free mode.
export function selectedMode() {
    const el = document.querySelector('input[name="mode_select"]:checked');
    return el ? el.value : "normal";
}

function freeModeEnabled() {
    return selectedMode() === "directo";
}

// Small "Volver" control shown during a Modo Libre round so the player can
// bail out to the setup screen (score untouched — that's what the header's
// Empezar/Reiniciar is for).
function attachFreeBackButton() {
    // Parked at the bottom of the controls stack — directly under #input-hint,
    // where players naturally look after an attempt. Falls back to content-area
    // only if the controls container is somehow absent.
    const host = renderer.elements.controlsContainer || renderer.elements.contentArea;
    if (!host || document.getElementById('free-back-btn')) return;
    const backBtn = document.createElement('button');
    backBtn.id = 'free-back-btn';
    backBtn.className = 'free-link-btn';
    backBtn.textContent = '\u21a9 Volver a la selecci\u00f3n';
    backBtn.onclick = () => window.onFreeRoundCancel && window.onFreeRoundCancel();
    host.appendChild(backBtn);
}

window.onFreeCategoryPicked = (category) => {
    state.free_preferred = category; // "numbers" | "letters"
    // Fresh pick from the level-1 chooser resets leftovers from previous free
    // sessions, so choosing Números/Letras always starts clean.
    state.free_last_numbers = null;
    state.free_last_letters = null;
    startFreeSetup();
};

// Bail out of the round in play: back to its setup screen, score intact.
window.onFreeRoundCancel = () => {
    stopRoundTimer(); // no clock should be running, but be defensive
    dismissSolutionOverlay();
    startFreeSetup(state.currentFreeCategory || state.free_last_category || "numbers");
};

// From a setup screen back to the category chooser.
window.onFreeBackToChooser = () => {
    renderer.clearContent();
    hideNumbersUI();
    renderer.setRoundInfo(
        "Modo Libre",
        "Elige tus cifras o letras, como en el programa.",
        "Sin reloj: repite las rondas que quieras mientras ves la TV."
    );
    renderer.showFreeCategoryChooser();
};

function nextFreeCategory() {
    // The chooser offers only Números / Letras now ('alternate' was removed).
    return state.free_preferred || "numbers";
}

// numbers-grid-wrapper (#number-interaction-ui included) and controls-container
// all live outside content-area — clearContent() cannot hide them, so every path
// that (re-)shows a setup screen must call this or stale calc controls linger.
function hideNumbersUI() {
    renderer.setInteractionUIVisibility(false);               // history + ± ÷ × ÷ + añadir/borrar
    renderer.setTargetVisibility(document.getElementById('numbers-grid-wrapper'), false);
}

export function startFreeSetup(forcedCategory = null, errorMessage = "") {
    const category = forcedCategory || nextFreeCategory();
    renderer.toggleControls(false); // hide the answer row on every setup screen
    renderer.clearContent();
    hideNumbersUI(); // also covers cancel-mid-round / advance-after-numbers paths
    if (category === "numbers") {
        renderer.setRoundInfo("Modo Libre: Números", "Elige tus seis cifras y el número objetivo.",
                              "Sin reloj — tómate tu tiempo.");
        renderer.showNumberSelectionScreen({
            onConfirm: handleFreeNumbersSetup,
            error: errorMessage,
            initial: state.free_last_numbers // prefill last try for quick variations
        });
    } else {
        renderer.setRoundInfo("Modo Libre: Letras", "Escribe tus consonantes y elige las vocales.",
                              "Sin reloj — tómate tu tiempo.");
        renderer.showLetterSelectionScreen({
            onConfirm: handleFreeLettersSetup,
            error: errorMessage,
            initialLetters: (state.free_last_letters && typeof state.free_last_letters.letters === "string")
                ? state.free_last_letters.letters : ""
        });
    }
}

async function handleFreeNumbersSetup(numbers, target) {
    renderer.setLoading(true, "Calculando la mejor solución...");
    try {
        const data = await Apiservice.fetchFreeStartNumbers(numbers, target);
        state.free_last_category = "numbers";
        state.currentFreeCategory = "numbers";
        state.free_last_numbers = { numbers, target };
        // The spinner lives inside content-area and nothing else clears it on
        // this path: wipe it (plus leftover setup markup) before playing.
        renderer.setLoading(false);
        renderer.setInput("", false); // no stale computed value from last round
        renderer.clearContent();
        await playNumbersRound(data, "Modo Libre: Números — objetivo " + data.target);
    } catch (e) {
        console.error(e);
        renderer.setLoading(false);
        startFreeSetup("numbers", e.message || "Revisa la selección e inténtalo de nuevo.");
    }
}

async function handleFreeLettersSetup(letters) {
    renderer.setLoading(true, "Preparando letras...");
    try {
        const data = await Apiservice.fetchFreeLetters(letters);
        state.free_last_category = "letters";
        state.currentFreeCategory = "letters";
        state.free_last_letters = { letters };
        // Without this the success path would leave user-input/Enviar stuck on
        // disabled (setLoading(true) above): tile taps were rejected and the
        // answer field looked greyed-out/unusable. Numbers path already did it.
        renderer.setLoading(false);
        renderer.setInput("", false); // no stale text from the setup screen
        await playLetterRound(data, "Modo Libre: Letras");
    } catch (e) {
        console.error(e);
        renderer.setLoading(false);
        startFreeSetup("letters", e.message || "Revisa la selección e inténtalo de nuevo.");
    }
}

// True while a Modo Directo *session* is running (started via Empezar/Reiniciar),
// as opposed to the header checkbox merely being ticked. The analytics toggle
// in #game-display stays hidden until a session is live AND the box is checked.
let mododirectoActive = false;
export function isModoDirectoActive() { return mododirectoActive; }

function notifyStoreVisibility() {
    if (window.syncStoreVisibility) window.syncStoreVisibility();
}

/** True new session: header's "Empezar / Reiniciar" button uses this. It is
 *  the ONLY place that zeroes the points (and restarts from round 1), unlike
 *  the between-rounds flow, which must keep the running total intact. */
export async function startNewGame() {
    try {
        await resetScore();      // sync backend + local state to 0
    } catch (e) {
        // A dead/unreachable server must not strand the button: proceed with
        // a fresh session anyway (the header will show whatever is current).
        console.error("Score reset failed; starting fresh regardless:", e);
    }
    state.currentRound = 1;      // a fresh game always starts at round 1
    return startGame();
}

export async function startGame() {
    // NOTE: no score reset here on purpose. startGame() is also the
    // between-rounds continuation path (advanceToNextRound), and wiping the
    // points at every round transition is what made "Puntos" never grow.
    stopRoundTimer();
    dismissSolutionOverlay();
    state.roundOver = false;
    state.solutionSteps = [];

    // Capture Practice Mode settings from UI
    state.practice_mode = selectedMode() === "practice";
    state.preferred_round_type = document.getElementById('round_type_select').value;

    if (state.currentRound === 0) {
        state.currentRound = 1;
        state.timer = 40;
        state.isPaused = false; 
    }

    // --- Modo Libre: custom picks, no timer, looped setup screens ---
    if (freeModeEnabled()) {
        renderer.clearContent();
        renderer.setInteractionUIVisibility(false);
        // The grid wrapper lives OUTSIDE content-area, so clearContent() never
        // touched it: hide it explicitly or it lingers over the setup screens.
        renderer.setTargetVisibility(document.getElementById('numbers-grid-wrapper'), false);
        state.currentData = null;
        calculationHistory = [];
        selectedA = null;
        selectedB = null;
        selectedOp = null;
        renderer.setRoundInfo("Modo Libre",
                              "Elige tus cifras o letras, como en el programa.",
                              "Sin reloj: repite las rondas que quieras mientras ves la TV.");
        renderer.toggleControls(false); // no answer row while setup screens are up
        mododirectoActive = true;
        notifyStoreVisibility();
        renderer.showFreeCategoryChooser();
        return;
    }

    mododirectoActive = false; // fresh non-free session (also covers toggling it off)
    notifyStoreVisibility();

    renderer.setLoading(true, "Cargando...");
    state.currentData = null; 
    
    renderer.clearContent();
    renderer.setInteractionUIVisibility(false);
    calculationHistory = [];
    selectedA = null;
    selectedB = null;
    selectedOp = null;
    
    // While the vowel-count chooser is up, the answer input must stay hidden;
    // onVowelSelected re-shows it once the letters actually start.
    let awaitingVowelChoice = false;

    try {
        // Determine next round type
        let nextRoundType = "";
        if (state.practice_mode) {
            if (state.preferred_round_type === "numbers") nextRoundType = "numbers";
            else if (state.preferred_round_type === "letters") nextRoundType = "letters";
            else nextRoundType = "both";
        } else {
            nextRoundType = (state.currentRound % 2 !== 0) ? "numbers" : "letters";
        }

        if (nextRoundType === "numbers") {
            const data = await Apiservice.fetchStartNumbers();
            await playNumbersRound(data, "Ronda " + state.currentRound + ": Números");

        } else {
            state.currentRoundType = "letters"; // UPDATE STATE
            // Hide number grids
            renderer.setTargetVisibility(document.getElementById('numbers-grid-wrapper'), false);

            // Handle Vowel Selection flow
            renderer.setRoundInfo(
                "Ronda " + state.currentRound + ": Letras",
                "Forma la palabra más larga con estas letras.",
                "Elige el número de vocales antes de empezar."
            );
            
            renderer.showVowelSelection();
            awaitingVowelChoice = true;
            renderer.toggleControls(false); // hide input until a count is picked

        }
    } catch (e) {
        console.error(e);
        renderer.setLoading(false, "Error al cargar la ronda. Reintenta.");
    } finally {
        renderer.setLoading(false);
        renderer.setInput("", false);
        if (!awaitingVowelChoice) renderer.toggleControls(true);
    }
}

// Global handler for vowel selection to bridge renderer -> game
window.onVowelSelected = async (vowelCount) => {
    renderer.clearContent();
    renderer.setRoundInfo(
        "Ronda " + state.currentRound + ": Letras",
        "Forma la palabra más larga con estas letras.",
        "Elige el número de vocales antes de empezar."
    );

    try {
        const data = await Apiservice.fetchStartLetters(vowelCount);
        await playLetterRound(data, "Ronda " + state.currentRound + ": Letras");
        // Vowels are set — the answer input (and Enviar) becomes available now.
        renderer.toggleControls(true);
    } catch (e) {
        console.error(e);
        renderer.setLoading(false, "Error al generar letras. Reintenta.");
        // Controls stay hidden on failure: there is no round to answer yet.
    }
};

export async function submitAnswer() {
    if (state.roundOver) return;
    // Modo Directo never submits: the button is disabled on purpose and this
    // guard keeps any future caller from sneaking a scoring round-trip through.
    if (freeModeEnabled()) return;
    let finalValue = null;
    
    // USE currentRoundType INSTEAD OF % 2
    if (state.currentRoundType === "numbers") {
        if (calculationHistory.length > 0) {
            finalValue = calculationHistory[calculationHistory.length - 1].result;
        }
    } else {
        finalValue = renderer.getInputValue();
    }

    if (!finalValue) {
        alert("Por favor, completa la operación o introduce una palabra.");
        return;
    }

    renderer.setLoading(true, "Enviando respuesta...");

    try {
        let scoreData;
        if (state.currentRoundType === "numbers") {
            scoreData = await Apiservice.submitNumbers({
                user_value: finalValue,
                target: state.currentData?.target,
                best_val: state.currentData?.best_val 
            });
        } else {
            scoreData = await Apiservice.submitLetters({
                word: finalValue,
                letters: state.currentData?.letters
            });
        }
        
        const oldScore = state.score;
        state.score = scoreData.main_score;
        renderer.updateScore(state.score, state.powerPoints);
                stopRoundTimer(); // freeze the clock once the answer is in

        // Analytics: when "Guardar secuencias" is checked, buffer the input
        // sequence in the browser (primary sink; exported as JSON via app.js)
        // and mirror it to the server best-effort.
        const storeToggle = document.getElementById('store_sequences_toggle');
        if (storeToggle && storeToggle.checked) {
            const mode = freeModeEnabled() ? 'libre' : 'normal';
            let seqPayload;
            if (state.currentRoundType === 'numbers') {
                seqPayload = { mode: mode, round_type: 'numbers', target: state.currentData && state.currentData.target,
                               numbers: currentNumbers.map(function (n) { return n.value; }),
                               history: JSON.stringify(calculationHistory), user_value: finalValue };
            } else {
                seqPayload = { mode: mode, round_type: 'letters',
                               given: (state.currentData && state.currentData.letters) || [], word: finalValue };
            }
            seqPayload.ts = new Date().toISOString();
            Sequences.record(seqPayload);                                  // local buffer (localStorage)
            if (window.refreshSequencesCount) window.refreshSequencesCount(); // keep the header badge fresh
            Apiservice.storeSequence(seqPayload).catch(function () {});     // optional server mirror, never blocking
        }

        let headline = "";
        let secondary = "";
        const pointsWon = state.score - oldScore;
        if (state.currentRoundType === "numbers") {
            const target = state.currentData?.target;
            const diff = Math.abs(target - finalValue);
            if (diff === 0) headline = "¡Exacto! ¡Increíble!";
            else if (diff <= 5) headline = "¡Casi! Estás muy cerca.";
            else headline = "Sigue intentándolo.";
            secondary = `Puntos actuales: ${state.score}.`;
        } else {
            // Letters: judge first, points second — never the old blended
            // "¡Buen intento! Has ganado 0 puntos" for wrong words.
            if (pointsWon > 0) {
                headline = "¡Bien! Palabra correcta.";
            } else if ((finalValue || "").trim().length < 5) {
                // The dictionary floor is 5 letters, so a shorter attempt can
                // never be "misspelled" — state the rule instead of the generic
                // "not in dictionary" message.
                headline = "Lo siento, pero la palabra debe de tener como mínimo 5 letras.";
            } else if (scoreData.word_status === "cannot-form") {
                // Valid dictionary word, but this round's tiles can't build it
                // (e.g. 'cruda' is fine, yet the rack lacks a D or a U).
                headline = "¡Casi! No se puede formar esa palabra con estas letras.";
            } else {
                headline = "¡Bien tirada! Pero la palabra no está en el diccionario.";
            }
            secondary = `Has ganado ${pointsWon} puntos.`;
        }

        // Feedback first in the play area…
        renderer.showFeedback(headline, secondary);

        // …then a reveal modal before advancing (same pacing for both types).
        if (state.currentRoundType === "numbers") {
            // The optimal trail whenever one existed and the steps toggle is on:
            // exact hits get the trail; misses/unsolvable get the amber reveal.
            const canShowSteps = solutionStepsEnabled();
            if (canShowSteps) {
                const wasExact = finalValue === state.currentData?.target;
                setTimeout(() => showSolutionOverlay(wasExact).then(advanceToNextRound), 700);
            } else {
                setTimeout(advanceToNextRound, 2500);
            }
        } else {
            // Letters: the possible words (or a plain "no words" note) in a modal.
            setTimeout(() => showWordSuggestionsModal(scoreData.suggestions || [])
                .then(advanceToNextRound), 700);
        }

    } catch (e) {
        console.error(e);
        renderer.setLoading(false, "Error al enviar respuesta.");
    }
}