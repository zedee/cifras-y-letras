import sqlite3
import random
from typing import List, Tuple, Optional

# Tiles are shown without diacritics (as on the show), so words must be
# validated accent-insensitively. Ñ is kept distinct: it has its own tile.
_ACCENT_MAP = str.maketrans("áéíóúÁÉÍÓÚ", "aeiouAEIOU")


def _fold(word: str) -> str:
    """Strip diacritics for accent-insensitive comparison."""
    return word.translate(_ACCENT_MAP)


class LetterEngine:
    def __init__(self, db_path: str = 'data/game_dictionary.db'):
        self.db_path = db_path
        # Verb morphology resolver (lazy; gracefully skipped if unavailable)
        self._verb_resolver = None
        self._verb_resolver_loaded = False

    def _get_db_connection(self):
        return sqlite3.connect(self.db_path)

    def _get_verb_resolver(self):
        """Return a cached VerbResolver for conjugated-form checks.

        Returns None when the verbs module cannot be loaded, so that plain
        letter validation still works (graceful degradation).
        """
        if not self._verb_resolver_loaded:
            self._verb_resolver_loaded = True
            try:
                try:
                    from .verbs import VerbResolver
                except ImportError:
                    from verbs import VerbResolver
                self._verb_resolver = VerbResolver.from_db(self.db_path)
            except Exception as e:  # broken module or missing DB
                print(f"[letters] verb resolver unavailable: {e}")
                self._verb_resolver = None
        return self._verb_resolver

    # Vowel weights based on provided Spanish frequency percentages:
    # A(12.53), E(13.68), I(6.25), O(8.68), U(3.93)
    VOWEL_OPTIONS = ['A', 'E', 'I', 'O', 'U']
    VOWEL_WEIGHTS = [12.53, 13.68, 6.25, 8.68, 3.93]

    def pick_vowels(self, count: int) -> List[str]:
        """Randomly draw `count` vowels using the Spanish frequency weights.

        Public so Free Mode (user-chosen consonants) can reuse the exact same
        vowel distribution instead of duplicating it in the API layer.
        """
        return random.choices(self.VOWEL_OPTIONS, weights=self.VOWEL_WEIGHTS, k=count)

    def generate_letters(self, vowel_count: int) -> List[str]:
        """
        Generates a set of letters based on the number of vowels requested 
        using weighted distribution for Spanish frequency.
        The total number of letters (vowels + consonants) will always be 10.
        """
        # Selection of vowels using the weighted distribution (see pick_vowels)
        selected_vowels = self.pick_vowels(vowel_count)
        
        # Define consonant weights (high, medium, low frequency)
        consonant_data = [
            ('S', 10), ('R', 10), ('N', 10), ('D', 10), ('L', 10), ('C', 10), # High
            ('T', 5), ('M', 5), ('P', 5), ('G', 5), ('B', 5), ('F', 5), ('V', 5), ('H', 5), # Med
            ('J', 1), ('Q', 1), ('X', 1), ('Z', 1), ('K', 1), ('W', 1), ('Ñ', 1) # Low
        ]
        
        # Calculate the number of consonants needed to reach exactly 10 letters
        consonant_count = 10 - vowel_count

        population_consonants = []
        for char, weight in consonant_data:
            population_consonants.extend([char] * weight)

        # Select the required number of consonants
        selected_consonants = random.sample(population_consonants, consonant_count)

        # Combine and shuffle to ensure interleaving
        letters = selected_vowels + selected_consonants
        random.shuffle(letters)
        
        return letters

    def find_longest_word(self, available_letters: List[str]) -> Tuple[Optional[str], int]:
        """
        Finds the longest valid word from the dictionary (between 5 and 10 letters)
        that can be formed using the available letters.
        """
        letter_pool = {}
        for char in available_letters:
            upper_char = char.upper()
            letter_pool[upper_char] = letter_pool.get(upper_char, 0) + 1

        longest_word = None
        max_length = 0

        conn = self._get_db_connection()
        cursor = conn.cursor()
        # Optimization: Only fetch words within the valid game range
        cursor.execute("SELECT word FROM words WHERE length(word) BETWEEN 5 AND 10")
        rows = cursor.fetchall()
        conn.close()

        for (word,) in rows:
            word_clean = word.lower()
            possible = True
            current_word_counts = {}
            
            for char in word_clean:
                upper_char = _fold(char).upper()  # tiles are unaccented
                current_word_counts[upper_char] = current_word_counts.get(upper_char, 0) + 1
                if current_word_counts[upper_char] > letter_pool.get(upper_char, 0):
                    possible = False
                    break
            
            if possible:
                if len(word_clean) > max_length:
                    max_length = len(word_clean)
                    longest_word = word
        
        return longest_word, max_length

    def get_suggested_words(self, available_letters: List[str]) -> List[str]:
        """
        Returns a list of words of different lengths (10 down to 5) that can
        be formed with the available letters. Returns the first match found
        for each length. The floor is 5 because that is the minimum word the
        game accepts, so every legal answer is coverable here.
        """
        conn = self._get_db_connection()
        cursor = conn.cursor()
        # Fetch all words in the relevant range
        cursor.execute("SELECT word FROM words WHERE length(word) BETWEEN 5 AND 10")
        rows = cursor.fetchall()
        conn.close()

        suggested_words = []
        target_lengths = [10, 9, 8, 7, 6, 5]
        found_lengths = set()

        for (word,) in rows:
            word_clean = word.lower()
            length = len(word_clean)
            
            if length in target_lengths and length not in found_lengths:
                if self._check_letter_pool(word_clean, available_letters):
                    suggested_words.append(word)
                    found_lengths.add(length)
                    # Stop if we found one for every requested length
                    if len(suggested_words) == len(target_lengths):
                        break
        
        return suggested_words

    @staticmethod
    def _has_entry(rows, term):
        """True if any dictionary row matches `term` exactly or accent-folded."""
        folded_term = _fold(term)
        for rw in rows:
            rl = rw.lower()
            if rl == term or _fold(rl) == folded_term:
                return True
            if "," in rl and _fold(rl.split(",")[0]) == folded_term:
                return True
        return False

    def _entry_in_db(self, cursor, term):
        """Accent-insensitive dictionary lookup for `term`.

        1. Exact-prefix LIKE on the term as typed (fast path, single query).
        2. If that misses and the term carries accents, retry without them;
           if it carries none, retry with accented variants of its vowels so
           typing "legion" still finds the DRAE entry "legión".

        Only plain one-parameter LIKE queries are used: no SQL-specific
        functions (keeps unit-test mocks working and stays portable).
        Variant probing is capped to keep worst-case scans bounded; words
        typed with their correct accents always hit the fast path.
        """
        rows = self._fetch_prefix(cursor, term)
        if self._has_entry(rows, term):
            return True

        folded = _fold(term.lower())
        if folded != term:
            rows = self._fetch_prefix(cursor, folded)
            if self._has_entry(rows, term):
                return True

        for variant in self._accent_variants(folded)[:8]:
            rows = self._fetch_prefix(cursor, variant)
            if self._has_entry(rows, term):
                return True

        # Spanish gender alternation: many feminine -a forms are not stored as
        # their own rows (the dictionary keeps e.g. 'crudo' with a cryptic
        # variant column; plain 'cruda' has no entry at all). Probe the two
        # canonical masculine counterparts of an -a word — the bare stem
        # ('escritora' -> 'escritor') and a final o-swap ('cruda' -> 'crudo').
        # Over-generation is safe: every candidate still has to be a real
        # lemma, so bogus swaps are filtered by the dictionary itself.
        if folded.endswith('a') and len(folded) > 3:
            for cand in (folded[:-1], folded[:-1] + 'o'):
                rows = self._fetch_prefix(cursor, cand)
                # Compare the found lemma against the CANDIDATE ('crudo'), not
                # against the typed feminine ('cruda') — they differ by design.
                if self._has_entry(rows, cand):
                    return True

        return False

    @staticmethod
    def _fetch_prefix(cursor, prefix):
        # Two statements (execute then fetchall) to stay compatible with the
        # existing unit-test mocks, whose execute() returns nothing useful.
        cursor.execute("SELECT word FROM words WHERE word LIKE ?", (f"{prefix}%",))
        return [r[0] for r in cursor.fetchall()]

    @classmethod
    def _accent_variants(cls, base):
        """Single-accent variants of `base` at each plain vowel position."""
        accents = {"a": "á", "e": "é", "i": "í", "o": "ó", "u": "ú"}
        return [base[:pos] + accents[ch] + base[pos + 1:]
                for pos, ch in enumerate(base)
                if ch in accents]

    def word_status(self, word: str, available_letters: List[str]) -> str:
        """Diagnostic companion to validate_word(): WHY a submission failed.

        Returns 'ok' (valid), 'cannot-form' (a dictionary route accepted the
        word but the tiles cannot build it) or 'not-in-dictionary' (no
        dictionary route matched). Only words accepted by the direct probe
        (including the gender alternation that validates e.g. 'cruda') can
        report 'cannot-form'; plurals/verb forms rejected purely on tiles
        still surface as 'not-in-dictionary' — a conservative fallback.
        """
        w = word.lower().strip()
        if len(w) < 5:
            return "not-in-dictionary"
        if self.validate_word(w, available_letters):
            return "ok"
        conn = self._get_db_connection()
        try:
            in_dict = self._entry_in_db(conn.cursor(), w)
        finally:
            conn.close()
        return "cannot-form" if in_dict else "not-in-dictionary"

    def validate_word(self, word: str, available_letters: List[str]) -> bool:
        """
        Checks if a word is valid:
        1. Minimum length of 5.
        2. Exists in the dictionary OR its singular stem exists.
        3. Can be formed using the available letters.
        Includes robust handling for Spanish plurals (s, es, y->i transition) 
        and specific linguistic exceptions.
        """
        word = word.lower().strip()
        
        if len(word) < 5:
            return False
            
        conn = self._get_db_connection()
        cursor = conn.cursor()
        
        # 1. Exact match (dictionary check, accent-insensitive)
        is_valid_entry = self._entry_in_db(cursor, word)
        
        if is_valid_entry:
            conn.close()
            # Skip to letter pool check
            return self._check_letter_pool(word, available_letters)

        # 2. Irregular Plurals & Exceptions (from RAE analysis)
        irregular_plurals = {
            "pies": "pie",
            "doses": "dos",
            "treses": "tres",
            "seises": "seis",
            "dieces": "diez",
            "noes": "no",
            "síes": "sí",
            "yoes": "yo",
            "cus": "q",
            "kas": "k",
            "mambises": "mambí",
            "faralaes": "faralá",
            "albalaes": "albalá",
            "gurises": "gurí",
            "lápices": "lápiz",
            "luces": "luz",
            "especímenes": "espécimen",
            "regímenes": "régimen"
        }
        
        base_irreg = irregular_plurals.get(word)
        if base_irreg:
            is_valid_entry = self._entry_in_db(cursor, base_irreg)

        # 3. "y -> i" Transition (e.g., "gais" -> "gay", "espráis" -> "espray")
        if not is_valid_entry and word.endswith('is'):
            # Check if removing 'is' and adding 'y' makes a valid word
            base_is = word[:-2]
            if base_is.endswith('y'):
                candidate = base_is + 'y'
                if self._entry_in_db(cursor, candidate):
                    is_valid_entry = True

        # 4. General Plural Stripping (-es and -s)
        if not is_valid_entry:
            # Check -es first
            if word.endswith('es'):
                base_es = word[:-2]
                # Standard -es stripping (e.g., "flores" -> "flor")
                if self._entry_in_db(cursor, base_es):
                    is_valid_entry = True
                
                # "z" -> "ces" rule: if base_es ends in 'c', check if replacing 'c' with 'z' is a word
                # This handles cases like "luces" -> "luc" -> "luz"
                if not is_valid_entry and base_es.endswith('c'):
                    base_z = base_es[:-1] + 'z'
                    if self._entry_in_db(cursor, base_z):
                        is_valid_entry = True
            
            # Check -s
            if not is_valid_entry and word.endswith('s'):
                base_s = word[:-1]
                if self._entry_in_db(cursor, base_s):
                    is_valid_entry = True
        
        conn.close()

        # 5. Conjugated verb forms (RAE models + irregular table). The lemma
        # dictionary stores infinitives only, so any word that deconjugates
        # to a known verb counts as valid too.
        if not is_valid_entry:
            resolver = self._get_verb_resolver()
            if resolver and resolver.resolve(word):
                is_valid_entry = True

        if not is_valid_entry:
            return False

        # 6. Final Letter Pool Verification
        return self._check_letter_pool(word, available_letters)

    def _check_letter_pool(self, word: str, available_letters: List[str]) -> bool:
        """Helper method to verify if word can be formed with available letters.

        Comparison is accent-insensitive (tiles are never displayed accented);
        ñ remains its own letter since the engine emits an Ñ tile.
        """
        letter_pool = {}
        for char in available_letters:
            upper_char = _fold(char).upper()
            letter_pool[upper_char] = letter_pool.get(upper_char, 0) + 1

        current_word_counts = {}
        for char in word:
            upper_char = _fold(char).upper()
            current_word_counts[upper_char] = current_word_counts.get(upper_char, 0) + 1
            if current_word_counts[upper_char] > letter_pool.get(upper_char, 0):
                return False

        return True