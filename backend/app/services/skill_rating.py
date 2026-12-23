"""The skill rating and the five levels (0.21.0): pure functions, no database, so every rule can be tested on its own.

An Elo-style rating per topic. Questions are rated by their label (easy / medium / hard), not from data, so a rating is an
estimate and the rules below keep it from being silly: a level moves one step at a time, only after enough answers, the top
two levels also need correct *hard* answers, and the app never lowers a level by itself (it only suggests).
"""

from app.models.question import Difficulty

BASELINE = 1000.0  # a person with no answers yet
MIN_RATING, MAX_RATING = 600.0, 1600.0
ITEM_RATING = {Difficulty.EASY: 900.0, Difficulty.MEDIUM: 1050.0, Difficulty.HARD: 1200.0}

LEVEL_NAMES = ("Beginner", "Developing", "Competent", "Advanced", "Expert")
LEVELS = len(LEVEL_NAMES)
LEVEL_EDGES = (0.0, 1050.0, 1150.0, 1250.0, 1350.0)  # the lowest rating of levels 1 to 5
LEVEL_START = (1000.0, 1100.0, 1200.0, 1300.0, 1400.0)  # the rating given when a level is chosen or placed

PROVISIONAL_ANSWERS, K_PROVISIONAL, K_SETTLED = 20, 32, 16
MIN_ANSWERS_TO_LEVEL_UP = 5
HARD_GATE_LEVEL = 4  # reaching this level or a higher one needs hard answers
MIN_HARD_CORRECT = 3
SUGGEST_MARGIN, SUGGEST_MIN_ANSWERS = 50.0, 10

PLACEMENT_QUESTIONS = 8
PLACEMENT_START = 1050.0
PLACEMENT_K = (48.0, 40.0, 32.0, 28.0, 24.0, 20.0, 16.0, 16.0)
PLACEMENT_MAX_LEVEL = 4  # Expert has to be earned by practice, not by eight questions


# The difficulty to practise at. Competent and above get hard, because reaching Advanced needs correct *hard* answers.
DIFFICULTY_FOR_LEVEL = (Difficulty.EASY, Difficulty.MEDIUM, Difficulty.HARD, Difficulty.HARD, Difficulty.HARD)


def difficulty_for(level: int | None) -> Difficulty:
    """Medium when there is no level yet."""
    return Difficulty.MEDIUM if level is None else DIFFICULTY_FOR_LEVEL[check_level(level) - 1]


def check_level(level: int) -> int:
    if not isinstance(level, int) or isinstance(level, bool) or not 1 <= level <= LEVELS:
        raise ValueError(f"level must be 1 to {LEVELS}")
    return level


def level_name(level: int) -> str:
    return LEVEL_NAMES[check_level(level) - 1]


def start_rating(level: int) -> float:
    return LEVEL_START[check_level(level) - 1]


def lower_edge(level: int) -> float:
    return LEVEL_EDGES[check_level(level) - 1]


def level_for_rating(rating: float) -> int:
    level = 1
    for number, edge in enumerate(LEVEL_EDGES, start=1):
        if rating >= edge:
            level = number
    return level


def expected_score(rating: float, item: float) -> float:
    return 1.0 / (1.0 + 10.0 ** ((item - rating) / 400.0))


def k_factor(answers_before: int) -> float:
    """Big steps while a topic is new, smaller ones once it has had PROVISIONAL_ANSWERS answers."""
    return K_PROVISIONAL if answers_before < PROVISIONAL_ANSWERS else K_SETTLED


def update_rating(rating: float, item: float, correct: bool, k: float) -> float:
    new = rating + k * ((1.0 if correct else 0.0) - expected_score(rating, item))
    return min(MAX_RATING, max(MIN_RATING, new))


def progress_to_next(rating: float, level: int) -> float:
    """0 to 1: how far through its band the rating is; the top level is always 1."""
    if check_level(level) == LEVELS:
        return 1.0
    low, high = LEVEL_EDGES[level - 1], LEVEL_EDGES[level]
    return min(1.0, max(0.0, (rating - low) / (high - low)))


def promoted_level(level: int, rating: float, answers_at_level: int, hard_correct: int) -> int:
    """The level after the up rule: one step at most, and only with enough answers (and hard answers for the top two)."""
    if level >= LEVELS or level_for_rating(rating) <= level:
        return level
    if answers_at_level < MIN_ANSWERS_TO_LEVEL_UP:
        return level
    if level + 1 >= HARD_GATE_LEVEL and hard_correct < MIN_HARD_CORRECT:
        return level
    return level + 1


def suggested_level(level: int, rating: float, answers_at_level: int) -> int | None:
    """A lower level the person might accept, or None. The app never applies this by itself."""
    if level <= 1 or answers_at_level < SUGGEST_MIN_ANSWERS:
        return None
    if rating < LEVEL_EDGES[level - 1] - SUGGEST_MARGIN:
        return level_for_rating(rating)
    return None


def placement_level(estimate: float) -> int:
    return min(level_for_rating(estimate), PLACEMENT_MAX_LEVEL)
