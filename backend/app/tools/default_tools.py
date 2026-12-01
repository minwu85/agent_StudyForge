"""The default tool set: thin wrappers over existing services, bound to one database session.

Names follow the roadmap's tool list (section 20). Tools return the services' own objects; the
orchestrator decides how to present them.
"""

from sqlalchemy.orm import Session

from app.models.question import Difficulty
from app.rag import generation, retriever
from app.schemas.quiz import QuestionGenerationRequest
from app.schemas.tutor import TutorSessionCreateRequest
from app.services import memory_service, quiz_service, tutor_service
from app.tools.registry import Tool, ToolRegistry


def build_default_registry(db: Session | None) -> ToolRegistry:
    registry = ToolRegistry()

    registry.register(
        Tool(
            "search_knowledge",
            "Semantic search over the student's uploaded material; returns the best-matching chunks.",
            lambda question, course_id, top_k=4: retriever.retrieve(db, question, course_id=course_id, top_k=top_k),
        )
    )
    registry.register(
        Tool(
            "compose_answer",
            "Compose an answer from retrieved chunks. Currently a labelled stub: no LLM is connected.",
            lambda chunks: generation.generate_answer(chunks),
        )
    )
    registry.register(
        Tool(
            "generate_questions",
            "Quiz Agent: generate multiple-choice questions from uploaded documents and store the accepted ones.",
            lambda course_id, difficulty, count: quiz_service.generate_questions(
                db,
                QuestionGenerationRequest(course_id=course_id, difficulty=Difficulty(difficulty), question_count=count),
            ),
        )
    )
    registry.register(
        Tool(
            "start_tutor_session",
            "Tutor Agent: start an adaptive explain-then-question session over the uploaded material.",
            lambda course_id: tutor_service.create_session(db, TutorSessionCreateRequest(course_id=course_id)),
        )
    )
    registry.register(
        Tool(
            "get_weak_topics",
            "Learning memory: weak and strong topics, a practice recommendation, and recent mistakes.",
            lambda: memory_service.get_memory_profile(db),
        )
    )

    return registry
