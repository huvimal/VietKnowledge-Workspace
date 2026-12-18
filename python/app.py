"""Local API with authenticated, workspace-scoped document retrieval."""
import os
from functools import lru_cache
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from generation import answer
from store import Store

app = FastAPI(title="VietKnowledge Workspace", version="0.1.0")
bearer = HTTPBearer(auto_error=False)


@lru_cache
def database():
    return Store()


def current_user(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]):
    user = database().authenticate(credentials.credentials) if credentials else None
    if not user:
        raise HTTPException(401, "Token missing, invalid or expired.", headers={"WWW-Authenticate": "Bearer"})
    return user


User = Annotated[str, Depends(current_user)]


class Login(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=160)


class Revision(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=160)
    body: str = Field(min_length=1, max_length=20_000)


class Document(Revision):
    visibility: Literal["workspace", "private"] = "private"


class Grant(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    allow: StrictBool


class Question(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=600)
    generate: StrictBool = False


@app.post("/login")
def login(payload: Login):
    token = database().login(payload.username, payload.password)
    if not token:
        raise HTTPException(401, "Invalid credentials.")
    return {"access_token": token, "token_type": "bearer", "expires_in": 3600}


@app.post("/workspaces/{workspace}/documents", status_code=202)
def create(workspace: str, payload: Document, user: User):
    doc_id = database().create_document(workspace, user, payload.visibility, payload.title, payload.body)
    if not doc_id:
        raise HTTPException(404, "Workspace not found.")
    return {"document_id": doc_id, "version": 1, "status": "pending"}


@app.post("/workspaces/{workspace}/documents/{doc_id}/versions", status_code=202)
def revise(workspace: str, doc_id: str, payload: Revision, user: User):
    version = database().revise(workspace, user, doc_id, payload.title, payload.body)
    if not version:
        raise HTTPException(404, "Document not found.")
    return {"document_id": doc_id, "version": version, "status": "pending"}


@app.put("/workspaces/{workspace}/documents/{doc_id}/grant")
def grant(workspace: str, doc_id: str, payload: Grant, user: User):
    if not database().grant(workspace, user, doc_id, payload.username, payload.allow):
        raise HTTPException(404, "Document or workspace member not found.")
    return {"allowed": payload.allow}


@app.get("/workspaces/{workspace}/documents/{doc_id}/versions/{version}")
def get_version(workspace: str, doc_id: str, version: int, user: User):
    result = database().version(workspace, user, doc_id, version)
    if not result:
        raise HTTPException(404, "Document version not found.")
    return result


@app.post("/workspaces/{workspace}/ask")
def ask(workspace: str, payload: Question, user: User):
    sources = database().search(workspace, user, payload.question)
    for number, row in enumerate(sources, 1):
        row["id"] = f"S{number}"
        row["url"] = f"/workspaces/{workspace}/documents/{row['document_id']}/versions/{row['version']}"
    result = {"sources": sources, "answer": None, "status": "sources_only" if sources else "no_sources"}
    if not sources or not payload.generate:
        return result
    key = os.environ.get("GROQ_API_KEY", "").strip()
    if not key:
        return {**result, "status": "groq_key_missing"}
    try:
        generated = answer(payload.question, sources, key)
    except RuntimeError as error:
        return {**result, "status": "provider_error", "error": str(error)}
    return {**result, "answer": generated, "status": "generated" if generated else "no_verified_citations"}
