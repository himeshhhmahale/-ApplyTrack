from datetime import date, time
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from models.interview import Interview
from models.application import Application
from models.user import User


class InterviewData(BaseModel):
    application_id: int = Field(gt=0)

    interview_date: date
    interview_time: time

    timezone: str = Field(
        default="Asia/Kolkata",
        max_length=100
    )

    interview_type: Literal[
        "Technical",
        "HR",
        "Final",
        "Managerial",
        "Assessment",
        "Other"
    ] = "Technical"

    interview_mode: Literal[
        "Online",
        "Offline",
        "Phone"
    ] = "Online"

    meeting_link: str | None = Field(
        default=None,
        max_length=1000
    )

    location: str | None = Field(
        default=None,
        max_length=300
    )

    notes: str | None = Field(
        default=None,
        max_length=2000
    )


class InterviewStatus(BaseModel):
    status: Literal[
        "Scheduled",
        "Completed",
        "Cancelled"
    ]


def create_interview_router(
    get_db,
    get_current_user,
    check_origin
):

    router = APIRouter(
        prefix="/interviews",
        tags=["Interviews"]
    )

    def validate_interview(data):
        validate_interview_datetime(data)

        try:
            ZoneInfo(data.timezone)
        except (ZoneInfoNotFoundError, ValueError):
            raise HTTPException(
                status_code=400,
                detail="Invalid timezone"
            )

        if data.interview_time.tzinfo is not None:
            raise HTTPException(
                status_code=400,
                detail="Use local interview time"
            )

        if data.meeting_link:
            try:
                url = urlsplit(data.meeting_link.strip())

                if (
                    url.scheme != "https"
                    or not url.hostname
                    or url.username
                    or url.password
                ):
                    raise ValueError()

            except ValueError:
                raise HTTPException(
                    status_code=400,
                    detail="Enter a valid HTTPS meeting link"
                )

    def get_application(application_id, user, db):

        application = db.query(Application).filter(
            Application.id == application_id,
            Application.user_id == user.id
        ).first()

        if application is None:
            raise HTTPException(
                status_code=404,
                detail="Application not found"
            )

        return application

    def get_interview(interview_id, user, db):

        interview = db.query(Interview).join(
            Application,
            Interview.application_id == Application.id
        ).filter(
            Interview.id == interview_id,
            Interview.user_id == user.id,
            Application.user_id == user.id
        ).first()

        if interview is None:
            raise HTTPException(
                status_code=404,
                detail="Interview not found"
            )

        return interview

    def serialize_interview(interview, application):

        return {
            "id": interview.id,
            "application_id": interview.application_id,
            "company": application.company,
            "role": application.role,
            "interview_date": interview.interview_date,
            "interview_time": interview.interview_time,
            "timezone": interview.timezone,
            "interview_type": interview.interview_type,
            "interview_mode": interview.interview_mode,
            "meeting_link": interview.meeting_link,
            "location": interview.location,
            "notes": interview.notes,
            "status": interview.status,
            "created_at": interview.created_at
        }

    @router.get("")
    def get_interviews(
        db: Session = Depends(get_db),
        user: User = Depends(get_current_user)
    ):

        records = db.query(
            Interview,
            Application
        ).join(
            Application,
            Interview.application_id == Application.id
        ).filter(
            Interview.user_id == user.id,
            Application.user_id == user.id
        ).order_by(
            Interview.interview_date.asc(),
            Interview.interview_time.asc(),
            Interview.id.asc()
        ).all()

        return [
            serialize_interview(interview, application)
            for interview, application in records
        ]

    @router.post(
        "",
        status_code=201,
        dependencies=[Depends(check_origin)]
    )
    def schedule_interview(
        data: InterviewData,
        db: Session = Depends(get_db),
        user: User = Depends(get_current_user)
    ):

        validate_interview(data)

        application = get_application(
            data.application_id,
            user,
            db
        )

        interview = Interview(
            user_id=user.id,
            application_id=application.id,
            interview_date=data.interview_date,
            interview_time=data.interview_time,
            timezone=data.timezone,
            interview_type=data.interview_type,
            interview_mode=data.interview_mode,
            meeting_link=(
                data.meeting_link.strip()
                if data.meeting_link else None
            ),
            location=(
                data.location.strip()
                if data.location else None
            ),
            notes=(
                data.notes.strip()
                if data.notes else None
            ),
            status="Scheduled"
        )

        db.add(interview)
        db.commit()
        db.refresh(interview)

        return {
            "message": "Interview scheduled successfully!",
            "interview": serialize_interview(
                interview,
                application
            )
        }

    @router.put(
        "/{interview_id}",
        dependencies=[Depends(check_origin)]
    )
    def edit_interview(
        interview_id: int,
        data: InterviewData,
        db: Session = Depends(get_db),
        user: User = Depends(get_current_user)
    ):

        interview = get_interview(
            interview_id,
            user,
            db
        )

        validate_interview(data)

        application = get_application(
            data.application_id,
            user,
            db
        )

        interview.application_id = application.id
        interview.interview_date = data.interview_date
        interview.interview_time = data.interview_time
        interview.timezone = data.timezone
        interview.interview_type = data.interview_type
        interview.interview_mode = data.interview_mode

        interview.meeting_link = (
            data.meeting_link.strip()
            if data.meeting_link else None
        )

        interview.location = (
            data.location.strip()
            if data.location else None
        )

        interview.notes = (
            data.notes.strip()
            if data.notes else None
        )

        db.commit()
        db.refresh(interview)

        return {
            "message": "Interview updated successfully!",
            "interview": serialize_interview(
                interview,
                application
            )
        }

    @router.patch(
        "/{interview_id}/status",
        dependencies=[Depends(check_origin)]
    )
    def update_interview_status(
        interview_id: int,
        data: InterviewStatus,
        db: Session = Depends(get_db),
        user: User = Depends(get_current_user)
    ):

        interview = get_interview(
            interview_id,
            user,
            db
        )

        interview.status = data.status

        db.commit()

        return {
            "message": "Interview status updated!",
            "status": interview.status
        }

    @router.delete(
        "/{interview_id}",
        dependencies=[Depends(check_origin)]
    )
    def delete_interview(
        interview_id: int,
        db: Session = Depends(get_db),
        user: User = Depends(get_current_user)
    ):

        interview = get_interview(
            interview_id,
            user,
            db
        )

        db.delete(interview)
        db.commit()

        return {
            "message": "Interview deleted successfully!"
        }

    return router


def validate_interview_datetime(data):
    from datetime import datetime, timezone

    try:
        zone = ZoneInfo(data.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="Invalid timezone."
        )

    if data.interview_time.tzinfo is not None:
        raise HTTPException(
            status_code=400,
            detail="Use local interview time."
        )

    local_datetime = datetime.combine(
        data.interview_date,
        data.interview_time
    )

    valid_instants = set()

    for fold in (0, 1):
        candidate = local_datetime.replace(
            tzinfo=zone,
            fold=fold
        )

        utc_datetime = candidate.astimezone(
            timezone.utc
        )

        round_trip = utc_datetime.astimezone(
            zone
        ).replace(tzinfo=None)

        if round_trip == local_datetime:
            valid_instants.add(utc_datetime)

    if not valid_instants:
        raise HTTPException(
            status_code=400,
            detail=(
                "This interview time does not exist "
                "in the selected timezone. "
                "Please choose another time."
            )
        )

    if len(valid_instants) > 1:
        raise HTTPException(
            status_code=400,
            detail=(
                "This interview time is ambiguous "
                "due to daylight saving time. "
                "Please choose another time."
            )
        )

