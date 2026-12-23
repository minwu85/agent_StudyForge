"""The default tool set: thin wrappers over existing services, bound to one database session.

Names follow the roadmap's tool list (section 20). Tools return the services' own objects; the
orchestrator decides how to present them.
"""

from sqlalchemy.orm import Session

from app.models.question import Difficulty
from app.rag import retriever
from app.schemas.quiz import QuestionGenerationRequest
from app.schemas.tutor import TutorSessionCreateRequest
from app.services import ai_service, memory_service, quiz_service, tutor_service
from app.tools.registry import Tool, ToolRegistry


def build_default_registry(db: Session | None, user_id: int) -> ToolRegistry:
    """Every tool acts for `user_id` and nobody else: the id is bound here, never taken from the agent's arguments."""
    registry = ToolRegistry()

    registry.register(
        Tool(
            "search_knowledge",
            "Semantic search over the student's uploaded material; returns the best-matching chunks.",
            lambda question, course_id, top_k=4: retriever.retrieve(db, question, user_id=user_id, course_id=course_id, top_k=top_k),
        )
    )
    registry.register(
        Tool(
            "compose_answer",
            "Compose an answer from retrieved chunks: with the language model if it is switched on, else the closest passage.",
            lambda question, chunks: ai_service.answer(db, user_id, question, chunks),
        )
    )
    registry.register(
        Tool(
            "generate_questions",
            "Quiz Agent: generate multiple-choice questions from uploaded documents and store the accepted ones.",
            lambda course_id, difficulty, count: quiz_service.generate_questions(
                db,
                user_id,
                QuestionGenerationRequest(course_id=course_id, difficulty=Difficulty(difficulty) if difficulty else None, question_count=count),
            ),
        )
    )
    registry.register(
        Tool(
            "start_tutor_session",
            "Tutor Agent: start an adaptive explain-then-question session over the uploaded material.",
            lambda course_id: tutor_service.create_session(db, user_id, TutorSessionCreateRequest(course_id=course_id)),
        )
    )
    registry.register(
        Tool(
            "get_weak_topics",
            "Learning memory: weak and strong topics, a practice recommendation, and recent mistakes.",
            lambda: memory_service.get_memory_profile(db, user_id),
        )
    )

    return registry
