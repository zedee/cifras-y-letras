# Project: Cifras y Letras Engine

## Phase 1: Foundation & Data
- [x] **Milestone 1: Project Infrastructure**
    - [x] Set up project structure.
    - [x] Initialize virtual environment (venv).
    - [x] Configure Dockerfile and docker-compose.yml.
    - [x] Establish basic API structure (FastAPI/Flask).
- [x] **Milestone 2: The Dictionary Engine**
    - [x] Parse `data/diccionario_es.txt`.
    - [x] Implement SQLite database for word storage.
    - [x] Handle "comma" logic (e.g., "cinemático, ca").
    - [x] Implement search logic (checking validity based on letters).

## Phase 2: Sub-Engines (Game Logic)
- [x] **Milestone 3: Number Round Engine**
    - [x] Logic to generate weighted random numbers.
    - [x] Implement solver for valid arithmetic expressions (integer-only rule).
    - [x] Implement "Best Approximation" scoring.
    - [x] Structured solution steps (`solve_with_steps`: expr + intermediate result per op).
    - [x] End-of-round "show steps" overlay whenever an exact solution exists — hit, miss or time-out (10 s auto-advance, skip button, toggle switch).
- [x] **Milestone 4: Letter Round Engine**
    - [x] Vowel/consonant selection logic.
    - [x] Word-finding algorithm (longest word from letters).
    - [x] "Show possibilities" feature (suggested words + letter count in the reveal modal).
    - [x] Refined vowel weighting based on Spanish frequency.
    - [x] Plural validation logic (Stem normalization: stripping 's' and 'es').
    - [x] Irregular plural validation logic (pies/doses… dict, y→i transitions, stem stripping).
    - [x] Check word is verb & verb conjugation check (`backend/engine/verbs.py` resolver).
- [x] **Milestone 4.1: Practice Mode**
    - [x] Practice mode toggle (disables timers and round limits).
    - [x] Round type selection (Numbers only, Letters only, Mixed).

- [x] **Milestone 4.2: Modo Libre (Free Mode)**
    - [x] Toggle + mutually exclusive with Practice Mode.
    - [x] Numbers: pick any 6 from the full palette (1-10, 25, 50, 75, 100) + custom target (1-999).
    - [x] Letters: **one free input of 5–10 letters** with 3–6 vowels enforced (hint + backend);
          was "consonants + vowel-count buttons", then "vowel toggles". Backend serves a
          free-form `letters` field and keeps legacy paths for compatibility.
    - [x] Chooser simplified: 'Alternar' button removed from Modo Directo.
    - [x] Free-mode numbers appear **instantly** (no staggered reveal) and the target shows its
          real value straight away — no slot-machine theatrics when values are user-chosen.
    - [x] No timer; endless loop of setups; solution-steps overlay still available.
    - [x] In-round “Volver a la selección” + back-to-chooser navigation (score untouched; header button = full restart).
    - [x] Setup screens prefill the last tried numbers/target/consonants for quick variations.

## Phase 3: Advanced Rounds & Scoring
- [] **Milestone 5: Duel & Endgame Engines**
    - [] Duel types (Classic, One within the other, Spelling, Mental Arithmetic)
    - [] Endgame logic (8 selections, topic filtering, difficulty)
- [] **Milestone 6: Scoring System**
    - [] Unified scoring module (Numbers, Letters, Duels, Power Points)

## Phase 4: Frontend & Integration
- [x] **Milestone 7: Solo Mode Frontend**
    - [x] Build HTML/CSS/JS interface.
    - [x] Establish API connection.
    - [x] Connect frontend to Python Apiservice.
    - [x] Implement timers (though disabled by now).
    - [x] Implement auto-fill and anti-cheat for numbers round.
    - [x] Implement feedback system and transition delay.
    - [x] Hide/Show controls for the start screen.
- [x] **Milestone 8: Polishing & Documentation**
    - [x] Style and layout refinements: two-column numbers-round controls (operations list left,
          ±/×÷ + añadir–borrar right), target number stacked with a large 4rem value.
    - [x] Fine-tune feedback messages for specific round outcomes ("¡Bien tirada!…", word_status
          diagnostics distinguishing dictionary-miss from tile-cannot-form).
    - [x] Docker files exist (Dockerfile, docker-compose.yml, .env.example); final deployment test pending.

## Session log — 2026-12-18/19
- [x] Theme palette system: `:root` default ("Cálido & Atardecer": warm accents on cool surfaces) +
      `[data-theme]` blocks (atardecer, bosque); selector lives above the footer and persists in
      localStorage. Soft gradient sheen shared by buttons/chips/letter tiles.
- [x] Number & letter chips recolored to navy (`--color-chip`) instead of terracotta; letters tiles
      became filled navy chips with white glyphs (used/dimmed states stay flat-muted).
- [x] Slot-machine target reveal in normal rounds: random digits spin while figures appear, settle
      with a pop on the real value (reduced-motion users get it instantly).
    - [x] "Guardar secuencias" toggle (en el pie, bajo la paleta de colores; preferencia persistida en localStorage). **Diseño actual: buffer local-first** — cada respuesta enviada se acumula en el navegador (`frontend/sequences.js`, clave `cyg_sequences`, máx. 3000 entradas) y se exporta como archivo JSON portable con el botón "Exportar JSON" (más "Vaciar"). No hace falta exponer ningún volumen de Docker. El espejo servidor (`POST /store-sequence` → tabla `stored_sequences` en `data/sequences.db`, lectura vía `GET /store-sequences`) sigue funcionando best-effort si algún día se monta un volumen persistente.
- [x] Modo Libre bugfixes: grid wrapper hidden on entry/cancel (it lives outside content-area), and
      user-chosen vowels replaced random vowel draws (max 10 letters, ≥2 consonants + ≥1 vocal).

## Session log — 2026-12-19 (tarde)
- [x] Modo Directo "input imposible" bugfix: `toggleControls(true)` se llama al final de
      `playNumbersRound` y `playLetterRound`, así cualquier ruta (incluidas las del Modo
      Directo/libre) reactiva la fila de respuesta.
- [x] Almacenamiento de secuencias cambiado a **local-first**: buffer en localStorage +
      descarga JSON desde el header (ver entrada anterior); sin dependencia de volúmenes.
- [x] Reset del Modo Directo: al elegir Números/Letras en el nivel 1 (`onFreeCategoryPicked`)
      se limpian `free_last_numbers` / `free_last_letters`, así la pantalla de selección
      siempre arranca limpia (el prefill solo sobrevive dentro de reintentos por error).
- [x] Título del nivel 1 del Modo Directo: eliminado "sin reloj y en bucle" (queda
      "Tú eliges las cifras o letras.").
- [x] Modo Directo letras arreglado de raíz: `handleFreeLettersSetup` nunca llamaba a
      `setLoading(false)` → input "Tu respuesta" y Enviar quedaban `disabled` (los taps
      sobre las fichas se rechazaban silenciosamente). Ahora se limpian loading + input;
      además `startFreeSetup`/entrada al Modo Libre ocultan la fila de respuesta mientras
      hay pantallas de selección (evita restos de la ronda anterior).
- [x] Modo Directo: controles de cálculo (historial + ± ÷ × ÷ + Añadir/Borrar) ya no
      sobreviven al volver a la selección tras una ronda de números — nuevo helper
      `hideNumbersUI()` en game.js cubre startFreeSetup y "← Tipos de ronda"
      (esos bloques viven fuera de content-area, clearContent() no los alcanza).
- [x] Modo Directo: botón "Enviar" ahora deshabilitado en rondas de cifras y letras
      (guardia defensiva en `submitAnswer` también). Este modo es para practicar viendo la
      TV: sin envíos ni puntuación — el input sigue siendo escribible/tappable, y el hint
      explica que la comprobación se hace con el programa. Menos peticiones de red por ronda.
- [x] Modo Directo: botón "Limpiar" junto a "Jugar" en ambas pantallas de selección
      (cifras y letras) — vacía la selección/objetivo o el campo de letras sin salir
      del nivel ("← Tipos de ronda" sigue siendo la única forma de volver al nivel 1).
- [x] Modo Directo: el botón "Enviar" ahora se **oculta** (no solo se deshabilita) en
      cifras y letras; al volver a modo normal/práctica reaparece automáticamente
      (`classList.toggle('hidden', …)` en cada inicio de ronda). El guard de
      `submitAnswer` sigue activo como doble seguro.
- [x] "Guardar secuencias" movido a la zona de juego (`#game-display`, en la parte inferior — justo bajo los controles de selección``)
      y **visible solo con Modo Directo activado** (`.hidden` sincronizado desde app.js al
      cargar y en cada cambio del toggle). La preferencia guardada persiste igual; el buffer
      local sigue acumulando mientras la casilla esté marcada.
- [x] "Guardar secuencias" ahora solo aparece cuando hay una **sesión de Modo Directo en
      marcha** (tras pulsar Empezar/Reiniciar), no basta con marcar el checkbox: flag
      `mododirectoActive` en game.js (`isModoDirectoActive()`) + condición doble en app.js.
- [x] Rediseño de controles del header: los modos ahora son **botones de radio
      mutuamente excluyentes** — "Jugar a la cifra exacta y la palabra más larga"
      (predeterminado), "Modo práctica" (sub-control de tipo de ronda sin cambios)
      y Modo "En Directo" (sin "(sin tiempo)", subtexto conservado). Checkbox de
      temporizador renombrado a "Cuenta atrás activada (40s cifras, 30s letras)".
      `game.selectedMode()` centraliza la lectura del modo; los checks viejos
      (`free_mode_toggle`/`practice_mode_toggle`) eliminados por completo.
- [x] Letras (modo normal): palabras de menos de 5 letras ya no reciben el genérico
      "¡Bien tirada! Pero la palabra no está en el diccionario." sino la regla explícita
      "Lo siento, pero la palabra debe de tener como mínimo 5 letras." (comprobación en
      `submitAnswer`, antes que el estado `cannot-form`; el backend sigue conservador).
- [x] Móvil (≤640px): las 6 cifras caben ahora en UNA fila — se anula el padding/margin
      heredado de los chips (causaba ~72px c/u), tipografía 0.85rem, radio circular puro y
      filas con menos gap/padding. Las letras no se ven afectadas (clase propia). El bloque de compactación vive AL FINAL del CSS (orden de fuente: gana a la
      regla base `.chip`, que estaba definida después y anulaba el override anterior).
- [x] Ajustes móviles: chips con padding 0.3rem / radius 15% / font 1.4rem (~40px c/u,
      6 siguen en una fila a 320px) y `#game-display` con padding lateral reducido a
      1rem (vertical sin cambios).
- [x] Chips compactos ahora en breakpoint ≤420px (antes 640); filas de números con
      `align-content: center` y gap 0.2rem. El padding lateral de #game-display se
      mantiene en ≤640 (beneficioso en un rango más amplio).
- [x] Tamaños de chips por bandas: ≥641px (escritorio) fuente 2rem sobre el chip grande;
      421–640px conserva el tamaño por defecto pero con padding 0 / margin 0.2rem / font
      2rem y filas gap 0.1rem + align-content center; ≤420px mantiene la compactación
      previa (padding 0.3rem, radius 15%, font 1.4rem).
- [x] `#calculated-numbers-row` con padding 1rem en las bandas móviles (421–640 y ≤420),
      más aire para la fila de totales intermedios; escritorio sin cambios (10px).
- [x] Controles del header en móvil (≤640px): la pila de ajustes se estira a ancho completo
      y las filas (radios + checkboxes) quedan alineadas a la izquierda — el `align-items: center`
      del header ya no encoge ni centra ese bloque. Etiquetas de los radios a 0.8rem.
- [x] `#mode-settings` con `gap: 0.5rem` — aire entre los radios y sus sub-controles.
- [x] Alineación izquierda de los controles del header en móvil completada: además del
      stretch, se anula la herencia de `text-align: center` de #game-container sobre toda
      la pila `.header-controls` (el texto de las filas también se centraba, no sólo el bloque).
- [x] "← Volver a la selección" ahora vive bajo el hint de respuesta (`#controls-container`,
      tras `#input-hint`) en lugar de flotando al final del content-area; y `#user-input`
      ocupa el 100% de su track (width:100% + flex-grow, mínimo 0) — a ancho completo cuando
      Enviar está oculto (Modo Directo), rellenando el espacio restante junto a él en modo normal.


## Session log — 2026-12-19 (despliegue)
- [x] Causa raíz del despliegue documentada: con comandos manuales de Docker (sin Compose) la variable
      `API_BASE` **no** se hereda del `.env`. La lectura automática de `.env` es exclusiva de Compose y,
      además, `.dockerignore` lo excluye de la imagen — el backend caía a `http://localhost:8000` y cada
      navegador llamaba a su propio `localhost` (síntoma: `Failed to fetch`, sin errores en build ni logs).
      Solución verificada: pasar la variable en tiempo de ejecución (`-e API_BASE=...` o `--env-file .env`)
      y **recrear** el contenedor si cambia (`docker restart` no relee las variables; reconstruir la imagen
      tampoco ayuda porque es runtime, no build).
- [x] Documentación actualizada para cubrir también la vía manual: README (Método 2 + notas de despliegue
      y sección de configuración del frontend), `.env` / `.env.example`, `Dockerfile` y `docker-compose.yml`.
      Quedan anotados los goteros habituales: URL absoluta con `https://` (evita mixed content en un sitio
      servido por HTTPS), sin barra final, valor no vacío —el fallback `||` de `frontend/apiservice.js`
      convierte una cadena vacía en localhost— y cómo comprobarlo (`docker exec ... env | grep API_BASE`,
      `window.CYL_API_BASE` en la consola del navegador y que `api-config.js` devuelva 200, no 404).
