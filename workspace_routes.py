
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    EmailStr,
    field_validator
)
from sqlalchemy.orm import Session
from urllib.parse import urlsplit

from models.application import Application
from models.workspace import (
    ApplicationWorkspace,
    ApplicationActivity
)


class WorkspaceRequest(BaseModel):

    model_config = ConfigDict(extra="forbid")

    job_url: str | None = Field(None, max_length=2048)
    job_description: str | None = Field(None, max_length=30000)
    company_website: str | None = Field(None, max_length=2048)

    recruiter_name: str | None = Field(None, max_length=150)
    recruiter_email: EmailStr | None = Field(None, max_length=255)
    recruiter_phone: str | None = Field(None, max_length=50)
    recruiter_linkedin: str | None = Field(None, max_length=2048)

    job_type: Literal[
        "Full-time",
        "Part-time",
        "Internship",
        "Contract",
        "Freelance"
    ] | None = None

    work_mode: Literal[
        "Remote",
        "Hybrid",
        "On-site"
    ] | None = None

    salary_expectation: str | None = Field(None, max_length=100)

    priority: Literal[
        "Low",
        "Medium",
        "High"
    ] = "Medium"

    deadline: date | None = None
    follow_up_date: date | None = None

    skills_required: str | None = Field(None, max_length=10000)
    personal_notes: str | None = Field(None, max_length=20000)

    @field_validator("*", mode="before")
    @classmethod
    def clean_strings(cls, value):

        if isinstance(value, str):
            return value.strip() or None

        return value

    @field_validator(
        "job_url",
        "company_website",
        "recruiter_linkedin"
    )
    @classmethod
    def validate_url(cls, value):

        if value is None:
            return None

        if any(
            character.isspace() or ord(character) < 32
            for character in value
        ) or "\\" in value:
            raise ValueError("Invalid URL.")

        try:
            parsed = urlsplit(value)

            if (
                parsed.scheme not in ("https", "http")
                or not parsed.hostname
                or parsed.username is not None
                or parsed.password is not None
            ):
                raise ValueError("Invalid website URL.")

            parsed.port

        except ValueError:
            raise ValueError("Enter a valid HTTP or HTTPS URL.")

        return value


class ActivityRequest(BaseModel):

    model_config = ConfigDict(extra="forbid")

    activity_type: Literal[
        "Note",
        "Follow-up",
        "Email",
        "Phone Call",
        "Recruiter Contact",
        "Interview Update",
        "Other"
    ]

    title: str = Field(min_length=1, max_length=255)

    description: str | None = Field(
        None,
        max_length=10000
    )

    @field_validator("title")
    @classmethod
    def validate_title(cls, value):

        value = value.strip()

        if not value:
            raise ValueError("Title is required.")

        return value


def serialize_workspace(workspace):

    fields = WorkspaceRequest.model_fields.keys()

    if workspace is None:
        return WorkspaceRequest().model_dump(mode="json")

    return {
        field: getattr(workspace, field)
        for field in fields
    }


def serialize_activity(activity):

    return {
        "id": activity.id,
        "application_id": activity.application_id,
        "activity_type": activity.activity_type,
        "title": activity.title,
        "description": activity.description,
        "created_at": activity.created_at
    }


def create_workspace_router(
    get_db,
    get_current_user,
    check_origin
):

    router = APIRouter(
        prefix="/workspace",
        tags=["Application Workspace"]
    )

    def get_owned_application(
        application_id,
        user_id,
        db
    ):

        application = db.query(Application).filter(
            Application.id == application_id,
            Application.user_id == user_id
        ).first()

        if application is None:

            raise HTTPException(
                status_code=404,
                detail="Application not found."
            )

        return application

    # GET APPLICATION WORKSPACE

    @router.get("/{application_id}")
    def get_workspace(
        application_id: int,
        db: Session = Depends(get_db),
        user=Depends(get_current_user)
    ):

        application = get_owned_application(
            application_id,
            user.id,
            db
        )

        workspace = db.query(
            ApplicationWorkspace
        ).filter(
            ApplicationWorkspace.application_id
            == application_id
        ).first()

        return {
            "application": {
                "id": application.id,
                "company": application.company,
                "role": application.role,
                "location": application.location,
                "status": application.status,
                "stipend": application.stipend,
                "applied_date": application.applied_date
            },
            "workspace": serialize_workspace(workspace)
        }

    # CREATE OR UPDATE WORKSPACE

    @router.put(
        "/{application_id}",
        dependencies=[Depends(check_origin)]
    )
    def update_workspace(
        application_id: int,
        payload: WorkspaceRequest,
        db: Session = Depends(get_db),
        user=Depends(get_current_user)
    ):

        get_owned_application(
            application_id,
            user.id,
            db
        )

        workspace = db.query(
            ApplicationWorkspace
        ).filter(
            ApplicationWorkspace.application_id
            == application_id
        ).first()

        created = workspace is None

        if created:

            workspace = ApplicationWorkspace(
                application_id=application_id
            )

            db.add(workspace)

        values = payload.model_dump()

        changed_fields = []

        for field, value in values.items():

            if getattr(workspace, field) != value:

                setattr(workspace, field, value)

                changed_fields.append(field)

        if created or changed_fields:

            activity = ApplicationActivity(
                application_id=application_id,
                activity_type="Workspace Update",
                title=(
                    "Workspace created"
                    if created
                    else "Workspace updated"
                ),
                description=(
                    ", ".join(
                        field.replace("_", " ").title()
                        for field in changed_fields
                    )
                    or "Application workspace initialized."
                )
            )

            db.add(activity)

        db.commit()
        db.refresh(workspace)

        return {
            "message": "Workspace saved successfully.",
            "workspace": serialize_workspace(workspace)
        }

    # GET ACTIVITY TIMELINE

    @router.get("/{application_id}/activities")
    def get_activities(
        application_id: int,
        limit: int = 50,
        offset: int = 0,
        db: Session = Depends(get_db),
        user=Depends(get_current_user)
    ):

        get_owned_application(
            application_id,
            user.id,
            db
        )

        if not 1 <= limit <= 100 or offset < 0:

            raise HTTPException(
                status_code=422,
                detail="Invalid pagination."
            )

        activities = db.query(
            ApplicationActivity
        ).filter(
            ApplicationActivity.application_id
            == application_id
        ).order_by(
            ApplicationActivity.created_at.desc(),
            ApplicationActivity.id.desc()
        ).offset(offset).limit(limit).all()

        return {
            "activities": [
                serialize_activity(activity)
                for activity in activities
            ]
        }

    # ADD MANUAL ACTIVITY

    @router.post(
        "/{application_id}/activities",
        status_code=201,
        dependencies=[Depends(check_origin)]
    )
    def add_activity(
        application_id: int,
        payload: ActivityRequest,
        db: Session = Depends(get_db),
        user=Depends(get_current_user)
    ):

        get_owned_application(
            application_id,
            user.id,
            db
        )

        activity = ApplicationActivity(
            application_id=application_id,
            activity_type=payload.activity_type,
            title=payload.title,
            description=payload.description
        )

        db.add(activity)
        db.commit()
        db.refresh(activity)

        return {
            "message": "Activity added successfully.",
            "activity": serialize_activity(activity)
        }

    return router
