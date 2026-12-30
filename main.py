"""FastAPI application for the student registration demonstration."""

import json
import logging
import secrets
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from ai_assistant import answer_question
from models import (
    ChatRequest,
    ChatResponse,
    Course,
    RegistrationDetails,
    RegistrationRequest,
    RegistrationResponse,
    SampleRegistrationDetails,
    StudentRecord,
)

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
REGISTRATION_STATUSES = ("Submitted", "Under Review", "Approved", "Rejected")
logger = logging.getLogger(__name__)


def load_json_file(filename: str):
    path = DATA_DIR / filename
    try:
        with path.open(encoding="utf-8") as data_file:
            return json.load(data_file)
    except FileNotFoundError as exc:
        raise RuntimeError(f"Required data file is missing: {filename}") from exc
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"Required data file contains invalid JSON: {filename}") from exc


courses_data = load_json_file("courses.json")
sample_students_data = load_json_file("students.json")
institution_data = load_json_file("institution.json")
courses = [Course.model_validate(item) for item in courses_data]
sample_students = [StudentRecord.model_validate(item) for item in sample_students_data]
registrations: dict[str, RegistrationDetails] = {}
registration_lock = Lock()
student_emails = {student.email.lower() for student in sample_students}

app = FastAPI(
    title="Student Registration Demo API",
    description="Demonstration-only student registration API; records are stored in memory.",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.get("/")
def welcome():
    return {"message": "Welcome to the Student Registration Demo API."}


@app.get("/api/courses", response_model=list[Course])
def get_courses():
    return courses


@app.get("/api/sample-students", response_model=list[StudentRecord])
def get_sample_students():
    return sample_students


@app.post("/api/register", response_model=RegistrationResponse, status_code=201)
def register_student(request: RegistrationRequest):
    course = next(
        (item for item in courses if item.course_name.casefold() == request.course_applying_for.casefold()),
        None,
    )
    if not course:
        raise HTTPException(status_code=422, detail="Select a course from the available courses.")

    with registration_lock:
        if request.email in student_emails:
            raise HTTPException(status_code=409, detail="A registration already exists for this email.")

        while True:
            registration_id = f"REG-{secrets.token_hex(4).upper()}"
            if registration_id not in registrations:
                break
        student_id = f"STU-{secrets.token_hex(4).upper()}"
        details = RegistrationDetails(
            registration_id=registration_id,
            student_id=student_id,
            **request.model_dump(),
            registration_status="Submitted",
        )
        registrations[registration_id] = details
        student_emails.add(request.email)

    return RegistrationResponse(
        message="Your demonstration registration was submitted successfully.",
        registration=details,
    )


@app.get(
    "/api/registration/{registration_id}",
    response_model=RegistrationDetails | SampleRegistrationDetails,
)
def get_registration(registration_id: str):
    normalized_id = registration_id.strip().upper()
    if normalized_id in registrations:
        return registrations[normalized_id]

    student = next(
        (item for item in sample_students if item.registration_id.upper() == normalized_id),
        None,
    )
    if student:
        return SampleRegistrationDetails(
            registration_id=student.registration_id,
            full_name=student.student_name,
            email=student.email,
            course_applying_for=student.course,
            registration_status=student.registration_status,
        )
    raise HTTPException(status_code=404, detail="No registration was found for that ID.")


@app.post("/api/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=422, detail="Enter a question for the assistant.")
    try:
        answer, ai_available = answer_question(question, str(DATA_DIR))
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return ChatResponse(answer=answer, ai_available=ai_available)


FRONTEND_DIR = next(
    (
        path
        for path in (BASE_DIR.parent / "frontend", BASE_DIR / "frontend")
        if path.is_dir()
    ),
    None,
)
if FRONTEND_DIR is not None:
    app.mount("/site", StaticFiles(directory=FRONTEND_DIR, html=True), name="site")
else:
    logger.warning("Frontend directory not found; starting in API-only mode.")
