from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    admin_users,
    agent,
    ai,
    auth,
    coding,
    courses,
    dashboard,
    documents,
    evaluation,
    memory,
    messages,
    mistakes,
    plan,
    preferences,
    progress,
    questions,
    quizzes,
    results,
    skills,
    study,
    tutor,
)
from app.api.text_guard import refuse_unstorable_text
from app.config import settings
from app.security import config_check
from app.security.guard import RequestGuard, SecurityHeaders

config_check.enforce(settings)  # refuses to start rather than run unsafely

_docs = settings.environment != "production"
app = FastAPI(
    title="StudyForge API",
    dependencies=[Depends(refuse_unstorable_text)],
    docs_url="/docs" if _docs else None,
    redoc_url="/redoc" if _docs else None,
    openapi_url="/openapi.json" if _docs else None,
)

# Middleware added last runs first: headers on everything, then CORS (so a refusal can be read by the app), then the guard.
app.add_middleware(RequestGuard)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeaders)

app.include_router(admin_users.router)
app.include_router(agent.router)
app.include_router(ai.router)
app.include_router(auth.router)
app.include_router(coding.router)
app.include_router(courses.router)
app.include_router(dashboard.router)
app.include_router(documents.router)
app.include_router(evaluation.router)
app.include_router(memory.router)
app.include_router(messages.router)
app.include_router(mistakes.router)
app.include_router(plan.router)
app.include_router(preferences.router)
app.include_router(progress.router)
app.include_router(questions.router)
app.include_router(quizzes.router)
app.include_router(results.router)
app.include_router(skills.router)
app.include_router(study.router)
app.include_router(tutor.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok"}
