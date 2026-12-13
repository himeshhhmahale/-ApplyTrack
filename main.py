import os
from datetime import date
from typing import Literal

from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.responses import RedirectResponse, JSONResponse
from fastapi.exceptions import RequestValidationError

from starlette.middleware.sessions import SessionMiddleware

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from pydantic import BaseModel, EmailStr, Field
from pwdlib import PasswordHash

from database import engine, SessionLocal, Base
from models.application import Application
from models.user import User


# Create database tables

Base.metadata.create_all(bind=engine)


# Initialize FastAPI

app = FastAPI(title="ApplyTrack API")


# Session configuration

SECRET_KEY = os.environ.get("APPLYTRACK_SECRET_KEY")

if not SECRET_KEY or len(SECRET_KEY) < 32:
    raise RuntimeError(
        "Please configure APPLYTRACK_SECRET_KEY before starting the server."
    )

app.add_middleware(
    SessionMiddleware,
    secret_key=SECRET_KEY,
    session_cookie="applytrack_session",
    max_age=86400,
    same_site="lax",
    https_only=os.environ.get("APPLYTRACK_HTTPS") == "1"
)


# Static files and templates

app.mount(
    "/static",
    StaticFiles(directory="static"),
    name="static"
)

templates = Jinja2Templates(directory="templates")


# Password security

password_hash = PasswordHash.recommended()

DUMMY_HASH = password_hash.hash(
    "applytrack-invalid-user-placeholder"
)


# Prevent sensitive data caching

@app.middleware("http")
async def prevent_sensitive_caching(request: Request, call_next):
    response = await call_next(request)

    if not request.url.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-store"

    return response


# Safe validation errors

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request,
    exc: RequestValidationError
):
    errors = []

    for error in exc.errors():
        errors.append({
            "loc": error.get("loc", []),
            "msg": error.get("msg", "Invalid input"),
            "type": error.get("type", "validation_error")
        })

    return JSONResponse(
        status_code=422,
        content={"detail": errors}
    )


# Registration schema

class UserRegister(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(max_length=128)


# Login schema

class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


# Database dependency

def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


# Request origin protection

def check_origin(request: Request):
    origin = request.headers.get("origin")
    expected_origin = str(request.base_url).rstrip("/")

    if origin and origin != expected_origin:
        raise HTTPException(
            status_code=403,
            detail="Request origin is not allowed"
        )

    if request.headers.get("sec-fetch-site") == "cross-site":
        raise HTTPException(
            status_code=403,
            detail="Cross-site request is not allowed"
        )


# Get current logged-in user

def get_current_user(
    request: Request,
    db: Session = Depends(get_db)
):
    user_id = request.session.get("user_id")

    if user_id is None:
        raise HTTPException(
            status_code=401,
            detail="Please log in first"
        )

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if user is None:
        request.session.clear()

        raise HTTPException(
            status_code=401,
            detail="Invalid session. Please log in again."
        )

    return user


# Get application owned by current user

def get_owned_application(
    application_id: int,
    user: User,
    db: Session
):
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


# Validate application details

def validate_application(
    company: str,
    role: str,
    location: str,
    stipend: int
):
    if (
        not company.strip()
        or not role.strip()
        or not location.strip()
    ):
        raise HTTPException(
            status_code=400,
            detail="Fields cannot be empty"
        )

    if stipend < 0:
        raise HTTPException(
            status_code=400,
            detail="Stipend cannot be negative"
        )

    if stipend > 9007199254740991:
        raise HTTPException(
            status_code=400,
            detail="Stipend amount is too large"
        )


# Dashboard page

@app.get("/")
def home(
    request: Request,
    db: Session = Depends(get_db)
):
    user_id = request.session.get("user_id")

    if user_id is None:
        return RedirectResponse(
            url="/login",
            status_code=303
        )

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if user is None:
        request.session.clear()

        return RedirectResponse(
            url="/login",
            status_code=303
        )

    return templates.TemplateResponse(
        request=request,
        name="index.html",
        context={"user": user}
    )


# Registration page

@app.get("/register")
def registration_page(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="register.html",
        context={}
    )


# Register new user

@app.post(
    "/register",
    status_code=201,
    dependencies=[Depends(check_origin)]
)
def register_user(
    user: UserRegister,
    db: Session = Depends(get_db)
):
    full_name = user.full_name.strip()
    email = str(user.email).strip().lower()

    if len(full_name) < 2:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid full name"
        )

    if len(email) > 255:
        raise HTTPException(
            status_code=400,
            detail="Email address is too long"
        )

    if user.password != user.confirm_password:
        raise HTTPException(
            status_code=400,
            detail="Passwords do not match"
        )

    existing_user = db.query(User).filter(
        User.email == email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Email is already registered"
        )

    hashed_password = password_hash.hash(user.password)

    new_user = User(
        full_name=full_name,
        email=email,
        hashed_password=hashed_password
    )

    try:
        db.add(new_user)
        db.commit()
        db.refresh(new_user)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Unable to register with this email"
        )

    return {
        "message": "Account created successfully!",
        "user_id": new_user.id
    }


# Login page

@app.get("/login")
def login_page(
    request: Request,
    db: Session = Depends(get_db)
):
    user_id = request.session.get("user_id")

    if user_id is not None:
        user = db.query(User).filter(
            User.id == user_id
        ).first()

        if user:
            return RedirectResponse(
                url="/",
                status_code=303
            )

        request.session.clear()

    return templates.TemplateResponse(
        request=request,
        name="login.html",
        context={}
    )


# Login user

@app.post(
    "/login",
    dependencies=[Depends(check_origin)]
)
def login_user(
    credentials: UserLogin,
    request: Request,
    db: Session = Depends(get_db)
):
    email = str(credentials.email).strip().lower()

    user = db.query(User).filter(
        User.email == email
    ).first()

    stored_hash = user.hashed_password if user else DUMMY_HASH

    valid_password = password_hash.verify(
        credentials.password,
        stored_hash
    )

    if user is None or not valid_password:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    request.session.clear()
    request.session["user_id"] = user.id

    return {
        "message": "Login successful!",
        "redirect": "/"
    }


# Logout user

@app.post(
    "/logout",
    dependencies=[Depends(check_origin)]
)
def logout_user(request: Request):
    request.session.clear()

    return RedirectResponse(
        url="/login",
        status_code=303
    )


# Current user details

@app.get("/me")
def current_user(
    user: User = Depends(get_current_user)
):
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email
    }


# Add application

@app.post(
    "/applications",
    dependencies=[Depends(check_origin)]
)
def add_application(
    company: str,
    role: str,
    location: str,
    stipend: int,
    applied_date: date | None = None,
    notes: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    validate_application(
        company,
        role,
        location,
        stipend
    )

    new_application = Application(
        user_id=user.id,
        company=company.strip(),
        role=role.strip(),
        location=location.strip(),
        stipend=stipend,
        status="Applied",
        applied_date=applied_date,
        notes=notes.strip() if notes else None
    )

    db.add(new_application)
    db.commit()
    db.refresh(new_application)

    return {
        "message": "Application added successfully!"
    }


# Get current user's applications

@app.get("/applications")
def get_applications(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    applications = db.query(Application).filter(
        Application.user_id == user.id
    ).order_by(
        Application.id.desc()
    ).all()

    return applications


# Update application status

@app.put(
    "/applications/{application_id}",
    dependencies=[Depends(check_origin)]
)
def update_application_status(
    application_id: int,
    new_status: Literal[
        "Applied",
        "Assessment",
        "Interview",
        "Selected",
        "Rejected"
    ],
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    application = get_owned_application(
        application_id,
        user,
        db
    )

    application.status = new_status

    db.commit()
    db.refresh(application)

    return {
        "message": "Application status updated successfully!"
    }


# Edit application details

@app.put(
    "/applications/{application_id}/details",
    dependencies=[Depends(check_origin)]
)
def edit_application(
    application_id: int,
    company: str,
    role: str,
    location: str,
    stipend: int,
    applied_date: date | None = None,
    notes: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    application = get_owned_application(
        application_id,
        user,
        db
    )

    validate_application(
        company,
        role,
        location,
        stipend
    )

    application.company = company.strip()
    application.role = role.strip()
    application.location = location.strip()
    application.stipend = stipend

    if applied_date is not None:
        application.applied_date = applied_date

    if notes is not None:
        application.notes = notes.strip()

    db.commit()
    db.refresh(application)

    return {
        "message": "Application updated successfully!"
    }


# Delete application

@app.delete(
    "/applications/{application_id}",
    dependencies=[Depends(check_origin)]
)
def delete_application(
    application_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    application = get_owned_application(
        application_id,
        user,
        db
    )

    db.delete(application)
    db.commit()

    return {
        "message": "Application deleted successfully!"
    }