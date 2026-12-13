import sqlite3
from pathlib import Path


DB_PATH = Path(__file__).resolve().parent / "applytrack.db"

if not DB_PATH.exists():
    raise FileNotFoundError("ApplyTrack database not found.")

connection = sqlite3.connect(DB_PATH)

try:
    cursor = connection.cursor()

    cursor.execute("PRAGMA foreign_keys = ON")

    cursor.execute("PRAGMA table_info(applications)")

    columns = [column[1] for column in cursor.fetchall()]

    if not columns:
        raise RuntimeError("Applications table not found.")

    if "user_id" not in columns:

        cursor.execute("""
            ALTER TABLE applications
            ADD COLUMN user_id INTEGER REFERENCES users(id)
        """)

        print("User ID column added successfully.")

    else:

        print("User ID column already exists.")

    cursor.execute("""
        CREATE INDEX IF NOT EXISTS ix_applications_user_id
        ON applications(user_id)
    """)

    connection.commit()

    print("Database migration completed successfully.")

except Exception:

    connection.rollback()
    raise

finally:

    connection.close()