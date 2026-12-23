from sqlalchemy.orm import Session

from app.prompts.study_prompts import build_study_prompt
from app.rag.retriever import retrieve
from app.schemas.study import SourceExcerpt, StudyChatRequest, StudyChatResponse
from app.services import ai_service
from app.services import skill_rating as rating


def ask(db: Session, user_id: int, request: StudyChatRequest) -> StudyChatResponse:
    chunks = retrieve(db, request.question, user_id=user_id, course_id=request.course_id, top_k=request.top_k)
    result = ai_service.answer(db, user_id, request.question, chunks)
    prompt = build_study_prompt(request.question, result.sent, result.level)  # exactly what was, or would be, sent

    return StudyChatResponse(
        question=request.question,
        answer=result.text,
        model=result.model,
        used_llm=result.used_llm,
        notice=result.notice,
        level_name=rating.level_name(result.level) if result.used_llm and result.level else None,
        sources=[
            SourceExcerpt(
                document_id=c.document_id,
                document_filename=c.document_filename,
                page_number=c.page_number,
                similarity=c.similarity,
                excerpt=c.content,
            )
            for c in chunks
        ],
        prompt=prompt,
    )
