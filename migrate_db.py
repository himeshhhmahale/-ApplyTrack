 
import sqlite3
from pathlib import Path

db_path = Path(__file__).resolve().parent / "applytrack.db"

if not db_path.is_file():
    raise FileNotFoundError("Database file not found.")

connection = sqlite3.connect(db_path)

try:
    cursor = connection.cursor()

    cursor.execute("PRAGMA table_info(applications)")
    columns = [column[1] for column in cursor.fetchall()]

    # Add applied date column if missing

    if "applied_date" not in columns:
        cursor.execute(
            "ALTER TABLE applications ADD COLUMN applied_date DATE"
        )
        print("Applied date column added successfully!")
    else:
        print("Applied date column already exists.")

    # Add notes column if missing

    if "notes" not in columns:
        cursor.execute(
            "ALTER TABLE applications ADD COLUMN notes TEXT"
        )
        print("Notes column added successfully!")
    else:
        print("Notes column already exists.")

    connection.commit()

    cursor.execute("SELECT COUNT(*) FROM applications")
    count = cursor.fetchone()[0]

    print(f"Total applications preserved: {count}")
    print("Database migration completed successfully!")

finally:
    connection.close()
