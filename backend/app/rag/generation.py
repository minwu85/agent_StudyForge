"""The answer when no model writes one: the closest matching passage, said plainly.

The model itself is behind `services/ai_service.py` (0.22.0); this is what it falls back to.
"""

from app.rag.retriever import RetrievedChunk

NO_MODEL_NAME = "none (closest passage)"


def extractive_answer(chunks: list[RetrievedChunk]) -> str:
    if not chunks:
        return "I couldn't find anything in your uploaded material to answer this."
    return f"Here is the closest matching passage from your material:\n\n\"{chunks[0].content}\""
