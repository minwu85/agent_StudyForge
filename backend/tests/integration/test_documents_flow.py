import os
from types import SimpleNamespace

import pytest
from sqlalchemy import func, select

from app.config import settings
from app.models.document import EMBEDDING_DIMENSIONS, DocumentChunk
from app.models.question import Question
from app.rag import pipeline

SENTENCES = [
    "A binary heap stores elements in an array so the smallest element is always at the root.",
    "Hash tables compute an index from the key which gives constant average lookup cost.",
    "A stack removes the most recently added element first while a queue removes the oldest.",
]


def make_pdf(lines: list[str]) -> bytes:
    """A one-page text PDF with a correct cross-reference table (no PDF library needed)."""
    body = "BT /F1 11 Tf 72 720 Td 14 TL " + " T* ".join(f"({line}) Tj" for line in lines) + " ET"
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(body)} >>\nstream\n{body}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for number, content in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n{content}\nendobj\n".encode()
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    out += "".join(f"{offset:010d} 00000 n \n" for offset in offsets).encode()
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out


@pytest.fixture
def fake_embeddings(monkeypatch, tmp_path):
    monkeypatch.setattr(pipeline, "embed_texts", lambda texts: [[0.0] * EMBEDDING_DIMENSIONS for _ in texts])
    monkeypatch.setattr(settings, "storage_dir", str(tmp_path / "documents"))


def upload(client, course, data: bytes, name="lecture.pdf", week_id=None):
    form = {"course_id": str(course.id), **({"week_id": str(week_id)} if week_id else {})}
    return client.post("/api/documents/upload", data=form, files={"file": (name, data, "application/pdf")})


def test_uploading_a_pdf_runs_the_real_pipeline_and_stores_chunks(client, db, course, fake_embeddings):
    response = upload(client, course, make_pdf(SENTENCES), week_id=course.weeks[0].id)

    assert response.status_code == 200, response.text
    document = response.json()
    assert (document["status"], document["page_count"], document["filename"]) == ("ready", 1, "lecture.pdf")
    assert document["chunk_count"] >= 1 and document["week_id"] == course.weeks[0].id
    stored = db.scalars(select(DocumentChunk)).all()
    assert len(stored) == document["chunk_count"] and "binary heap" in stored[0].content
    assert os.path.exists(os.path.join(settings.storage_dir, os.listdir(settings.storage_dir)[0]))


def test_documents_can_be_listed_and_fetched(client, course, fake_embeddings):
    document_id = upload(client, course, make_pdf(SENTENCES)).json()["id"]

    assert [d["id"] for d in client.get("/api/documents", params={"course_id": course.id}).json()] == [document_id]
    assert client.get(f"/api/documents/{document_id}").json()["status"] == "ready"
    assert client.get("/api/documents/999").status_code == 404


def test_a_non_pdf_is_rejected(client, course, fake_embeddings):
    assert upload(client, course, b"hello", name="notes.txt").status_code == 400


def test_a_corrupt_pdf_is_stored_as_failed_with_a_reason_not_a_server_error(client, course, fake_embeddings):
    response = upload(client, course, b"%PDF-1.4\nbroken beyond this line")  # starts as a PDF does (0.27.0)

    assert response.status_code == 200
    document = response.json()
    assert document["status"] == "failed" and document["error_message"]


def test_deleting_a_document_removes_its_chunks_and_file(client, db, course, fake_embeddings):
    document_id = upload(client, course, make_pdf(SENTENCES)).json()["id"]

    assert client.delete(f"/api/documents/{document_id}").status_code in (200, 204)

    db.expire_all()
    assert db.scalar(select(func.count()).select_from(DocumentChunk)) == 0
    assert os.listdir(settings.storage_dir) == []
    assert client.get(f"/api/documents/{document_id}").status_code == 404


def test_deleting_a_document_keeps_the_questions_generated_from_it(client, db, course, material):
    """Generated questions point at their source document; deleting the document must not fail or wipe them."""
    body = client.post("/api/quizzes/generate-questions", json={"course_id": course.id, "topic": "G", "question_count": 2}).json()
    assert len(body["accepted"]) == 2

    response = client.delete(f"/api/documents/{material.id}")

    assert response.status_code in (200, 204), response.text
    db.expire_all()
    kept = db.scalars(select(Question).where(Question.topic == "G")).all()
    assert len(kept) == 2 and all(q.source_document_id is None for q in kept)


def test_searching_returns_the_retrievers_results_in_the_documented_shape(client, course, material, monkeypatch):
    chunk = SimpleNamespace(document_id=material.id, document_filename="notes.pdf", page_number=2, content="hash text", similarity=0.77)
    monkeypatch.setattr("app.services.document_service.retrieve", lambda db, query, user_id, course_id=None, top_k=5: [chunk])

    result = client.post("/api/documents/search", json={"query": "hash", "course_id": course.id}).json()

    assert result == [{"document_id": material.id, "document_filename": "notes.pdf", "page_number": 2, "content": "hash text", "similarity": 0.77}]


def test_the_study_endpoint_builds_a_cited_prompt_and_says_no_model_wrote_it(client, course, material, monkeypatch):
    chunk = SimpleNamespace(document_id=material.id, document_filename="notes.pdf", page_number=1, content="Heaps keep the minimum at the root.", similarity=0.9)
    monkeypatch.setattr("app.services.study_service.retrieve", lambda db, question, user_id, course_id=None, top_k=5: [chunk])

    body = client.post("/api/study/chat", json={"question": "What is a heap?", "course_id": course.id}).json()

    assert body["used_llm"] is False and body["notice"] and "Heaps keep the minimum" in body["answer"]
    assert "[1]" in body["prompt"] and "notes.pdf" in body["prompt"] and "What is a heap?" in body["prompt"]
    assert body["sources"][0]["page_number"] == 1
