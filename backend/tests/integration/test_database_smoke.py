from sqlalchemy import func, select

from app.database.seed import SAMPLE_QUESTIONS, WEEKS
from app.models.coding import CodingQuestion
from app.models.course import Week
from app.models.document import DocumentChunk
from app.models.question import Question
from app.sandbox.samples import SAMPLE_CODING_QUESTIONS


def test_the_real_seed_logic_populates_everything(db, course):
    assert db.scalar(select(func.count()).select_from(Week)) == len(WEEKS)
    assert db.scalar(select(func.count()).select_from(Question)) == len(SAMPLE_QUESTIONS)
    assert db.scalar(select(func.count()).select_from(CodingQuestion)) == len(SAMPLE_CODING_QUESTIONS)


def test_every_question_belongs_to_the_week_for_its_topic(db, course):
    week_titles = {w.id: w.title for w in db.scalars(select(Week))}
    topic_for_title = {title: topic for _, title, topic in WEEKS}
    for question in db.scalars(select(Question)):
        assert topic_for_title[week_titles[question.week_id]] == question.topic


def test_chunks_with_a_vector_column_can_be_stored_and_read_back(db, material):
    chunks = db.scalars(select(DocumentChunk).order_by(DocumentChunk.chunk_index)).all()
    assert [c.page_number for c in chunks] == [1, 2, 3]
    assert chunks[0].content.startswith("A binary heap")


def test_the_health_endpoint_and_course_list_work_through_the_real_routes(client, course):
    assert client.get("/api/health").json() == {"status": "ok"}
    (listed,) = client.get("/api/courses").json()
    assert listed["name"] == "Introduction to Computer Science"
