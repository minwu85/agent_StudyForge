"""The skill rating maths (0.21.0): no database, so every rule is checked on its own."""

import pytest

from app.models.question import Difficulty
from app.services import skill_rating as r


# --- the Elo step ------------------------------------------------------------------------------------------------------


def test_equal_ratings_expect_a_coin_flip_and_the_two_sides_add_up_to_one():
    assert r.expected_score(1000, 1000) == pytest.approx(0.5)
    assert r.expected_score(1100, 1000) + r.expected_score(1000, 1100) == pytest.approx(1.0)


def test_four_hundred_points_stronger_expects_about_ninety_one_percent():
    assert r.expected_score(1400, 1000) == pytest.approx(0.909, abs=0.001)


def test_the_expected_score_rises_with_the_rating():
    scores = [r.expected_score(rating, 1050) for rating in (800, 900, 1000, 1100, 1200)]
    assert scores == sorted(scores)


@pytest.mark.parametrize("answers,k", [(0, 32), (19, 32), (20, 16), (500, 16)])
def test_big_steps_while_a_topic_is_new_then_small_ones(answers, k):
    assert r.k_factor(answers) == k


def test_a_correct_answer_against_an_equal_item_gains_half_k_and_a_wrong_one_loses_half_k():
    assert r.update_rating(1000, 1000, True, 32) == pytest.approx(1016)
    assert r.update_rating(1000, 1000, False, 32) == pytest.approx(984)


def test_beating_a_much_easier_item_gains_little_and_losing_to_it_costs_a_lot():
    assert r.update_rating(1300, 900, True, 32) - 1300 < 3
    assert 1300 - r.update_rating(1300, 900, False, 32) > 28


def test_the_rating_stays_inside_its_bounds():
    assert r.update_rating(1599, 600, True, 1000) == r.MAX_RATING
    assert r.update_rating(601, 1600, False, 1000) == r.MIN_RATING


def test_every_difficulty_has_an_item_rating_in_order():
    assert r.ITEM_RATING[Difficulty.EASY] < r.ITEM_RATING[Difficulty.MEDIUM] < r.ITEM_RATING[Difficulty.HARD]


# --- the five levels ---------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "rating,level",
    [(600, 1), (1000, 1), (1049.99, 1), (1050, 2), (1149.99, 2), (1150, 3), (1249, 3), (1250, 4), (1349, 4), (1350, 5), (1600, 5)],
)
def test_ratings_map_to_levels_at_their_exact_edges(rating, level):
    assert r.level_for_rating(rating) == level


@pytest.mark.parametrize("level", range(1, 6))
def test_the_rating_given_for_a_chosen_level_belongs_to_that_level(level):
    assert r.level_for_rating(r.start_rating(level)) == level


def test_there_are_five_named_levels_in_order():
    assert [r.level_name(n) for n in range(1, 6)] == ["Beginner", "Developing", "Competent", "Advanced", "Expert"]


@pytest.mark.parametrize("bad", [0, 6, -1, True, 3.0, "3", None])
def test_a_level_must_be_a_whole_number_from_one_to_five(bad):
    with pytest.raises(ValueError):
        r.check_level(bad)


def test_progress_runs_from_zero_at_the_lower_edge_towards_one_and_the_top_level_is_full():
    assert r.progress_to_next(1050, 2) == 0.0
    assert r.progress_to_next(1100, 2) == pytest.approx(0.5)
    assert r.progress_to_next(1149, 2) == pytest.approx(0.99)
    assert r.progress_to_next(1500, 5) == 1.0
    assert r.progress_to_next(600, 2) == 0.0 and r.progress_to_next(1400, 2) == 1.0  # clamped


# --- going up ----------------------------------------------------------------------------------------------------------


def test_a_level_does_not_rise_before_five_answers_at_it():
    assert r.promoted_level(1, 1100, 4, 0) == 1
    assert r.promoted_level(1, 1100, 5, 0) == 2


def test_a_level_does_not_rise_unless_the_rating_is_in_a_higher_band():
    assert r.promoted_level(2, 1149, 50, 0) == 2
    assert r.promoted_level(2, 1150, 50, 0) == 3


def test_a_level_rises_one_step_at_a_time_however_high_the_rating_is():
    assert r.promoted_level(1, 1600, 50, 99) == 2


def test_advanced_needs_hard_answers_but_competent_does_not():
    assert r.promoted_level(2, 1200, 5, 0) == 3
    assert r.promoted_level(3, 1300, 5, 2) == 3
    assert r.promoted_level(3, 1300, 5, 3) == 4


def test_expert_needs_hard_answers_too_and_nothing_rises_past_expert():
    assert r.promoted_level(4, 1400, 5, 2) == 4
    assert r.promoted_level(4, 1400, 5, 3) == 5
    assert r.promoted_level(5, 1600, 500, 500) == 5


def test_a_rating_below_the_level_never_lowers_it():
    assert r.promoted_level(4, 700, 500, 0) == 4


# --- the suggestion to go down -----------------------------------------------------------------------------------------


def test_a_lower_level_is_suggested_only_after_ten_answers_and_clearly_below_the_edge():
    assert r.suggested_level(3, 1000, 9) is None  # not enough answers
    assert r.suggested_level(3, 1100, 50) is None  # exactly 50 below the edge is not "more than 50"
    assert r.suggested_level(3, 1099.9, 10) == 2
    assert r.suggested_level(4, 900, 10) == 1  # the level the rating belongs to, not just one lower


def test_the_first_level_is_never_given_a_lower_suggestion():
    assert r.suggested_level(1, 600, 500) is None


# --- placement ---------------------------------------------------------------------------------------------------------


def test_placement_cannot_place_anyone_in_expert():
    assert r.placement_level(1600) == 4
    assert r.placement_level(1349) == 4
    assert r.placement_level(1200) == 3
    assert r.placement_level(900) == 1


def test_there_is_a_step_size_for_every_placement_question_and_they_shrink():
    assert len(r.PLACEMENT_K) == r.PLACEMENT_QUESTIONS
    assert list(r.PLACEMENT_K) == sorted(r.PLACEMENT_K, reverse=True)
