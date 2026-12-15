import requests
import uuid
import hashlib

from datetime import datetime, timedelta, timezone
from database import SessionLocal
from models.session import UserSession
from models.user import User

BASE_URL = "http://127.0.0.1:8003"
COOKIE_NAME = "applytrack_session"

passed = 0
failed = 0


def check(name, condition):
    global passed, failed

    if condition:
        passed += 1
        print(f"[PASS] {name}")
    else:
        failed += 1
        print(f"[FAIL] {name}")


email = f"sessiontest_{uuid.uuid4().hex[:10]}@example.com"
password = "SessionTest@12345"

browser = requests.Session()
device_two = requests.Session()

print("=" * 55)
print("APPLYTRACK SESSION SECURITY TESTS")
print("=" * 55)

db = SessionLocal()

try:
    response = browser.post(
        f"{BASE_URL}/register",
        json={
            "full_name": "Session Test User",
            "email": email,
            "password": password,
            "confirm_password": password
        },
        timeout=15
    )

    check("Test account registration", response.status_code == 201)

    if response.status_code != 201:
        raise RuntimeError("Registration failed. Check server or rate limit.")

    response = browser.get(f"{BASE_URL}/me")

    check("Guest access blocked", response.status_code == 401)

    response = browser.post(
        f"{BASE_URL}/login",
        json={"email": email, "password": password}
    )

    check("Secure login", response.status_code == 200)

    cookie = browser.cookies.get(COOKIE_NAME)

    check("Session cookie created", bool(cookie))

    if not cookie:
        raise RuntimeError("Session cookie missing.")

    user = db.query(User).filter(User.email == email).first()

    if user is None:
        raise RuntimeError("Test user not found in local database.")

    user_id = user.id

    session = db.query(UserSession).filter(
        UserSession.user_id == user_id
    ).first()

    check("Database session created", session is not None)

    if session is None:
        raise RuntimeError("Database session missing.")

    check(
        "SHA-256 token hash stored",
        len(session.token_hash) == 64
        and all(c in "0123456789abcdef" for c in session.token_hash)
    )

    check(
        "Authenticated API access",
        browser.get(f"{BASE_URL}/me").status_code == 200
    )

    check(
        "Authenticated dashboard access",
        browser.get(
            f"{BASE_URL}/",
            allow_redirects=False
        ).status_code == 200
    )

    response = device_two.post(
        f"{BASE_URL}/login",
        json={"email": email, "password": password}
    )

    check("Second device login", response.status_code == 200)

    db.expire_all()

    check(
        "Independent device sessions",
        db.query(UserSession).filter(
            UserSession.user_id == user_id,
            UserSession.revoked_at.is_(None)
        ).count() == 2
    )

    response = browser.post(
        f"{BASE_URL}/logout",
        allow_redirects=False
    )

    check("Secure logout", response.status_code == 303)

    check(
        "Logged-out access blocked",
        browser.get(f"{BASE_URL}/me").status_code == 401
    )

    replay = requests.Session()
    replay.cookies.set(COOKIE_NAME, cookie)

    check(
        "Old session cookie replay blocked",
        replay.get(f"{BASE_URL}/me").status_code == 401
    )

    check(
        "Second device remains logged in",
        device_two.get(f"{BASE_URL}/me").status_code == 200
    )

    db.expire_all()

    check(
        "Logout recorded in database",
        db.query(UserSession).filter(
            UserSession.user_id == user_id,
            UserSession.revoked_at.isnot(None)
        ).count() == 1
    )

    db.query(UserSession).filter(
        UserSession.user_id == user_id
    ).update({
        UserSession.expires_at:
            datetime.now(timezone.utc) - timedelta(hours=1)
    }, synchronize_session=False)

    db.commit()

    check(
        "Expired session rejected",
        device_two.get(f"{BASE_URL}/me").status_code == 401
    )

    response = device_two.get(
        f"{BASE_URL}/",
        allow_redirects=False
    )

    check(
        "Expired dashboard session redirected",
        response.status_code == 303
        and response.headers.get("Location") == "/login"
    )

    response = browser.post(
        f"{BASE_URL}/login",
        json={"email": email, "password": password}
    )

    check("Login after session expiration", response.status_code == 200)

    db.expire_all()

    check(
        "Expired session cleanup",
        db.query(UserSession).filter(
            UserSession.user_id == user_id,
            UserSession.expires_at <= datetime.now(timezone.utc)
        ).count() == 0
    )

except Exception as error:
    failed += 1
    print(f"[ERROR] {error}")

finally:
    db.rollback()

    test_user = db.query(User).filter(
        User.email == email
    ).first()

    if test_user:
        db.query(UserSession).filter(
            UserSession.user_id == test_user.id
        ).delete(synchronize_session=False)

        db.delete(test_user)
        db.commit()

    db.close()

    print("\nTest account cleanup completed.")

print("\n" + "=" * 55)
print("SESSION SECURITY TEST RESULTS")
print("=" * 55)
print(f"Passed: {passed}")
print(f"Failed: {failed}")
print(f"Total:  {passed + failed}")

if failed == 0:
    print("ALL SESSION SECURITY TESTS PASSED!")
else:
    print("SOME TESTS FAILED.")

raise SystemExit(1 if failed else 0)