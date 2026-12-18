
from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Date,
    DateTime,
    ForeignKey
)
from sqlalchemy.sql import func
from database import Base


class ApplicationWorkspace(Base):

    __tablename__ = "application_workspaces"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    application_id = Column(
        Integer,
        ForeignKey("applications.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True
    )

    job_url = Column(String(2048), nullable=True)

    job_description = Column(Text, nullable=True)

    company_website = Column(String(2048), nullable=True)

    recruiter_name = Column(String(150), nullable=True)

    recruiter_email = Column(String(255), nullable=True)

    recruiter_phone = Column(String(50), nullable=True)

    recruiter_linkedin = Column(String(2048), nullable=True)

    job_type = Column(String(50), nullable=True)

    work_mode = Column(String(50), nullable=True)

    salary_expectation = Column(String(100), nullable=True)

    priority = Column(
        String(20),
        default="Medium",
        nullable=False
    )

    deadline = Column(Date, nullable=True)

    follow_up_date = Column(Date, nullable=True)

    skills_required = Column(Text, nullable=True)

    personal_notes = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )


class ApplicationActivity(Base):

    __tablename__ = "application_activities"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    application_id = Column(
        Integer,
        ForeignKey("applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    activity_type = Column(
        String(50),
        nullable=False
    )

    title = Column(
        String(255),
        nullable=False
    )

    description = Column(
        Text,
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

