from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from models.application import Application
from models.interview import Interview
from models.user import User


# ========================================
# SMART CAREER INSIGHTS ENGINE
# ========================================

WEEKLY_GOAL = 10
FOLLOW_UP_DAYS = 7
USER_TIMEZONE = ZoneInfo("Asia/Kolkata")


def calculate_percentage(value, total):
    if total == 0:
        return 0

    return round((value / total) * 100, 1)


def get_interview_datetime(interview):
    return datetime.combine(
        interview.interview_date,
        interview.interview_time
    ).replace(
        tzinfo=ZoneInfo(interview.timezone)
    ).astimezone(timezone.utc)


# ========================================
# INSIGHTS ROUTER
# ========================================

def create_insight_router(get_db, get_current_user):

    router = APIRouter(
        prefix="/insights",
        tags=["Career Insights"]
    )

    @router.get("")
    def get_career_insights(
        db: Session = Depends(get_db),
        user: User = Depends(get_current_user)
    ):

        today = datetime.now(USER_TIMEZONE).date()
        now = datetime.now(timezone.utc)

        week_start = today - timedelta(
            days=today.weekday()
        )

        week_end = week_start + timedelta(days=6)

        previous_week_start = week_start - timedelta(days=7)
        previous_week_end = week_start - timedelta(days=1)

        applications = db.query(Application).filter(
            Application.user_id == user.id
        ).all()

        interviews = db.query(Interview).join(
            Application,
            Interview.application_id == Application.id
        ).filter(
            Interview.user_id == user.id,
            Application.user_id == user.id
        ).all()

        # ========================================
        # APPLICATION STATISTICS
        # ========================================

        total = len(applications)

        status_counts = {
            "Applied": 0,
            "Assessment": 0,
            "Interview": 0,
            "Selected": 0,
            "Rejected": 0
        }

        for application in applications:
            if application.status in status_counts:
                status_counts[application.status] += 1

        selected = status_counts["Selected"]
        rejected = status_counts["Rejected"]

        interview_stage = status_counts["Interview"]

        selection_rate = calculate_percentage(
            selected,
            total
        )

        interview_stage_rate = calculate_percentage(
            interview_stage,
            total
        )

        # ========================================
        # WEEKLY APPLICATION ACTIVITY
        # ========================================

        weekly_applications = [
            application
            for application in applications
            if application.applied_date
            and week_start <= application.applied_date <= today
        ]

        previous_week_applications = [
            application
            for application in applications
            if application.applied_date
            and previous_week_start
            <= application.applied_date
            <= previous_week_end
        ]

        weekly_count = len(weekly_applications)

        previous_week_count = len(
            previous_week_applications
        )

        remaining_goal = max(
            WEEKLY_GOAL - weekly_count,
            0
        )

        goal_progress = min(
            calculate_percentage(
                weekly_count,
                WEEKLY_GOAL
            ),
            100
        )

        # ========================================
        # FOLLOW-UP SUGGESTIONS
        # ========================================

        follow_ups = []

        for application in applications:

            if not application.applied_date:
                continue

            if application.status != "Applied":
                continue

            days_pending = (
                today - application.applied_date
            ).days

            if days_pending >= FOLLOW_UP_DAYS:

                follow_ups.append({
                    "id": application.id,
                    "company": application.company,
                    "role": application.role,
                    "applied_date": application.applied_date,
                    "days_pending": days_pending
                })

        follow_ups.sort(
            key=lambda item: item["days_pending"],
            reverse=True
        )

        follow_up_count = len(follow_ups)

        # ========================================
        # INTERVIEW INTELLIGENCE
        # ========================================

        upcoming_interviews = []
        completed_interviews = 0
        interview_application_ids = set()

        for interview in interviews:

            if interview.status == "Completed":
                completed_interviews += 1

            if interview.status in (
                "Scheduled",
                "Completed"
            ):
                interview_application_ids.add(
                    interview.application_id
                )

            if interview.status != "Scheduled":
                continue

            try:
                scheduled_at = get_interview_datetime(
                    interview
                )
            except (ValueError, KeyError, OverflowError):
                continue

            if scheduled_at <= now:
                continue

            upcoming_interviews.append({
                "id": interview.id,
                "application_id": interview.application_id,
                "interview_date": interview.interview_date,
                "interview_time": interview.interview_time,
                "timezone": interview.timezone,
                "interview_type": interview.interview_type,
                "interview_mode": interview.interview_mode,
                "scheduled_at": scheduled_at,
                "hours_remaining": round(
                    (scheduled_at - now).total_seconds()
                    / 3600,
                    1
                )
            })

        upcoming_interviews.sort(
            key=lambda item: item["scheduled_at"]
        )

        upcoming_count = len(upcoming_interviews)

        recorded_interview_rate = calculate_percentage(
            len(interview_application_ids),
            total
        )

        # ========================================
        # CAREER ACTIVITY SCORE
        # ========================================

        active_applications = (
            status_counts["Applied"]
            + status_counts["Assessment"]
            + status_counts["Interview"]
        )

        activity_points = min(
            weekly_count / WEEKLY_GOAL,
            1
        ) * 50

        pipeline_points = min(
            active_applications / 5,
            1
        ) * 30

        if total > 0:
            tracking_points = (
                sum(
                    1 for application in applications
                    if application.applied_date
                    and application.notes
                    and application.notes.strip()
                ) / total
            ) * 20
        else:
            tracking_points = 0

        career_score = round(
            activity_points
            + pipeline_points
            + tracking_points
        )

        career_score = min(
            max(career_score, 0),
            100
        )

        if career_score >= 80:
            score_label = "Excellent Activity"

        elif career_score >= 60:
            score_label = "Strong Activity"

        elif career_score >= 40:
            score_label = "Building Momentum"

        elif career_score >= 20:
            score_label = "Getting Started"

        else:
            score_label = "Room to Grow"

        # ========================================
        # APPLICATION ACTIVITY TREND
        # ========================================

        daily_activity = []

        for offset in range(13, -1, -1):

            activity_date = today - timedelta(
                days=offset
            )

            count = sum(
                1 for application in applications
                if application.applied_date == activity_date
            )

            daily_activity.append({
                "date": activity_date.isoformat(),
                "label": activity_date.strftime("%d %b"),
                "count": count
            })

        # ========================================
        # PERSONALIZED RECOMMENDATIONS
        # ========================================

        recommendations = []

        if total == 0:

            recommendations.append({
                "type": "info",
                "icon": "rocket",
                "title": "Start Your Career Journey",
                "description": (
                    "Add your first job application "
                    "to unlock personalized career insights."
                )
            })

        else:

            if follow_up_count > 0:

                recommendations.append({
                    "type": "warning",
                    "icon": "clock",
                    "title": "Follow Up With Recruiters",
                    "description": (
                        f"{follow_up_count} applications have "
                        "been in Applied status for at least "
                        f"{FOLLOW_UP_DAYS} days. Review whether "
                        "a polite follow-up is appropriate."
                    )
                })

            if remaining_goal > 0:

                recommendations.append({
                    "type": "info",
                    "icon": "target",
                    "title": "Reach Your Weekly Goal",
                    "description": (
                        f"Track {remaining_goal} more suitable "
                        "applications to reach your weekly goal."
                    )
                })

            else:

                recommendations.append({
                    "type": "success",
                    "icon": "trophy",
                    "title": "Weekly Goal Achieved",
                    "description": (
                        "You have reached your weekly "
                        "application activity target."
                    )
                })

            if upcoming_count > 0:

                recommendations.append({
                    "type": "info",
                    "icon": "calendar",
                    "title": "Prepare For Upcoming Interviews",
                    "description": (
                        f"You have {upcoming_count} upcoming "
                        "interviews. Review company information, "
                        "job requirements and preparation notes."
                    )
                })

            if total >= 5 and rejected / total >= 0.5:

                recommendations.append({
                    "type": "info",
                    "icon": "file",
                    "title": "Review Your Application Strategy",
                    "description": (
                        "Consider tailoring your resume, "
                        "portfolio and application choices "
                        "to better match each job description."
                    )
                })

            missing_notes = sum(
                1 for application in applications
                if not application.notes
                or not application.notes.strip()
            )

            if missing_notes > 0:

                recommendations.append({
                    "type": "info",
                    "icon": "clipboard",
                    "title": "Improve Application Tracking",
                    "description": (
                        f"{missing_notes} applications have "
                        "no notes. Add useful details about "
                        "requirements and next steps."
                    )
                })

            if selected > 0:

                recommendations.append({
                    "type": "success",
                    "icon": "award",
                    "title": "Celebrate Your Progress",
                    "description": (
                        f"{selected} applications are marked "
                        "as Selected. Review your opportunities "
                        "before making a final decision."
                    )
                })

        # ========================================
        # FINAL API RESPONSE
        # ========================================

        return {

            "career_score": {
                "score": career_score,
                "label": score_label,
                "breakdown": {
                    "weekly_activity": round(
                        activity_points, 1
                    ),
                    "active_pipeline": round(
                        pipeline_points, 1
                    ),
                    "tracking_quality": round(
                        tracking_points, 1
                    )
                }
            },

            "statistics": {
                "total_applications": total,
                "active_applications": active_applications,
                "selected": selected,
                "rejected": rejected,
                "selection_rate": selection_rate,
                "interview_stage_rate": interview_stage_rate,
                "recorded_interview_rate": recorded_interview_rate,
                "status_counts": status_counts
            },

            "weekly_goal": {
                "target": WEEKLY_GOAL,
                "completed": weekly_count,
                "remaining": remaining_goal,
                "progress": goal_progress,
                "previous_week": previous_week_count,
                "week_start": week_start,
                "week_end": week_end
            },

            "follow_ups": {
                "count": follow_up_count,
                "applications": follow_ups[:10]
            },

            "interviews": {
                "upcoming_count": upcoming_count,
                "completed_count": completed_interviews,
                "upcoming": upcoming_interviews[:5]
            },

            "daily_activity": daily_activity,

            "recommendations": recommendations,

            "generated_at": now,
            "reporting_timezone": "Asia/Kolkata"
        }

    return router