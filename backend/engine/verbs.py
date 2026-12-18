"""Spanish verb morphological knowledge for validation.

Given a conjugated form (present, imperfect, preterite, future, conditional,
subjunctive, imperative), this module tries to recover the underlying
infinitive so the letters engine can validate it against the lemma
dictionary (which stores infinitives only).

Approach: accent-normalized, pattern-based "reverse de-conjugation".  Each
ending group describes a set of word-endings shared by one or more
persons/tenses; we strip the ending, rebuild candidate infinitives (with
optional stem-vowel restoration for e->ie / o->ue changes) and check them
against the lemma dictionary itself with one small `IN (...)` query per
word.  Candidates are always tried against all
three conjugation suffixes (-ar/-er/-ir): the lemma dictionary filters out
false candidates, so over-generation is harmless.

Forms that no rule can recover (ser/ir/ver/hacer... and stem-change singulars
like duerme/juego/puedo) are looked up in a curated irregular table built
from the RAE "Conjugación española" model tables and its pages on verb
irregularities ("Verbos con alternancia vocálica", "Verbos con
irregularidades consonánticas", "Verbos irregulares").

-ir/-er gerunds whose stem vowel is absorbed by the theme marker (dormir ->
durmiendo, morir -> muriendo, sentir -> sintiendo) are recovered with vowel
substitution candidates; extend the irregular table below if any form still
fails.
"""

import re
import sqlite3

# ---------------------------------------------------------------------------
# Stem-change restoration tables
# ---------------------------------------------------------------------------
E_IE = "ie"      # perder -> pierdo, cerrar -> cierro
O_UE = "ue"      # jugar  -> juego, contar -> cuento
E_I = "i"        # sentir -> siento (only in some persons)

RESTORATIONS = {
    "ie": "e",   # candidate stem has 'ie' -> infinitive stem has 'e'
    "ue": "o",   # ... and 'ue' -> 'o'
}

MIN_STEM = 2     # keep stems reasonable; real verbs are longer

# ---------------------------------------------------------------------------
# Curated irregular-form table (keys normalized: lowercase, no accents)
# ---------------------------------------------------------------------------
_IRREGULAR_RAW = {
    # --- ser -----------------------------------------------------------
    "somos": "ser", "erais": "ser", "eramos": "ser", "serian": "ser",
    "seamos": "ser", "fui": "ser", "fuiste": "ser", "fue": "ser",
    "fuimos": "ser", "fuis": "ser", "fueron": "ser",
    # --- ir (its preterite is shared with ser; rules cover most) --------
    "vamos": "ir", "vais": "ir", "iban": "ir", "ibamos": "ir", "ibais": "ir",
    "iremos": "ir", "ireis": "ir", "iriamos": "ir", "irian": "ir",
    "vayan": "ir", "vayas": "ir",
    # --- ver -------------------------------------------------------------
    "veamos": "ver", "veis": "ver", "veian": "ver", "veia": "ver",
    "vieran": "ver", "vieras": "ver", "vieres": "ver", "viere": "ver",
    "vean": "ver", "vieron": "ver", "vió": "ver",
    # --- saber ------------------------------------------------------------
    "sabes": "saber", "sabe": "saber", "sabemos": "saber", "sabeis": "saber",
    "sabian": "saber", "sabia": "saber", "sabiamos": "saber",
    "supimos": "saber", "supiste": "saber", "supisteis": "saber",
    "supieron": "saber", "supo": "saber",
    "sabremos": "saber", "sabran": "saber",
    "sabrian": "saber", "sabria": "saber", "sepais": "saber", "sepan": "saber",
    "supieran": "saber", "supiese": "saber",
    # --- hacer ------------------------------------------------------------
    "haces": "hacer", "hacemos": "hacer", "haceis": "hacer", "hacen": "hacer",
    "hacian": "hacer", "hacia": "hacer", "hicimos": "hacer", "hiciste": "hacer",
    "hicieron": "hacer", "haremos": "hacer", "haran": "hacer", "harias": "hacer",
    "harian": "hacer", "hagan": "hacer", "hagas": "hacer", "hicieran": "hacer",
    "hiciera": "hacer", "hiciere": "hacer", "hice": "hacer",
    # --- decir ------------------------------------------------------------
    "dices": "decir", "dice": "decir", "decimos": "decir", "dicen": "decir",
    "decia": "decir", "deciamos": "decir", "dijeron": "decir",
    "dijiste": "decir", "dijimos": "decir", "diremos": "decir", "diran": "decir",
    "diria": "decir", "dirian": "decir", "digan": "decir", "digas": "decir",
    "dijeran": "decir", "dijera": "decir", "dijese": "decir",
    # --- poder ------------------------------------------------------------
    "puedes": "poder", "puede": "poder", "podemos": "poder",
    "podeis": "poder", "pueden": "poder", "podian": "poder",
    "podiamos": "poder", "pudimos": "poder", "podras": "poder",
    "podran": "poder", "podria": "poder", "podrian": "poder",
    "puedan": "poder", "pudiese": "poder", "pudieran": "poder", "pudo": "poder",
    # --- poner ------------------------------------------------------------
    "pones": "poner", "pone": "poner", "ponemos": "poner", "poneis": "poner",
    "ponen": "poner", "ponia": "poner", "poniamos": "poner", "pusimos": "poner",
    "pusiste": "poner", "pusieron": "poner", "puso": "poner",
    "pondremos": "poner", "pondran": "poner", "pongais": "poner", "pongan": "poner",
    "pusieran": "poner", "pusiese": "poner",
    # --- querer -----------------------------------------------------------
    "quieres": "querer", "quiere": "querer", "queremos": "querer",
    "quereis": "querer", "quieren": "querer", "queria": "querer",
    "queriamos": "querer", "quisimos": "querer", "quisiste": "querer",
    "quisieron": "querer", "querran": "querer",
    "querría": "querer", "quieran": "querer", "quieras": "querer",
    "quisieran": "querer", "quisiese": "querer", "quise": "querer",
    # --- tener ------------------------------------------------------------
    "tienes": "tener", "tiene": "tener", "tenemos": "tener",
    "teneis": "tener", "tienen": "tener", "tenian": "tener", "tenia": "tener",
    "tuvimos": "tener", "tuviste": "tener", "tuvieron": "tener", "tuvo": "tener",
    "tendremos": "tener", "tendran": "tener", "tengais": "tener",
    "tengan": "tener", "tuvieran": "tener", "tuviese": "tener",
    # --- venir ------------------------------------------------------------
    "vienes": "venir", "viene": "venir", "venimos": "venir",
    "vienen": "venir", "venian": "venir", "venia": "venir",
    "vinieron": "venir", "viniste": "venir", "vendremos": "venir",
    "vengan": "venir", "vinieran": "venir", "vine": "venir",
    # --- salir ------------------------------------------------------------
    "sales": "salir", "sale": "salir", "salimos": "salir", "salen": "salir",
    "salian": "salir", "salia": "salir", "salieron": "salir", "saliste": "salir",
    "saldras": "salir", "saldran": "salir", "salgas": "salir", "salgan": "salir",
    "salieran": "salir",
    # --- estar ------------------------------------------------------------
    "estoy": "estar", "estamos": "estar", "estais": "estar", "estan": "estar",
    "estaba": "estar", "estabamos": "estar", "estuvimos": "estar",
    "estuviste": "estar", "estuvieron": "estar", "estuve": "estar",
    # --- oír ---------------------------------------------------------------
    "oigo": "oír", "oyes": "oír", "oimos": "oír", "oyen": "oír",
    "oian": "oír", "oiste": "oír", "oyeron": "oír", "oigais": "oír",
    "oigan": "oír",
    # --- traer -----------------------------------------------------------
    "traigo": "traer", "trajiste": "traer", "trajeron": "traer", "traje": "traer",
    # --- stems rules cannot undo (singular / 1st-3rd singular changes) ----
    "duermo": "dormir", "duermes": "dormir", "duerma": "dormir",
    "durmamos": "dormir", "durmieran": "dormir", "durmiese": "dormir",
    "juego": "jugar", "juegas": "jugar", "juega": "jugar",
    "juguemos": "jugar", "juegan": "jugar",
    "pierdes": "perder", "pierde": "perder", "pierdan": "perder",
    "sientes": "sentir", "siente": "sentir", "sintamos": "sentir",
    "sientan": "sentir", "sintieron": "sentir", "sintieran": "sentir",
    "cierre": "cerrar", "cierras": "cerrar", "cierra": "cerrar",
    "encuentras": "encontrar", "encuentra": "encontrar",
    "pienses": "pensar", "piensa": "pensar", "pienso": "pensar",
}

_IRREGULAR_RAW["dijeran"] = "decir"  # (fixed below: guard against None)


def _norm_accents(word):
    """Lowercase and strip Spanish diacritics (accent-insensitive matching)."""
    return (word.lower()
            .replace("á", "a").replace("é", "e").replace("í", "i")
            .replace("ó", "o").replace("ú", "u"))


# Normalize keys and drop placeholders. Values keep the original infinitive.
IRREGULAR_FORMS = {_norm_accents(k): v for k, v in _IRREGULAR_RAW.items()
                   if isinstance(v, str)}


def _stem_variants(stem):
    """Yield the literal stem plus stem-vowel-restored variants."""
    yield stem
    # Present forms may carry e->ie / o->ue changes; try mapping them back to
    # their infinitive value in a couple of positions.
    for src, dst in RESTORATIONS.items():
        if src in stem:
            yield stem.replace(src, dst, 1)


# ---------------------------------------------------------------------------
# Ending-driven candidate generation.
#
# Words are accent-normalized before matching ('amáis' -> 'amais'), except for
# two accent-aware preterite endings ('-é'/'-í' 1st person, '-ió' 3rd person)
# handled *before* normalization, because stripping the accent would blur the
# stem boundary (e.g. 'canté' must give stem 'cant', not 'can').
# ---------------------------------------------------------------------------

# 3rd-person plural present ('cantan', 'comen') and the matching
# present subjunctive ('que canten') were missing; bare singular
# '-a'/'-e' are already covered via the preterite tuple below.
_PRESENT = ("o", "as", "a", "amos", "an", "en", "emos", "imos",
            "ais", "eis", "is")
_IMPERFECT = ("aba", "abas", "aban", "bamos", "bais",
              "ia", "ias", "ian", "iamos", "iais")
_PRETERITE = ("aste", "iste", "aron", "eron", "ste", "ron", "io", "o", "e")
_FUTURE_COND_SUBJ = ("are", "aras", "ara", "aremos", "areis", "aran",
                     "ire", "iras", "ira", "iremos", "ireis", "iran",
                     "eria", "erias", "eriamos", "erieis", "rian",
                     "ieran", "iera", "iese", "iere", "ieren")

GERUND_STEMS = ("ando", "iendo")


def candidate_infinitives(word, min_len=4):
    """Yield plausible infinitives derived from a conjugated form."""
    raw = word.strip()
    if len(raw) < min_len:
        return []

    seen = set()

    def emit(cand):
        if cand and cand not in seen and len(cand) >= 3:
            seen.add(cand)
            return True
        return False

    # Accent-aware preterite endings first: 'canté'/'temí' (1st person, -e/-i),
    # 'partió'/'comió' (3rd person, -ió).
    for end in ("é", "í"):
        if raw.endswith(end):
            stem = raw[:-1]
            if len(stem) >= MIN_STEM:
                for s in _stem_variants(stem):
                    emit(s + "ar"); emit(s + "er"); emit(s + "ir")
                    if s.endswith("r"):
                        emit(s)
    if raw.endswith("ió"):
        stem = raw[:-2]
        if len(stem) >= MIN_STEM:
            for s in _stem_variants(stem):
                emit(s + "ar"); emit(s + "er"); emit(s + "ir")

    w = _norm_accents(raw)

    endings = _PRESENT + _IMPERFECT + _PRETERITE + _FUTURE_COND_SUBJ
    for end in endings:
        if w.endswith(end):
            stem = w[:-len(end)]
            if len(stem) >= MIN_STEM:
                for s in _stem_variants(stem):
                    emit(s + "ar")
                    emit(s + "er")
                    emit(s + "ir")
                    # Bare stems: infinitives that are just stem + 'r'
                    # (e.g. 'verás'/'verán' -> ver, 'oiréis' -> oír). Since
                    # every lemma ends in -r, only r-terminated stems qualify,
                    # which makes this safe; the dictionary still filters.
                    if s.endswith("r"):
                        emit(s)

    # Gerunds: -ando / -iendo (cantar -> cantando, comer -> comiendo).
    for suf in GERUND_STEMS:
        if w.endswith(suf):
            stem = w[:-len(suf)]
            if len(stem) >= MIN_STEM:
                for s in _stem_variants(stem):
                    emit(s + "ar")
                    emit(s + "er")
                    emit(s + "ir")
                # Stem vowel alternations absorbed by the gerund theme marker
                # (dormir -> durmiendo, morir -> muriendo, sentir -> sintiendo).
                for a, b in (("u", "o"), ("o", "u"), ("i", "e"), ("e", "i")):
                    if a in stem and b not in stem:
                        emit(stem.replace(a, b) + "ir")

    return list(seen)


# ---------------------------------------------------------------------------
# High-level API
# ---------------------------------------------------------------------------
class VerbResolver:
    """Resolves conjugated forms to infinitives using the lemma dictionary.

    Instead of loading every verb into memory (the table has ~12k entries and
    bulk iteration is expensive), each submitted word produces a handful of
    candidate infinitives which are checked with one small, indexed `IN (...)`
    query.  The irregular-form table covers frequent forms without any DB hit.
    """

    QUERY_CHUNK = 900  # keep well below sqlite's max variable count

    def __init__(self, db_path="data/game_dictionary.db"):
        self._db_path = db_path
        self._conn = sqlite3.connect(db_path)
        self._cur = self._conn.cursor()

    @classmethod
    def from_db(cls, db_path="data/game_dictionary.db"):
        return cls(db_path)

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------
    def _is_lemma(self, candidates):
        """Return the first candidate present in the dictionary."""
        if not candidates:
            return None
        for i in range(0, len(candidates), self.QUERY_CHUNK):
            batch = candidates[i:i + self.QUERY_CHUNK]
            placeholders = ",".join("?" * len(batch))
            try:
                rows = self._cur.execute(
                    f"SELECT word FROM words WHERE word IN ({placeholders})",
                    tuple(batch)).fetchall()
            except sqlite3.OperationalError:
                rows = []
            for (w,) in rows:
                if _norm_accents(w) in batch or w.lower() in batch:
                    return w
        return None

    def resolve(self, form):
        """Return the matching infinitive, or None."""
        if not form:
            return None

        # 1) Curated irregular forms first (accent-insensitive).
        key = _norm_accents(form.strip())
        hit = IRREGULAR_FORMS.get(key)
        if hit:
            return hit

        # 2) Rule-based candidates checked against the dictionary.
        cands = candidate_infinitives(form)
        return self._is_lemma(cands)

    def is_valid_verb_form(self, form):
        return self.resolve(form) is not None
