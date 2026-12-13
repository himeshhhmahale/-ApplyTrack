# ApplyTrack - Job & Internship Application Tracker

ApplyTrack is a full-stack web application designed to help
students and job seekers organize, manage and track their
job and internship applications.

## Features

- User registration and login
- Password hashing and session authentication
- User-specific application management
- Add, edit and delete applications
- Application status tracking
- Applied dates and personal notes
- Interactive dashboard
- Application analytics and charts
- Selection rate tracking
- Search, filter and sorting
- CSV export
- Responsive user interface

## Technology Stack

### Frontend
- HTML5
- CSS3
- JavaScript
- Chart.js
- Jinja2

### Backend
- Python
- FastAPI
- Uvicorn
- SQLAlchemy

### Database
- SQLite

## Installation

Install the required dependencies:

```bash
python -m pip install -r requirements.txt
```

Configure a session secret in PowerShell:

```powershell
$env:APPLYTRACK_SECRET_KEY = (python -c "import secrets; print(secrets.token_hex(32))")
```

Start the application:

```bash
python -m uvicorn main:app --reload
```

Open http://127.0.0.1:8000 in your browser.

## Application Statuses

- Applied
- Assessment
- Interview
- Selected
- Rejected

## Security Features

- Argon2 password hashing
- Signed session cookies
- Protected API endpoints
- User-specific data access
- Input validation
- Request origin checks

## Project Objective

To simplify the job application process by providing a
centralized platform for tracking career opportunities
and monitoring application progress.

## Future Enhancements

- Email reminders
- Interview scheduling
- Resume management
- Advanced analytics
- Password recovery

## Project Status

Local development completed.
Production security review and deployment pending.
