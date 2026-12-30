"""Pydantic request and response models for the registration API."""

import re
from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Course(BaseModel):
    model_config = ConfigDict(extra="forbid")

    course_id: str
    course_name: str
    duration: str
    eligibility: str
    description: str


class StudentRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    registration_id: str
    student_name: str
    email: str
    course: str
    registration_status: Literal["Submitted", "Under Review", "Approved", "Rejected"]


class RegistrationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=2, max_length=100)
    date_of_birth: date
    gender: Literal["Female", "Male", "Non-binary", "Prefer not to say"]
    email: str = Field(min_length=3, max_length=254)
    mobile_number: str
    address: str = Field(min_length=5, max_length=500)
    previous_qualification: str = Field(min_length=2, max_length=100)
    school_college_name: str = Field(min_length=2, max_length=150)
    passing_year: int = Field(ge=1950, le=date.today().year)
    score_type: Literal["Percentage", "CGPA"]
    academic_score: float = Field(ge=0, le=100)
    course_applying_for: str = Field(min_length=2, max_length=120)
    academic_year: str = Field(pattern=r"^\d{4}-\d{4}$")
    parent_guardian_name: str = Field(min_length=2, max_length=100)
    parent_contact_number: str
    emergency_contact_number: str

    @field_validator("full_name", "address", "previous_qualification", "school_college_name", "course_applying_for", "parent_guardian_name")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field cannot be blank.")
        return cleaned

    @field_validator("email")
    @classmethod
    def valid_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", cleaned):
            raise ValueError("Enter a valid email address.")
        return cleaned

    @field_validator("mobile_number", "parent_contact_number", "emergency_contact_number")
    @classmethod
    def valid_indian_mobile(cls, value: str) -> str:
        digits = re.sub(r"\D", "", value)
        if digits.startswith("91") and len(digits) == 12:
            digits = digits[2:]
        if not re.fullmatch(r"[6-9]\d{9}", digits):
            raise ValueError("Enter a valid 10-digit Indian mobile number.")
        return digits

    @field_validator("date_of_birth")
    @classmethod
    def birth_date_must_be_in_past(cls, value: date) -> date:
        if value >= date.today():
            raise ValueError("Date of birth must be in the past.")
        return value

    @field_validator("academic_score")
    @classmethod
    def score_in_selected_range(cls, value: float, info) -> float:
        score_type = info.data.get("score_type")
        if score_type == "CGPA" and value > 10:
            raise ValueError("CGPA must be between 0 and 10.")
        return value


class RegistrationDetails(BaseModel):
    model_config = ConfigDict(extra="forbid")

    registration_id: str
    student_id: str
    full_name: str
    date_of_birth: date
    gender: str
    email: str
    mobile_number: str
    address: str
    previous_qualification: str
    school_college_name: str
    passing_year: int
    academic_score: float
    score_type: str
    course_applying_for: str
    academic_year: str
    parent_guardian_name: str
    parent_contact_number: str
    emergency_contact_number: str
    registration_status: Literal["Submitted", "Under Review", "Approved", "Rejected"]
    demonstration_only: bool = True


class SampleRegistrationDetails(BaseModel):
    model_config = ConfigDict(extra="forbid")

    registration_id: str
    full_name: str
    email: str
    course_applying_for: str
    registration_status: Literal["Submitted", "Under Review", "Approved", "Rejected"]
    demonstration_only: bool = True


class RegistrationResponse(BaseModel):
    message: str
    registration: RegistrationDetails


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=2000)


class ChatResponse(BaseModel):
    answer: str
    ai_available: bool
