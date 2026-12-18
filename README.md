<div align="center">

# ApplyTrack 2.0

### Your career. In your control.

A full-stack career management platform for organizing applications,
discovering skill gaps and preparing for interviews.

![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-336791?style=for-the-badge&logo=postgresql&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Render](https://img.shields.io/badge/Render-000000?style=for-the-badge&logo=render&logoColor=white)

[**Live Website**](https://applytrack-qbbk.onrender.com/) ?
[Explore Features](#features) ?
[Installation](#installation)

</div>

---

## About the Project

Managing multiple job applications across spreadsheets, emails
and different career portals can become difficult.

ApplyTrack brings application tracking, resume analysis,
interview preparation and career analytics into one workspace.

It helps students, graduates and professionals understand
their progress and decide what to do next.

## Features

| Module | Functionality |
|---|---|
| Dashboard | Application statistics and progress overview |
| Application Workspace | Create, edit, search and manage applications |
| Kanban Board | Drag-and-drop recruitment stage management |
| Resume Intelligence | PDF and DOCX skill extraction |
| Job Compatibility | Skill overlap scoring and missing skills |
| Interview Studio | Personalized practice questions and guidance |
| Action Center | Follow-up suggestions and daily priorities |
| Interview Calendar | Interview scheduling and organization |
| Career Analytics | Visual application insights |
| Data Export | CSV downloads |
| Authentication | Password hashing and session management |
| Personalization | Light and dark themes |

## Product Screenshots

### Dashboard and Action Center

![Dashboard and Action Center](docs/screenshots/dashboard.png)

### Application Kanban Board

![Application Kanban Board](docs/screenshots/kanban.png)

### Resume Intelligence Lab

![Resume Intelligence Lab](docs/screenshots/resume.png)

### Job Compatibility Analysis

![Job Compatibility Analysis](docs/screenshots/matching.png)

### Interview Preparation Studio

![Interview Preparation Studio](docs/screenshots/interview.png)

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Python, FastAPI |
| ORM | SQLAlchemy |
| Database | SQLite, PostgreSQL |
| Templates | Jinja2 |
| Resume Processing | pypdf, python-docx |
| Application Server | Uvicorn |
| Deployment | Render |
| Version Control | Git, GitHub |

## System Architecture

```mermaid
flowchart TD
    A[User] --> B[Web Interface]
    B --> C[FastAPI Backend]
    C --> D[Authentication and Sessions]
    C --> E[Application Management]
    C --> F[Resume Processing]
    C --> G[Interview Management]
    D --> H[SQLAlchemy]
    E --> H
    F --> H
    G --> H
    H --> I[(SQLite - Local)]
    H --> J[(PostgreSQL - Production)]
    B --> K[Job Matching and Interview Practice]
```

## Resume Intelligence

ApplyTrack extracts readable text from uploaded resumes
and identifies recognized technical and professional skills.

Users can compare their detected skills with a job description.

### Example

| Metric | Result |
|---|---:|
| Recognized job skills | 10 |
| Matched skills | 7 |
| Missing skills | 3 |
| Compatibility score | 70% |

The compatibility percentage measures keyword overlap.
It does not predict hiring decisions or ATS acceptance.

## Installation

### 1. Clone the repository

```bash
git clone -b applytrack-v2 https://github.com/himeshhhmahale/-ApplyTrack.git
cd ./-ApplyTrack
```

### 2. Create a virtual environment

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

### 3. Install dependencies

```powershell
python -m pip install -r requirements.txt
```

### 4. Start the local server on Windows

```powershell
python start_local.py
```

### 5. Open the application

http://127.0.0.1:8003/

## Environment Configuration

| Variable | Purpose |
|---|---|
| DATABASE_URL | Database connection |
| APPLYTRACK_SECRET_KEY | Application secret key |

Keep production credentials outside the repository.

## Engineering Highlights

- REST API development
- Relational database modeling
- User-specific application records
- Database indexing
- Document parsing
- Session-based authentication
- Client-side data visualization
- Cloud deployment
- Automated project checks

## Current Limitations

- Resume analysis uses a predefined skill library.
- Scanned PDFs require additional OCR support.
- Interview practice answers are temporary.
- Follow-up recommendations use application dates and statuses.

## Future Improvements

- Email reminders
- OCR-based document processing
- Expanded interview question library
- Persistent interview practice history
- Advanced resume comparison
- Calendar integrations

## Author

**Himesh Mahale**

[GitHub Profile](https://github.com/himeshhhmahale)

---

<div align="center">

Built to make the job search more organized and actionable.

**ApplyTrack 2.0**

</div>
