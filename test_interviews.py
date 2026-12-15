import json
import uuid
from datetime import date, timedelta
from urllib.request import (
    Request,
    build_opener,
    HTTPCookieProcessor
)
from urllib.error import HTTPError
from http.cookiejar import CookieJar


BASE_URL = "http://127.0.0.1:8001"

passed = 0
failed = 0


def create_client():
    return build_opener(
        HTTPCookieProcessor(CookieJar())
    )


def request(client, method, path, data=None):

    body = None

    if data is not None:
        body = json.dumps(data).encode("utf-8")

    req = Request(
        BASE_URL + path,
        data=body,
        method=method,
        headers={
            "Content-Type": "application/json",
            "Origin": BASE_URL
        }
    )

    try:
        with client.open(req, timeout=15) as response:
            return response.status, json.loads(
                response.read()
            )

    except HTTPError as error:
        try:
            result = json.loads(error.read())
        except ValueError:
            result = {}

        return error.code, result


def check(name, condition):

    global passed, failed

    if condition:
        passed += 1
        print(f"[PASS] {name}")
    else:
        failed += 1
        print(f"[FAIL] {name}")

    return condition


def register_and_login(client):

    email = f"interview-{uuid.uuid4().hex}@example.com"

    credentials = {
        "full_name": "Interview Test User",
        "email": email,
        "password": "Test@123456",
        "confirm_password": "Test@123456"
    }

    status, result = request(
        client,
        "POST",
        "/register",
        credentials
    )

    if status != 201:
        raise RuntimeError(
            f"Registration failed: {status} {result}"
        )

    status, result = request(
        client,
        "POST",
        "/login",
        {
            "email": email,
            "password": "Test@123456"
        }
    )

    if status != 200:
        raise RuntimeError(
            f"Login failed: {status} {result}"
        )


def run_tests():

    print("\n" + "=" * 50)
    print("APPLYTRACK - INTERVIEW API TESTS")
    print("=" * 50 + "\n")

    guest = create_client()
    client = create_client()
    other_user = create_client()

    application_id = None
    interview_id = None

    try:

        status, _ = request(
            guest, "GET", "/interviews"
        )

        check(
            "Guest access blocked",
            status == 401
        )

        register_and_login(client)
        register_and_login(other_user)

        check("Test accounts created", True)

        status, _ = request(
            client,
            "POST",
            "/applications",
            {
                "company": "TestCompany",
                "role": "Developer",
                "location": "Mumbai",
                "stipend": 15000
            }
        )

        if not check(
            "Test application created",
            status in (200, 201)
        ):
            return

        status, applications = request(
            client, "GET", "/applications"
        )

        if status != 200 or not applications:
            raise RuntimeError(
                "Could not retrieve test application"
            )

        application_id = applications[0]["id"]

        interview = {
            "application_id": application_id,
            "interview_date": str(
                date.today() + timedelta(days=7)
            ),
            "interview_time": "10:30:00",
            "timezone": "Asia/Kolkata",
            "interview_type": "Technical",
            "interview_mode": "Online",
            "meeting_link": "https://example.com",
            "location": "",
            "notes": "Automated interview test"
        }

        status, result = request(
            client,
            "POST",
            "/interviews",
            interview
        )

        if not check(
            "Schedule interview",
            status == 201
        ):
            print(result)
            return

        interview_id = result["interview"]["id"]

        status, records = request(
            client, "GET", "/interviews"
        )

        check(
            "Retrieve saved interview",
            status == 200 and any(
                item["id"] == interview_id
                for item in records
            )
        )

        interview["interview_time"] = "14:00:00"
        interview["interview_type"] = "HR"

        status, result = request(
            client,
            "PUT",
            f"/interviews/{interview_id}",
            interview
        )

        check(
            "Edit interview",
            status == 200
            and result.get("interview", {}).get(
                "interview_type"
            ) == "HR"
        )

        status, result = request(
            client,
            "PATCH",
            f"/interviews/{interview_id}/status",
            {"status": "Completed"}
        )

        check(
            "Update interview status",
            status == 200
            and result.get("status") == "Completed"
        )

        status, records = request(
            other_user,
            "GET",
            "/interviews"
        )

        check(
            "User data isolation",
            status == 200 and records == []
        )

        status, _ = request(
            other_user,
            "PUT",
            f"/interviews/{interview_id}",
            interview
        )

        check(
            "Unauthorized editing blocked",
            status == 404
        )

        status, _ = request(
            other_user,
            "PATCH",
            f"/interviews/{interview_id}/status",
            {"status": "Cancelled"}
        )

        check(
            "Unauthorized status update blocked",
            status == 404
        )

        status, _ = request(
            other_user,
            "DELETE",
            f"/interviews/{interview_id}"
        )

        check(
            "Unauthorized deletion blocked",
            status == 404
        )

        status, _ = request(
            other_user,
            "POST",
            "/interviews",
            interview
        )

        check(
            "Unauthorized scheduling blocked",
            status == 404
        )

        invalid = interview.copy()
        invalid["timezone"] = "Invalid/Timezone"

        status, _ = request(
            client,
            "POST",
            "/interviews",
            invalid
        )

        check(
            "Invalid timezone rejected",
            status == 400
        )

        invalid = interview.copy()
        invalid["meeting_link"] = "javascript:alert(1)"

        status, _ = request(
            client,
            "POST",
            "/interviews",
            invalid
        )

        check(
            "Unsafe meeting link rejected",
            status == 400
        )

        status, _ = request(
            client,
            "PATCH",
            f"/interviews/{interview_id}/status",
            {"status": "Invalid"}
        )

        check(
            "Invalid status rejected",
            status == 422
        )

        status, _ = request(
            client,
            "DELETE",
            f"/applications/{application_id}"
        )

        check(
            "Linked application deletion blocked",
            status == 409
        )

        status, _ = request(
            client,
            "DELETE",
            f"/interviews/{interview_id}"
        )

        if check(
            "Delete interview",
            status == 200
        ):
            interview_id = None

        status, _ = request(
            client,
            "DELETE",
            f"/applications/{application_id}"
        )

        if check(
            "Delete application after interview removal",
            status == 200
        ):
            application_id = None

    finally:

        if interview_id is not None:
            request(
                client,
                "DELETE",
                f"/interviews/{interview_id}"
            )

        if application_id is not None:
            request(
                client,
                "DELETE",
                f"/applications/{application_id}"
            )


if __name__ == "__main__":

    try:
        run_tests()

    except Exception as error:
        failed += 1
        print(f"\n[ERROR] {error}")

    print("\n" + "=" * 50)
    print(f"TOTAL TESTS : {passed + failed}")
    print(f"PASSED      : {passed}")
    print(f"FAILED      : {failed}")
    print("=" * 50)

    if failed == 0 and passed == 18:
        print("\nALL INTERVIEW TESTS PASSED!")
    else:
        print("\nTESTING NEEDS ATTENTION.")

    raise SystemExit(
        0 if failed == 0 and passed == 18 else 1
    )