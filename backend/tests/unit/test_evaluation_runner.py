import random
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.agents import quiz_agent, tutor_agent
from app.evaluation import runner
from app.rag import retriever
from app.schemas.evaluation import EvaluationRunRequest
from app.services import evaluation_service

EXPECTED_METRICS = [
    "retrieval.hit_at_1",
    "retrieval.hit_at_5",
    "retrieval.mrr",
    "quiz.candidate_acceptance_rate",
    "quiz.validity_rate",
    "quiz.unique_question_rate",
    "quiz.answer_position_max_share",
    "quiz.grounding_rate",
    "tutor.chunk_coverage",
]


def _patch_material(monkeypatch, chunks):
    monkeypatch.setattr(quiz_agent, "_select_chunks", lambda db, user_id, course_id, week_ids: list(chunks))
    monkeypatch.setattr(tutor_agent, "_select_chunks", lambda db, user_id, course_id, week_ids: list(chunks))


def _perfect_retriever(chunks):
    """Pretends to be a vector search that always ranks the chunk containing the query first."""

    def retrieve(db, query, user_id, course_id=None, top_k=5):
        ranked = sorted(chunks, key=lambda c: query not in c.content)
        return [SimpleNamespace(content=c.content) for c in ranked[:top_k]]

    return retrieve


def test_runner_reports_every_metric_with_sensible_values(chunks, monkeypatch):
    random.seed(3)
    _patch_material(monkeypatch, chunks)
    monkeypatch.setattr(retriever, "retrieve", _perfect_retriever(chunks))

    rows = {row.name: row for row in runner.run_evaluation(None, user_id=1, course_id=1, sample_size=3)}

    assert list(rows) == EXPECTED_METRICS
    assert rows["retrieval.hit_at_1"].value == 1.0
    assert rows["retrieval.mrr"].value == 1.0
    assert rows["quiz.candidate_acceptance_rate"].value == 1.0
    assert rows["quiz.validity_rate"].value == 1.0
    assert rows["quiz.unique_question_rate"].value == 1.0
    assert rows["quiz.grounding_rate"].value == 1.0  # holds by construction for the cloze generator
    assert 0.25 <= rows["quiz.answer_position_max_share"].value <= 1.0
    assert rows["tutor.chunk_coverage"].value == 1.0
    assert "3 usable of 3 chunks" == rows["tutor.chunk_coverage"].detail


def test_runner_surfaces_a_broken_retriever_instead_of_hiding_it(chunks, monkeypatch):
    random.seed(3)
    _patch_material(monkeypatch, chunks)
    monkeypatch.setattr(retriever, "retrieve", lambda db, query, user_id, course_id=None, top_k=5: [])  # finds nothing

    rows = {row.name: row.value for row in runner.run_evaluation(None, user_id=1, course_id=1, sample_size=3)}

    assert rows["retrieval.hit_at_1"] == 0.0 and rows["retrieval.mrr"] == 0.0


def test_runner_raises_when_there_is_no_material(monkeypatch):
    _patch_material(monkeypatch, [])
    with pytest.raises(runner.NoMaterialError):
        runner.run_evaluation(None, user_id=1, course_id=1)


def test_service_turns_missing_material_into_a_404(monkeypatch):
    def no_material(db, user_id, course_id, sample_size):
        raise runner.NoMaterialError("none")

    monkeypatch.setattr(evaluation_service.runner, "run_evaluation", no_material)

    with pytest.raises(HTTPException) as error:
        evaluation_service.run_evaluation(None, 1, EvaluationRunRequest(course_id=1))

    assert error.value.status_code == 404


def test_service_stores_one_metric_row_per_runner_row(monkeypatch):
    rows = [runner.MetricRow("retrieval.mrr", 0.5, "detail"), runner.MetricRow("quiz.validity_rate", 1.0)]
    monkeypatch.setattr(evaluation_service.runner, "run_evaluation", lambda db, user_id, course_id, sample_size: rows)
    monkeypatch.setattr(evaluation_service.evaluation_repository, "save", lambda db, run: run)

    run = evaluation_service.run_evaluation(None, 1, EvaluationRunRequest(course_id=4, sample_size=7))

    assert (run.course_id, run.sample_size) == (4, 7)
    assert [(m.name, m.value, m.detail) for m in run.metrics] == [("retrieval.mrr", 0.5, "detail"), ("quiz.validity_rate", 1.0, None)]


@pytest.mark.parametrize("sample_size", [0, 101])
def test_request_rejects_an_out_of_range_sample_size(sample_size):
    with pytest.raises(ValueError):
        EvaluationRunRequest(course_id=1, sample_size=sample_size)
