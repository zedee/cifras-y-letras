// app.js - Entry point and Event Listeners
import * as game from './game.js';
import * as renderer from './renderer.js';
import * as Sequences from './sequences.js';

// Global handler for chip clicks (passed to renderer)
window.handleChipClick = game.handleChipClick;

// Initialization
window.addEventListener('DOMContentLoaded', async () => {
    await game.loadInitialScore();
    
    // Wire up buttons
    // Empezar/Reiniciar starts a NEW session (score reset + round 1); the
    // between-rounds flow keeps accumulating points.
    renderer.elements.startBtn.addEventListener('click', game.startNewGame);
    renderer.elements.actionBtn.addEventListener('click', game.submitAnswer);
    
    renderer.elements.pauseBtn.addEventListener('click', () => {
        game.setPaused(!game.state.isPaused);
    });

    // Timer switch: unchecking it mid-round stops the clock right away.
    const timersToggle = document.getElementById('timers_toggle');
    if (timersToggle) {
        timersToggle.addEventListener('change', (e) => {
            if (!e.target.checked) game.stopRoundTimer();
        });
    }

    // Palette theme: stored on <html data-theme>; '' = default hybrid palette.
    const paletteSelect = document.getElementById('palette_select');
    if (paletteSelect) {
        const savedTheme = localStorage.getItem('cyg_palette') || '';
        document.documentElement.dataset.theme = savedTheme; // '' removes it
        paletteSelect.value = savedTheme;
        paletteSelect.addEventListener('change', () => {
            const theme = paletteSelect.value;
            localStorage.setItem('cyg_palette', theme);
            document.documentElement.dataset.theme = theme;
        });
    }

    // "Guardar secuencias" toggle: remembered across sessions like the palette.
    const storeToggle = document.getElementById('store_sequences_toggle');
    if (storeToggle) {
        storeToggle.checked = localStorage.getItem('cyg_store_sequences') === '1';
        storeToggle.addEventListener('change', () => {
            localStorage.setItem('cyg_store_sequences', storeToggle.checked ? '1' : '');
        });
    }

    // Sequence buffer controls: live count + JSON export + clear. The count
    // also refreshes on every record (game.js calls this window hook).
    const seqCountEl = document.getElementById('sequences-count');
    const exportBtn = document.getElementById('export-sequences-btn');
    const clearBtn = document.getElementById('clear-sequences-btn');
    function refreshSeqUI() {
        const n = Sequences.count();
        if (seqCountEl) seqCountEl.textContent = n === 0
            ? 'Nada guardado todavía — activa la casilla y juega.'
            : n + (n === 1 ? ' secuencia guardada en el navegador' : ' secuencias guardadas en el navegador');
        if (exportBtn) exportBtn.disabled = n === 0;
    }
    window.refreshSequencesCount = refreshSeqUI;
    refreshSeqUI();
    if (exportBtn) {
        exportBtn.addEventListener('click', () => Sequences.downloadJson());
    }
    if (clearBtn) {
        clearBtn.addEventListener('click', () => { Sequences.clear(); refreshSeqUI(); });
    }

    // Play-mode radios are natively exclusive; they only need to keep the
    // analytics box in sync ("Guardar secuencias" shows for Modo En Directo only).
    const storeControlBox = document.getElementById('store-sequences-control');
    function syncStoreVisibility() {
        const directoOn = game.selectedMode() === "directo";
        const active = typeof game.isModoDirectoActive === 'function' ? game.isModoDirectoActive() : false;
        if (storeControlBox) storeControlBox.classList.toggle('hidden', !(directoOn && active));
    }
    const modeRadios = document.querySelectorAll('input[name="mode_select"]');
    modeRadios.forEach(r => r.addEventListener('change', syncStoreVisibility));
    syncStoreVisibility(); // initial state

    renderer.elements.addCalcBtn.addEventListener('click', game.addCalculation);
    renderer.elements.removeCalcBtn.addEventListener('click', game.removeCalculation);

    renderer.elements.opBtns.forEach(btn => {
        btn.addEventListener('click', () => game.selectOperation(btn.dataset.op));
    });
});