from sqlalchemy import Column, Integer, String, Date, Text, ForeignKey
from database import Base


class Application(Base):
    __tablename__ = "applications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    company = Column(String, nullable=False)
    role = Column(String, nullable=False)
    location = Column(String, nullable=False)
    stipend = Column(Integer, default=0)
    status = Column(String, default="Applied")
    applied_date = Column(Date, nullable=True)
    notes = Column(Text, nullable=True)
