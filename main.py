import os
from datetime import date
from typing import Literal
from time import monotonic
from threading import Lock
from collections import deque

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
from models.interview import Interview


# ==========================================
# DATABASE INITIALIZATION
# ==========================================

Base.metadata.create_all(bind=engine)


# ==========================================
# FASTAPI CONFIGURATION
# ==========================================

app = FastAPI(
    title="ApplyTrack API",
    description="Secure Career Application Management Platform",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None
)


# ==========================================
# SESSION SECURITY
# ==========================================

SECRET_KEY = os.environ.get("APPLYTRACK_SECRET_KEY")

if not SECRET_KEY or len(SECRET_KEY) < 32:
    raise RuntimeError(
        "Please configure APPLYTRACK_SECRET_KEY before starting the server."
    )

HTTPS_ENABLED = os.environ.get("APPLYTRACK_HTTPS") == "1"

app.add_middleware(
    SessionMiddleware,
    secret_key=SECRET_KEY,
    session_cookie="applytrack_session",
    max_age=86400,
    same_site="lax",
    https_only=HTTPS_ENABLED
)


# ==========================================
# STATIC FILES AND TEMPLATES
# ==========================================

app.mount(
    "/static",
    StaticFiles(directory="static"),
    name="static"
)

templates = Jinja2Templates(directory="templates")


# ==========================================
# PASSWORD SECURITY
# ==========================================

password_hash = PasswordHash.recommended()

DUMMY_HASH = password_hash.hash(
    "applytrack-invalid-user-placeholder"
)


# ==========================================
# RATE LIMITING
# ==========================================

rate_limit_storage = {}
rate_limit_lock = Lock()

MAX_RATE_LIMIT_KEYS = 10000


def enforce_rate_limit(key, limit, window):

    now = monotonic()

    with rate_limit_lock:

        expired_keys = [
            stored_key
            for stored_key, (_, expires_at)
            in rate_limit_storage.items()
            if expires_at <= now
        ]

        for expired_key in expired_keys:
            rate_limit_storage.pop(expired_key, None)

        if key not in rate_limit_storage:

            if len(rate_limit_storage) >= MAX_RATE_LIMIT_KEYS:
                raise HTTPException(
                    status_code=429,
                    detail="Server is busy. Please try again later.",
                    headers={"Retry-After": "60"}
                )

            rate_limit_storage[key] = (
                deque(),
                now + window
            )

        attempts, _ = rate_limit_storage[key]

        while attempts and now - attempts[0] >= window:
            attempts.popleft()

        if len(attempts) >= limit:

            retry_after = max(
                1,
                int(window - (now - attempts[0])) + 1
            )

            raise HTTPException(
                status_code=429,
                detail="Too many attempts. Please try again later.",
                headers={"Retry-After": str(retry_after)}
            )

        attempts.append(now)

        rate_limit_storage[key] = (
            attempts,
            now + window
        )


def get_client_ip(request: Request):

    if request.client:
        return request.client.host

    return "unknown"


def limit_login(request: Request):

    ip_address = get_client_ip(request)

    enforce_rate_limit(
        f"login:{ip_address}",
        limit=10,
        window=300
    )


def limit_registration(request: Request):

    ip_address = get_client_ip(request)

    enforce_rate_limit(
        f"register:{ip_address}",
        limit=5,
        window=900
    )


# ==========================================
# SECURITY HEADERS
# ==========================================

@app.middleware("http")
async def security_headers(request: Request, call_next):

    response = await call_next(request)

    response.headers["X-Content-Type-Options"] = "nosniff"

    response.headers["X-Frame-Options"] = "DENY"

    response.headers["Referrer-Policy"] = "no-referrer"

    response.headers["Permissions-Policy"] = (
        "camera=(), microphone=(), geolocation=()"
    )

    if not request.url.path.startswith("/static/"):

        response.headers["Cache-Control"] = "no-store"

        response.headers["Pragma"] = "no-cache"

    if HTTPS_ENABLED:

        response.headers["Strict-Transport-Security"] = (
            "max-age=31536000"
        )

    return response


# ==========================================
# SAFE VALIDATION ERRORS
# ==========================================

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request,
    exc: RequestValidationError
):

    errors = []

    for error in exc.errors():

        errors.append({
            "loc": error.get("loc", []),
            "msg": "Invalid or missing input",
            "type": error.get("type", "validation_error")
        })

    return JSONResponse(
        status_code=422,
        content={"detail": errors}
    )


# ==========================================
# REGISTRATION SCHEMA
# ==========================================

class UserRegister(BaseModel):

    full_name: str = Field(
        min_length=2,
        max_length=100
    )

    email: EmailStr

    password: str = Field(
        min_length=8,
        max_length=128
    )

    confirm_password: str = Field(
        max_length=128
    )


# ==========================================
# LOGIN SCHEMA
# ==========================================

class UserLogin(BaseModel):

    email: EmailStr

    password: str = Field(
        min_length=1,
        max_length=128
    )


# ==========================================
# DATABASE DEPENDENCY
# ==========================================

def get_db():

    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


# ==========================================
# REQUEST ORIGIN PROTECTION
# ==========================================

def check_origin(request: Request):

    origin = request.headers.get("origin")

    expected_origin = str(
        request.base_url
    ).rstrip("/")

    configured_origin = os.environ.get(
        "APPLYTRACK_ORIGIN",
        ""
    ).rstrip("/")

    render_origin = os.environ.get(
        "RENDER_EXTERNAL_URL",
        ""
    ).rstrip("/")

    allowed_origins = {
        configured_origin or render_origin or expected_origin
    }

    if origin and origin not in allowed_origins:

        raise HTTPException(
            status_code=403,
            detail="Request origin is not allowed"
        )

    if request.headers.get("sec-fetch-site") == "cross-site":

        raise HTTPException(
            status_code=403,
            detail="Cross-site request is not allowed"
        )


# ==========================================
# CURRENT USER AUTHENTICATION
# ==========================================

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


# ==========================================
# APPLICATION OWNERSHIP PROTECTION
# ==========================================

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


# ==========================================
# APPLICATION VALIDATION
# ==========================================

def validate_application(
    company: str,
    role: str,
    location: str,
    stipend: int,
    notes: str | None = None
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

    if len(company.strip()) > 200:

        raise HTTPException(
            status_code=400,
            detail="Company name is too long"
        )

    if len(role.strip()) > 200:

        raise HTTPException(
            status_code=400,
            detail="Job role is too long"
        )

    if len(location.strip()) > 200:

        raise HTTPException(
            status_code=400,
            detail="Location is too long"
        )

    if notes and len(notes) > 2000:

        raise HTTPException(
            status_code=400,
            detail="Notes cannot exceed 2000 characters"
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


# ==========================================
# HEALTH CHECK
# ==========================================

@app.get("/health")
def health_check():

    return {
        "status": "healthy",
        "application": "ApplyTrack",
        "version": "1.0.0"
    }


# ==========================================
# DASHBOARD PAGE
# ==========================================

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


# ==========================================
# REGISTRATION PAGE
# ==========================================

@app.get("/register")
def registration_page(request: Request):

    return templates.TemplateResponse(
        request=request,
        name="register.html",
        context={}
    )


# ==========================================
# REGISTER USER
# ==========================================

@app.post(
    "/register",
    status_code=201,
    dependencies=[
        Depends(check_origin),
        Depends(limit_registration)
    ]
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

    hashed_password = password_hash.hash(
        user.password
    )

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


# ==========================================
# LOGIN PAGE
# ==========================================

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


# ==========================================
# LOGIN USER
# ==========================================

@app.post(
    "/login",
    dependencies=[
        Depends(check_origin),
        Depends(limit_login)
    ]
)
def login_user(
    credentials: UserLogin,
    request: Request,
    db: Session = Depends(get_db)
):

    email = str(
        credentials.email
    ).strip().lower()

    enforce_rate_limit(
        f"account:{email}",
        limit=10,
        window=300
    )

    user = db.query(User).filter(
        User.email == email
    ).first()

    stored_hash = (
        user.hashed_password
        if user
        else DUMMY_HASH
    )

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


# ==========================================
# LOGOUT USER
# ==========================================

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


# ==========================================
# CURRENT USER DETAILS
# ==========================================

@app.get("/me")
def current_user(
    user: User = Depends(get_current_user)
):

    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email
    }


# ==========================================
# ADD APPLICATION
# ==========================================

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
        stipend,
        notes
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


# ==========================================
# GET USER APPLICATIONS
# ==========================================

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


# ==========================================
# UPDATE APPLICATION STATUS
# ==========================================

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


# ==========================================
# EDIT APPLICATION
# ==========================================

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
        stipend,
        notes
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


# ==========================================
# DELETE APPLICATION
# ==========================================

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

    linked_interview = db.query(Interview).filter(
        Interview.application_id == application.id
    ).first()

    if linked_interview is not None:
        raise HTTPException(
            status_code=409,
            detail="Delete linked interviews before deleting this application."
        )

    db.delete(application)

    db.commit()

    return {
        "message": "Application deleted successfully!"
    }


from interview_routes import create_interview_router

app.include_router(
    create_interview_router(
        get_db,
        get_current_user,
        check_origin
    )
)


# ========================================
# DATABASE INTEGRITY ERROR HANDLER
# ========================================

@app.exception_handler(IntegrityError)
async def database_integrity_error_handler(
    request: Request,
    exc: IntegrityError
):
    return JSONResponse(
        status_code=409,
        content={
            "detail": (
                "This operation conflicts with existing "
                "database records. Refresh the page "
                "and try again."
            )
        }
    )


# ========================================
# SMART CAREER INSIGHTS ROUTER
# ========================================

from insight_routes import create_insight_router

app.include_router(
    create_insight_router(
        get_db,
        get_current_user
    )
)
