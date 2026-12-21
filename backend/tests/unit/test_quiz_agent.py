import random

import pytest

from app.agents import quiz_agent
from app.agents.evaluation_agent import evaluate_generated_question
from app.models.question import AnswerOption, Difficulty

LETTERS = list(AnswerOption)


def _option_texts(question):
    return [question.option_a, question.option_b, question.option_c, question.option_d]


def _filled(question):
    answer = _option_texts(question)[LETTERS.index(question.correct_answer)]
    return question.question_text.replace("_____", answer, 1)


def test_candidate_terms_skip_stopwords_and_dedupe_ignoring_case():
    assert quiz_agent._candidate_terms("This heap uses their heap with Heap values") == ["heap", "uses", "values"]


@pytest.mark.parametrize("seed", range(40))
def test_cloze_question_is_valid_and_grounded(chunks, seed):
    random.seed(seed)
    pool = list(dict.fromkeys(t for c in chunks for t in quiz_agent._candidate_terms(c.content)))
    built = quiz_agent._build_cloze_question(chunks[0], pool)

    assert built is not None
    question_text, options, answer = built
    assert evaluate_generated_question(question_text, options, answer).is_valid
    # filling the blank must reproduce text that is really in the source chunk
    assert question_text.replace("_____", answer, 1) in chunks[0].content


def test_cloze_needs_enough_distractors(chunks):
    assert quiz_agent._build_cloze_question(chunks[0], ["alpha", "beta"]) is None


def test_cloze_needs_a_long_enough_sentence():
    chunk = type("C", (), {"content": "Too short."})()
    assert quiz_agent._build_cloze_question(chunk, ["alpha", "beta", "gamma", "delta"]) is None


def test_generate_questions_maps_correct_letter_to_the_right_option(chunks, monkeypatch):
    monkeypatch.setattr(quiz_agent, "_select_chunks", lambda db, user_id, course_id, week_ids: list(chunks))
    random.seed(1)

    result = quiz_agent.generate_questions(None, 9, 1, None, None, Difficulty.HARD, 3)

    assert len(result.questions) == 3 and result.rejected == []
    for question in result.questions:
        # if the letter pointed at the wrong option, the filled sentence would not be in the source
        assert any(_filled(question) in c.content for c in chunks)
        assert question.week_id == 3
        assert question.source_document_id == 10
        assert question.topic == "Generated"
        assert question.difficulty == Difficulty.HARD


def test_generate_questions_stops_at_requested_count_and_uses_topic_label(chunks, monkeypatch):
    monkeypatch.setattr(quiz_agent, "_select_chunks", lambda db, user_id, course_id, week_ids: list(chunks))
    result = quiz_agent.generate_questions(None, 9, 1, None, "Data Structures", Difficulty.EASY, 1)
    assert len(result.questions) == 1
    assert result.questions[0].topic == "Data Structures"


def test_chunk_without_a_week_is_rejected_with_a_reason(chunks, monkeypatch):
    for chunk in chunks:
        chunk.document.week_id = None
    monkeypatch.setattr(quiz_agent, "_select_chunks", lambda db, user_id, course_id, week_ids: list(chunks))

    result = quiz_agent.generate_questions(None, 9, 1, None, None, Difficulty.MEDIUM, 2)

    assert result.questions == []
    assert {r.reason for r in result.rejected} == {"Document has no associated week"}


def test_requested_week_is_the_fallback_for_a_document_without_one(chunks, monkeypatch):
    for chunk in chunks:
        chunk.document.week_id = None
    monkeypatch.setattr(quiz_agent, "_select_chunks", lambda db, user_id, course_id, week_ids: list(chunks))

    result = quiz_agent.generate_questions(None, 9, 1, [7], None, Difficulty.MEDIUM, 1)

    assert result.questions[0].week_id == 7
