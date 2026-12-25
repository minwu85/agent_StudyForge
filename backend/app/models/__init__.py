"""Importing this package registers every table on `Base.metadata`.

seed.py calls `Base.metadata.create_all`, which only creates tables for models that have been
imported. Every model module must be imported here, or its table silently won't exist.
"""

from app.models.agent import AgentRun, AgentStep
from app.models.coding import CodeSubmission, CodingQuestion
from app.models.course import Course, Week
from app.models.document import Document, DocumentChunk, DocumentStatus
from app.models.evaluation import EvaluationMetric, EvaluationRun
from app.models.llm import LlmUsage
from app.models.memory import LearningProfile, Mistake
from app.models.message import Message
from app.models.preferences import UserPreferences
from app.models.question import AnswerOption, Difficulty, Question
from app.models.quiz import Quiz, QuizQuestion, QuizStatus
from app.models.skill import PlacementRun, SkillEvent, SkillLevel, SkillProfile
from app.models.tutor import TutorSession, TutorSessionStatus, TutorTurn
from app.models.user import User, UserRole, UserSession

__all__ = [
    "LlmUsage",
    "Message",
    "AgentRun",
    "AgentStep",
    "AnswerOption",
    "CodeSubmission",
    "CodingQuestion",
    "Course",
    "Difficulty",
    "Document",
    "DocumentChunk",
    "DocumentStatus",
    "EvaluationMetric",
    "EvaluationRun",
    "LearningProfile",
    "Mistake",
    "PlacementRun",
    "Question",
    "Quiz",
    "QuizQuestion",
    "QuizStatus",
    "SkillEvent",
    "SkillLevel",
    "SkillProfile",
    "TutorSession",
    "TutorSessionStatus",
    "TutorTurn",
    "User",
    "UserPreferences",
    "UserRole",
    "UserSession",
    "Week",
]
