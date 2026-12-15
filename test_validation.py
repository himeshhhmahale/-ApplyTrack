import requests
import uuid
from datetime import date, timedelta

BASE_URL = "http://127.0.0.1:8001"

client = requests.Session()

passed = 0
failed = 0

email = f"validation_{uuid.uuid4().hex[:10]}@example.com"
password = "Validation@12345"

application_ids = []


def check(name, condition):

    global passed, failed

    if condition:
        passed += 1
        print(f"[PASS] {name}")
    else:
        failed += 1
        print(f"[FAIL] {name}")


def test_application(name, changes, expected_status):

    payload = {
        "company": "Validation Test " + uuid.uuid4().hex[:8],
        "role": "Software Developer",
        "location": "Mumbai",
        "stipend": 15000,
        "applied_date": date.today().isoformat(),
        "notes": "Automated validation testing"
    }

    payload.update(changes)

    response = client.post(
        f"{BASE_URL}/applications",
        json=payload,
        timeout=10
    )

    check(
        name,
        response.status_code == expected_status
    )

    if response.status_code != expected_status:
        print(f"Expected: {expected_status}")
        print(f"Received: {response.status_code}")

    if response.status_code in (200, 201):

        applications = client.get(
            f"{BASE_URL}/applications",
            timeout=10
        )

        applications.raise_for_status()

        for application in applications.json():

            if application["company"] == payload["company"].strip():
                application_ids.append(application["id"])


def run_tests():

    print("=" * 55)
    print("APPLYTRACK ADVANCED INPUT VALIDATION")
    print("=" * 55)

    # CREATE TEST ACCOUNT

    response = client.post(
        f"{BASE_URL}/register",
        json={
            "full_name": "Validation Test User",
            "email": email,
            "password": password,
            "confirm_password": password
        },
        timeout=10
    )

    check("Test account registration", response.status_code == 201)

    if response.status_code != 201:
        print(response.text)
        return

    # LOGIN

    response = client.post(
        f"{BASE_URL}/login",
        json={
            "email": email,
            "password": password
        },
        timeout=10
    )

    check("Test account login", response.status_code == 200)

    if response.status_code != 200:
        return

    # STIPEND VALIDATION

    test_application(
        "Valid integer stipend accepted",
        {"stipend": 15000},
        200
    )

    test_application(
        "Zero stipend accepted",
        {"stipend": 0},
        200
    )

    test_application(
        "Maximum integer stipend accepted",
        {"stipend": 2147483647},
        200
    )

    test_application(
        "Negative stipend rejected",
        {"stipend": -500},
        400
    )

    test_application(
        "Integer overflow rejected",
        {"stipend": 2147483648},
        400
    )

    test_application(
        "Decimal stipend rejected",
        {"stipend": 15000.50},
        422
    )

    test_application(
        "String stipend rejected",
        {"stipend": "15000"},
        422
    )

    test_application(
        "Boolean stipend rejected",
        {"stipend": True},
        422
    )

    test_application(
        "Null stipend rejected",
        {"stipend": None},
        422
    )

    # UNEXPECTED JSON FIELDS

    test_application(
        "Unexpected user ID rejected",
        {"user_id": 999},
        422
    )

    test_application(
        "Unexpected status field rejected",
        {"status": "Selected"},
        422
    )

    # DATE VALIDATION

    test_application(
        "Past application date accepted",
        {
            "applied_date": (
                date.today() - timedelta(days=7)
            ).isoformat()
        },
        200
    )

    test_application(
        "Future application date rejected",
        {
            "applied_date": (
                date.today() + timedelta(days=7)
            ).isoformat()
        },
        400
    )

    test_application(
        "Invalid date format rejected",
        {"applied_date": "invalid-date"},
        422
    )

    # REQUIRED FIELDS

    test_application(
        "Empty company rejected",
        {"company": ""},
        400
    )

    test_application(
        "Empty role rejected",
        {"role": ""},
        400
    )

    test_application(
        "Empty location rejected",
        {"location": ""},
        400
    )

    test_application(
        "Whitespace-only company rejected",
        {"company": "   "},
        400
    )

    # FIELD LENGTH VALIDATION

    test_application(
        "Oversized company rejected",
        {"company": "A" * 201},
        400
    )

    test_application(
        "Oversized role rejected",
        {"role": "A" * 201},
        400
    )

    test_application(
        "Oversized location rejected",
        {"location": "A" * 201},
        400
    )

    test_application(
        "Oversized notes rejected",
        {"notes": "A" * 2001},
        400
    )

    # STATUS VALIDATION

    if application_ids:

        application_id = application_ids[0]

        response = client.put(
            f"{BASE_URL}/applications/{application_id}",
            json={"new_status": "InvalidStatus"},
            timeout=10
        )

        check(
            "Invalid application status rejected",
            response.status_code == 422
        )

        response = client.put(
            f"{BASE_URL}/applications/{application_id}",
            json={
                "new_status": "Interview",
                "user_id": 999
            },
            timeout=10
        )

        check(
            "Unexpected status payload field rejected",
            response.status_code == 422
        )

        # EDIT VALIDATION

        response = client.put(
            f"{BASE_URL}/applications/{application_id}/details",
            json={
                "company": "Validation Edit Test",
                "role": "Developer",
                "location": "Mumbai",
                "stipend": "15000"
            },
            timeout=10
        )

        check(
            "Strict stipend validation during editing",
            response.status_code == 422
        )

        response = client.put(
            f"{BASE_URL}/applications/{application_id}/details",
            json={
                "company": "Validation Edit Test",
                "role": "Developer",
                "location": "Mumbai",
                "stipend": 2147483648
            },
            timeout=10
        )

        check(
            "Integer overflow rejected during editing",
            response.status_code == 400
        )

    else:

        check("Application available for update tests", False)


try:

    run_tests()

except Exception as error:

    failed += 1
    print(f"[ERROR] {error}")

finally:

    print("\nCleaning up test applications...")

    for application_id in application_ids:

        try:

            response = client.delete(
                f"{BASE_URL}/applications/{application_id}",
                timeout=10
            )

            if response.status_code != 200:
                print(f"Cleanup failed: {application_id}")
                failed += 1

        except Exception as error:

            print(f"Cleanup error: {error}")
            failed += 1

    client.close()

    print("\n" + "=" * 55)
    print("ADVANCED VALIDATION TEST REPORT")
    print("=" * 55)

    print(f"TOTAL TESTS : {passed + failed}")
    print(f"PASSED      : {passed}")
    print(f"FAILED      : {failed}")

    if failed == 0:
        print("\nALL TESTS PASSED SUCCESSFULLY!")
    else:
        print("\nSOME TESTS FAILED. REVIEW REQUIRED.")

    print("=" * 55)

raise SystemExit(1 if failed else 0)