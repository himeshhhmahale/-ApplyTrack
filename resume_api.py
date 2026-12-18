import re

from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session
from pypdf import PdfReader
from docx import Document

from models.resume import Resume


MAX_FILE_SIZE = 5 * 1024 * 1024

SKILLS = [
    "Python", "JavaScript", "Java", "C++", "C#",
    "HTML", "CSS", "React", "Angular", "Vue",
    "Node.js", "FastAPI", "Django", "Flask",
    "SQL", "MySQL", "PostgreSQL", "SQLite",
    "MongoDB", "Firebase", "Git", "GitHub",
    "Docker", "Kubernetes", "AWS", "Azure",
    "Machine Learning", "Deep Learning", "AI",
    "Pandas", "NumPy", "TensorFlow", "PyTorch",
    "Power BI", "Excel", "Tableau",
    "Figma", "UI/UX", "Photoshop",
    "TypeScript", "Tailwind CSS", "Bootstrap",
    "REST API", "Linux", "Data Analysis",
    "Communication", "Leadership", "Teamwork"
]


def extract_skills(text):
    return [
        skill for skill in SKILLS
        if re.search(
            r"(?<!\w)" + re.escape(skill) + r"(?!\w)",
            text,
            re.IGNORECASE
        )
    ]


def extract_text(content, extension):
    try:
        if extension == ".pdf":
            if not content.startswith(b"%PDF-"):
                raise ValueError()

            reader = PdfReader(BytesIO(content))

            if reader.is_encrypted:
                raise HTTPException(
                    400, "Password-protected PDFs are unsupported"
                )

            if len(reader.pages) > 20:
                raise HTTPException(400, "Maximum 20 pages allowed")

            text = "\n".join(
                page.extract_text() or ""
                for page in reader.pages
            )

        else:
            with ZipFile(BytesIO(content)) as archive:
                entries = archive.infolist()

                if len(entries) > 500:
                    raise ValueError()

                if sum(i.file_size for i in entries) > 20 * 1024 * 1024:
                    raise ValueError()

                if "word/document.xml" not in archive.namelist():
                    raise ValueError()

            document = Document(BytesIO(content))

            lines = [p.text for p in document.paragraphs]

            for table in document.tables:
                for row in table.rows:
                    lines.extend(cell.text for cell in row.cells)

            text = "\n".join(lines)

        if not text.strip():
            raise HTTPException(
                400, "No readable text found in resume"
            )

        return text

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            400, "Invalid or unreadable resume"
        )


def create_resume_router(get_db, get_current_user, check_origin):

    router = APIRouter(
        prefix="/resumes",
        tags=["Resume Intelligence"]
    )

    @router.post("/upload", status_code=201)
    def upload_resume(
        file: UploadFile = File(...),
        user=Depends(get_current_user),
        db: Session = Depends(get_db),
        origin_check=Depends(check_origin)
    ):
        filename = Path(
            (file.filename or "").replace("\\", "/")
        ).name

        extension = Path(filename).suffix.lower()

        if extension not in {".pdf", ".docx"}:
            raise HTTPException(
                400, "Only PDF and DOCX files are allowed"
            )

        if len(filename) > 255:
            raise HTTPException(400, "Filename is too long")

        content = file.file.read(MAX_FILE_SIZE + 1)

        if not content:
            raise HTTPException(400, "Empty file")

        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(413, "Maximum file size is 5 MB")

        text = extract_text(content, extension)
        skills = extract_skills(text)

        resume = Resume(
            user_id=user.id,
            file_name=filename,
            file_type=extension[1:],
            file_size=len(content),
            skills=skills
        )

        db.add(resume)
        db.commit()
        db.refresh(resume)

        return {
            "message": "Resume analyzed successfully",
            "id": resume.id,
            "file_name": filename,
            "skills": skills,
            "skills_count": len(skills)
        }

    @router.get("")
    def get_resumes(
        user=Depends(get_current_user),
        db: Session = Depends(get_db)
    ):
        resumes = db.query(Resume).filter(
            Resume.user_id == user.id
        ).order_by(Resume.id.desc()).all()

        return [
            {
                "id": item.id,
                "file_name": item.file_name,
                "file_type": item.file_type,
                "file_size": item.file_size,
                "skills": item.skills,
                "created_at": item.created_at
            }
            for item in resumes
        ]

    @router.delete("/{resume_id}")
    def delete_resume(
        resume_id: int,
        user=Depends(get_current_user),
        db: Session = Depends(get_db),
        origin_check=Depends(check_origin)
    ):
        resume = db.query(Resume).filter(
            Resume.id == resume_id,
            Resume.user_id == user.id
        ).first()

        if not resume:
            raise HTTPException(404, "Resume not found")

        db.delete(resume)
        db.commit()

        return {"message": "Resume deleted successfully"}

    return router
