from sqlalchemy import Index
from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    Time,
    Text,
    DateTime,
    ForeignKey,
    func
)

from database import Base


class Interview(Base):
    __tablename__ = "interviews"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    application_id = Column(
        Integer,
        ForeignKey("applications.id"),
        nullable=False,
        index=True
    )

    interview_date = Column(
        Date,
        nullable=False,
        index=True
    )

    interview_time = Column(
        Time,
        nullable=False
    )

    timezone = Column(
        String(100),
        default="Asia/Kolkata",
        nullable=False
    )

    interview_type = Column(
        String(50),
        default="Technical",
        nullable=False
    )

    interview_mode = Column(
        String(50),
        default="Online",
        nullable=False
    )

    meeting_link = Column(
        String(1000),
        nullable=True
    )

    location = Column(
        String(300),
        nullable=True
    )

    notes = Column(
        Text,
        nullable=True
    )

    status = Column(
        String(30),
        default="Scheduled",
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    __table_args__ = (
        Index('ix_interviews_user_schedule', 'user_id', 'interview_date', 'interview_time'),
    )
