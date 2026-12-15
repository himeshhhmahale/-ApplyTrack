import json
import uuid

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from urllib.request import (
    Request,
    build_opener,
    HTTPCookieProcessor
)

from urllib.error import HTTPError
from urllib.parse import urlencode
from http.cookiejar import CookieJar


BASE_URL = "http://127.0.0.1:8001"

PASSWORD = "Test@123456"

passed = 0
failed = 0

today = datetime.now(
    ZoneInfo("Asia/Kolkata")
).date()

created_applications = []
created_interviews = []


# ========================================
# TEST HELPERS
# ========================================

def create_client():
    return build_opener(
        HTTPCookieProcessor(CookieJar())
    )


def request(client, method, path, data=None):

    headers = {
        "Content-Type": "application/json",
        "Origin": BASE_URL
    }

    body = None

    if data is not None:
        body = json.dumps(data).encode("utf-8")

    req = Request(
        BASE_URL + path,
        data=body,
        headers=headers,
        method=method
    )

    try:

        with client.open(req, timeout=30) as response:

            content = response.read().decode("utf-8")

            return (
                response.status,
                json.loads(content) if content else {}
            )

    except HTTPError as error:

        content = error.read().decode("utf-8")

        try:
            result = json.loads(content)
        except ValueError:
            result = {"detail": content}

        return error.code, result


def check(name, condition):

    global passed, failed

    if condition:
        passed += 1
        print(f"[PASS] {name}")

    else:
        failed += 1
        print(f"[FAIL] {name}")


def require(condition, message):

    if not condition:
        raise RuntimeError(message)


def register_and_login(client):

    email = (
        f"insight_{uuid.uuid4().hex[:12]}"
        "@example.com"
    )

    status, result = request(
        client,
        "POST",
        "/register",
        {
            "full_name": "Insights Test User",
            "email": email,
            "password": PASSWORD,
            "confirm_password": PASSWORD
        }
    )

    require(
        status == 201,
        f"Registration failed: {result}"
    )

    status, result = request(
        client,
        "POST",
        "/login",
        {
            "email": email,
            "password": PASSWORD
        }
    )

    require(
        status == 200,
        f"Login failed: {result}"
    )


def add_application(
    client,
    company,
    applied_date,
    notes="Test application notes"
):

    params = urlencode({
        "company": company,
        "role": "Software Developer Intern",
        "location": "Mumbai",
        "stipend": 15000,
        "applied_date": applied_date.isoformat(),
        "notes": notes
    })

    status, result = request(
        client,
        "POST",
        f"/applications?{params}"
    )

    require(
        status in (200, 201),
        f"Application creation failed: {result}"
    )

    status, applications = request(
        client,
        "GET",
        "/applications"
    )

    require(
        status == 200,
        "Unable to retrieve applications."
    )

    application = next(
        item for item in applications
        if item["company"] == company
    )

    application_id = application["id"]

    created_applications.append(
        (client, application_id)
    )

    return application_id


def update_status(client, application_id, status):

    code, result = request(
        client,
        "PUT",
        f"/applications/{application_id}"
        f"?new_status={status}"
    )

    require(
        code == 200,
        f"Status update failed: {result}"
    )


# ========================================
# START TESTING
# ========================================

print("=" * 55)
print("APPLYTRACK - SMART CAREER INSIGHTS TESTING")
print("=" * 55)

guest = create_client()
user_one = create_client()
user_two = create_client()

try:

    # ========================================
    # AUTHENTICATION TESTS
    # ========================================

    status, result = request(
        guest,
        "GET",
        "/insights"
    )

    check(
        "Guest access blocked",
        status == 401
    )

    register_and_login(user_one)
    register_and_login(user_two)

    status, empty = request(
        user_one,
        "GET",
        "/insights"
    )

    require(
        status == 200,
        f"Insights request failed: {empty}"
    )

    check(
        "Authenticated insights access",
        status == 200
    )

    check(
        "Empty account total is zero",
        empty["statistics"]["total_applications"] == 0
    )

    check(
        "Empty account career score is zero",
        empty["career_score"]["score"] == 0
    )

    check(
        "Empty account selection rate is zero",
        empty["statistics"]["selection_rate"] == 0
    )

    check(
        "Empty account weekly progress is zero",
        empty["weekly_goal"]["completed"] == 0
    )

    check(
        "Empty account receives recommendation",
        len(empty["recommendations"]) > 0
    )

    # ========================================
    # CREATE TEST APPLICATIONS
    # ========================================

    app_one = add_application(
        user_one,
        "Test Alpha Technologies",
        today
    )

    app_two = add_application(
        user_one,
        "Test Beta Solutions",
        today - timedelta(days=10)
    )

    app_three = add_application(
        user_one,
        "Test Gamma Systems",
        today
    )

    app_four = add_application(
        user_one,
        "Test Delta Digital",
        today,
        notes=""
    )

    update_status(
        user_one,
        app_three,
        "Selected"
    )

    update_status(
        user_one,
        app_four,
        "Rejected"
    )

    # ========================================
    # CREATE TEST INTERVIEW
    # ========================================

    status, result = request(
        user_one,
        "POST",
        "/interviews",
        {
            "application_id": app_one,
            "interview_date": (
                today + timedelta(days=7)
            ).isoformat(),
            "interview_time": "10:30:00",
            "timezone": "Asia/Kolkata",
            "interview_type": "Technical",
            "interview_mode": "Online",
            "meeting_link": "https://example.com",
            "notes": "Fictional interview for testing"
        }
    )

    require(
        status == 201,
        f"Interview creation failed: {result}"
    )

    interview_id = result["interview"]["id"]

    created_interviews.append(
        (user_one, interview_id)
    )

    # ========================================
    # CALCULATION TESTS
    # ========================================

    status, insights = request(
        user_one,
        "GET",
        "/insights"
    )

    require(
        status == 200,
        f"Insights calculation failed: {insights}"
    )

    statistics = insights["statistics"]
    weekly = insights["weekly_goal"]
    score = insights["career_score"]
    follow_ups = insights["follow_ups"]
    interviews = insights["interviews"]

    check(
        "Total applications calculated correctly",
        statistics["total_applications"] == 4
    )

    check(
        "Active applications calculated correctly",
        statistics["active_applications"] == 2
    )

    check(
        "Selected applications calculated correctly",
        statistics["selected"] == 1
    )

    check(
        "Rejected applications calculated correctly",
        statistics["rejected"] == 1
    )

    check(
        "Selection rate is 25 percent",
        statistics["selection_rate"] == 25
    )

    check(
        "Weekly application count is correct",
        weekly["completed"] == 3
    )

    check(
        "Weekly target is 10",
        weekly["target"] == 10
    )

    check(
        "Remaining weekly goal is 7",
        weekly["remaining"] == 7
    )

    check(
        "Weekly progress is 30 percent",
        weekly["progress"] == 30
    )

    check(
        "Career activity score is correct",
        score["score"] == 42
    )

    check(
        "Career score remains within valid range",
        0 <= score["score"] <= 100
    )

    # ========================================
    # FOLLOW-UP TESTS
    # ========================================

    check(
        "One follow-up suggestion detected",
        follow_ups["count"] == 1
    )

    check(
        "Correct application needs follow-up",
        any(
            item["id"] == app_two
            for item in follow_ups["applications"]
        )
    )

    check(
        "Pending days calculated correctly",
        any(
            item["days_pending"] == 10
            for item in follow_ups["applications"]
        )
    )

    # ========================================
    # INTERVIEW TESTS
    # ========================================

    check(
        "Upcoming interview detected",
        interviews["upcoming_count"] == 1
    )

    check(
        "Recorded interview rate is 25 percent",
        statistics["recorded_interview_rate"] == 25
    )

    check(
        "Interview countdown is positive",
        any(
            item["hours_remaining"] > 0
            for item in interviews["upcoming"]
        )
    )

    # ========================================
    # ACTIVITY TREND TESTS
    # ========================================

    activity = insights["daily_activity"]

    check(
        "14-day activity trend generated",
        len(activity) == 14
    )

    check(
        "Today's activity count is correct",
        activity[-1]["count"] == 3
    )

    check(
        "Activity trend total is correct",
        sum(item["count"] for item in activity) == 4
    )

    check(
        "Reporting timezone is correct",
        insights["reporting_timezone"] == "Asia/Kolkata"
    )

    # ========================================
    # RECOMMENDATION TESTS
    # ========================================

    titles = [
        item["title"]
        for item in insights["recommendations"]
    ]

    check(
        "Follow-up recommendation generated",
        "Follow Up With Recruiters" in titles
    )

    check(
        "Weekly goal recommendation generated",
        "Reach Your Weekly Goal" in titles
    )

    check(
        "Interview preparation recommendation generated",
        "Prepare For Upcoming Interviews" in titles
    )

    check(
        "Application tracking recommendation generated",
        "Improve Application Tracking" in titles
    )

    check(
        "Selection recommendation generated",
        "Celebrate Your Progress" in titles
    )

    # ========================================
    # USER DATA ISOLATION TESTS
    # ========================================

    status, other_user = request(
        user_two,
        "GET",
        "/insights"
    )

    require(
        status == 200,
        f"Second user insights failed: {other_user}"
    )

    check(
        "Second user cannot see first user's applications",
        other_user["statistics"]["total_applications"] == 0
    )

    check(
        "Second user cannot see first user's interviews",
        other_user["interviews"]["upcoming_count"] == 0
    )

    check(
        "Second user cannot see first user's follow-ups",
        other_user["follow_ups"]["count"] == 0
    )

    check(
        "Second user career score remains zero",
        other_user["career_score"]["score"] == 0
    )

except Exception as error:

    failed += 1

    print(f"[ERROR] {error}")

finally:

    # ========================================
    # CLEANUP TEST DATA
    # ========================================

    print("\nCleaning up test data...")

    for client, interview_id in created_interviews:

        try:
            status, result = request(
                client,
                "DELETE",
                f"/interviews/{interview_id}"
            )

            check(
                "Test interview cleanup",
                status == 200
            )

        except Exception as error:
            check(f"Interview cleanup: {error}", False)

    for client, application_id in created_applications:

        try:
            status, result = request(
                client,
                "DELETE",
                f"/applications/{application_id}"
            )

            check(
                f"Test application {application_id} cleanup",
                status == 200
            )

        except Exception as error:
            check(f"Application cleanup: {error}", False)


# ========================================
# FINAL TEST REPORT
# ========================================

print("\n" + "=" * 55)
print("FINAL SMART CAREER INSIGHTS TEST REPORT")
print("=" * 55)

print(f"Total Tests : {passed + failed}")
print(f"Passed      : {passed}")
print(f"Failed      : {failed}")

if failed == 0:
    print("\nALL INSIGHTS TESTS PASSED!")

else:
    print("\nSOME TESTS FAILED. PLEASE REVIEW.")

print("=" * 55)

raise SystemExit(1 if failed else 0)