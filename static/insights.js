(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);

    let insightsData = null;
    let activityChart = null;
    let isLoading = false;
    let refreshTimer = null;

    // ========================================
    // HELPER FUNCTIONS
    // ========================================

    function createElement(tag, className, text) {

        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined && text !== null) {
            element.textContent = text;
        }

        return element;
    }

    function setText(id, value) {

        const element = $(id);

        if (element) {
            element.textContent = value;
        }
    }

    function safeNumber(value) {

        const number = Number(value);

        return Number.isFinite(number)
            ? number
            : 0;
    }

    function clamp(value, min, max) {

        return Math.min(
            Math.max(safeNumber(value), min),
            max
        );
    }

    function setProgress(id, value) {

        const element = $(id);

        if (element) {
            element.style.width =
                `${clamp(value, 0, 100)}%`;
        }
    }

    function getInitials(name) {

        return String(name || "Company")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(word => word.charAt(0))
            .join("")
            .toUpperCase();
    }

    function formatDate(value) {

        if (!value) {
            return "Not available";
        }

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Not available";
        }

        return new Intl.DateTimeFormat("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Kolkata"
        }).format(date);
    }

    function formatDateTime(value) {

        const date = new Date(value);

        if (!value || Number.isNaN(date.getTime())) {
            return "Not available";
        }

        return new Intl.DateTimeFormat("en-IN", {
            day: "numeric",
            month: "short",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
            timeZone: "Asia/Kolkata"
        }).format(date);
    }

    // ========================================
    // SVG ICON LIBRARY
    // ========================================

    const icons = {

        rocket: `
            <path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2"/>
            <path d="M12 15l-3-3"/>
            <path d="M9 12a17 17 0 0 1 3-5c3-3 7-4 10-4 0 3-1 7-4 10a17 17 0 0 1-5 3z"/>
            <path d="M9 12H4l-2 4 5 1"/>
            <path d="M13 16v5l4-2 1-5"/>
        `,

        clock: `
            <circle cx="12" cy="12" r="9"/>
            <path d="M12 7v5l3 2"/>
        `,

        target: `
            <circle cx="12" cy="12" r="9"/>
            <circle cx="12" cy="12" r="5"/>
            <circle cx="12" cy="12" r="1"/>
        `,

        trophy: `
            <path d="M8 21h8M12 17v4"/>
            <path d="M7 3h10v7a5 5 0 0 1-10 0z"/>
            <path d="M7 5H3v3a4 4 0 0 0 4 4"/>
            <path d="M17 5h4v3a4 4 0 0 1-4 4"/>
        `,

        calendar: `
            <rect x="3" y="5" width="18" height="16" rx="2"/>
            <path d="M16 3v4M8 3v4M3 10h18"/>
            <path d="M9 15l2 2 4-4"/>
        `,

        file: `
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <path d="M14 2v6h6M8 13h8M8 17h8"/>
        `,

        clipboard: `
            <rect x="5" y="5" width="14" height="17" rx="2"/>
            <rect x="9" y="2" width="6" height="5" rx="1"/>
            <path d="M9 12h6M9 16h6"/>
        `,

        award: `
            <circle cx="12" cy="8" r="6"/>
            <path d="M8 13l-2 9 6-3 6 3-2-9"/>
        `,

        check: `
            <circle cx="12" cy="12" r="9"/>
            <path d="M8 12l3 3 5-6"/>
        `,

        info: `
            <circle cx="12" cy="12" r="9"/>
            <path d="M12 11v5M12 7h.01"/>
        `
    };

    function createIcon(name) {

        const svg = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "svg"
        );

        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "1.8");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");

        svg.innerHTML =
            Object.prototype.hasOwnProperty.call(
                icons,
                name
            )
                ? icons[name]
                : icons.info;

        return svg;
    }

    // ========================================
    // LOADING AND ERROR STATES
    // ========================================

    function showMessage(message, type = "error") {

        const element = $("insightsMessage");

        if (!element) {
            return;
        }

        element.textContent = message;

        element.className =
            `insights-message ${type}`;

        element.hidden = false;
    }

    function clearMessage() {

        const element = $("insightsMessage");

        if (element) {
            element.textContent = "";
            element.hidden = true;
        }
    }

    function setLoading(loading) {

        const button = $("insightsRefreshButton");
        const loader = $("insightsLoading");
        const content = $("insightsContent");
        const section = $("smartInsightsSection");

        if (button) {
            button.disabled = loading;
        }

        if (loader) {
            loader.hidden = !loading || !!insightsData;
        }

        if (content) {
            content.hidden = !insightsData;
        }

        if (section) {
            section.setAttribute(
                "aria-busy",
                String(loading)
            );
        }
    }

    // ========================================
    // FETCH INSIGHTS FROM BACKEND
    // ========================================

    async function loadInsights() {

        if (isLoading) {

            scheduleRefresh();

            return;
        }

        isLoading = true;

        clearMessage();
        setLoading(true);

        try {

            const response = await fetch("/insights", {

                method: "GET",

                credentials: "same-origin",

                cache: "no-store",

                headers: {
                    "Accept": "application/json"
                }

            });

            if (response.status === 401) {

                throw new Error(
                    "Your session has expired. Please log in again."
                );
            }

            if (!response.ok) {

                throw new Error(
                    "Unable to load career insights. Please try again."
                );
            }

            const data = await response.json();

            if (
                !data ||
                !data.career_score ||
                !data.statistics ||
                !data.weekly_goal ||
                !data.follow_ups ||
                !data.interviews ||
                !Array.isArray(data.daily_activity) ||
                !Array.isArray(data.recommendations)
            ) {

                throw new Error(
                    "Invalid insights data received."
                );
            }

            insightsData = data;

            const content = $("insightsContent");

            if (content) {
                content.hidden = false;
            }

            renderInsights(data);

        } catch (error) {

            showMessage(
                error.message ||
                "Something went wrong."
            );

        } finally {

            isLoading = false;

            setLoading(false);
        }
    }

    function scheduleRefresh() {

        clearTimeout(refreshTimer);

        refreshTimer = setTimeout(
            loadInsights,
            500
        );
    }

    // ========================================
    // CAREER ACTIVITY SCORE
    // ========================================

    function renderCareerScore(data) {

        const score = clamp(
            data.score,
            0,
            100
        );

        const breakdown = data.breakdown || {};

        setText(
            "insightScoreValue",
            score
        );

        setText(
            "insightScoreLabel",
            data.label || "Getting Started"
        );

        const ring = $("insightScoreRing");

        if (ring) {

            ring.style.setProperty(
                "--score",
                score
            );

            ring.setAttribute(
                "aria-label",
                `Career activity score: ${score} out of 100`
            );
        }

        const weeklyPoints = clamp(
            breakdown.weekly_activity,
            0,
            50
        );

        const pipelinePoints = clamp(
            breakdown.active_pipeline,
            0,
            30
        );

        const trackingPoints = clamp(
            breakdown.tracking_quality,
            0,
            20
        );

        setText(
            "insightWeeklyPoints",
            `${weeklyPoints}/50`
        );

        setText(
            "insightPipelinePoints",
            `${pipelinePoints}/30`
        );

        setText(
            "insightTrackingPoints",
            `${trackingPoints}/20`
        );

        setProgress(
            "insightWeeklyBar",
            weeklyPoints / 50 * 100
        );

        setProgress(
            "insightPipelineBar",
            pipelinePoints / 30 * 100
        );

        setProgress(
            "insightTrackingBar",
            trackingPoints / 20 * 100
        );
    }

    // ========================================
    // WEEKLY GOAL
    // ========================================

    function renderWeeklyGoal(data) {

        const completed = safeNumber(
            data.completed
        );

        const target = safeNumber(
            data.target
        );

        const remaining = Math.max(
            safeNumber(data.remaining),
            0
        );

        const progress = clamp(
            data.progress,
            0,
            100
        );

        setText(
            "insightWeeklyCompleted",
            completed
        );

        setText(
            "insightWeeklyTarget",
            `/ ${target}`
        );

        setText(
            "insightWeeklyProgress",
            `${progress}%`
        );

        setText(
            "insightWeeklyRemaining",
            `${remaining} remaining`
        );

        setText(
            "insightPreviousWeek",
            safeNumber(data.previous_week)
        );

        setProgress(
            "insightGoalBar",
            progress
        );

        const progressTrack = $("insightGoalTrack");

        if (progressTrack) {

            progressTrack.setAttribute(
                "aria-valuenow",
                String(progress)
            );
        }

        setText(
            "insightWeekPeriod",
            `${formatDate(data.week_start)} - ${formatDate(data.week_end)}`
        );

        if (remaining === 0) {

            setText(
                "insightGoalMessage",
                "Great work! You have achieved your weekly application goal."
            );

        } else {

            setText(
                "insightGoalMessage",
                `Track ${remaining} more suitable applications to achieve your weekly goal.`
            );
        }
    }

    // ========================================
    // PERFORMANCE METRICS
    // ========================================

    function renderPerformance(data) {

        const statistics = data.statistics;

        setText(
            "insightSelectionRate",
            `${safeNumber(statistics.selection_rate)}%`
        );

        setText(
            "insightInterviewRate",
            `${safeNumber(statistics.recorded_interview_rate)}%`
        );

        setText(
            "insightFollowupCount",
            safeNumber(data.follow_ups.count)
        );

        setText(
            "insightUpcomingCount",
            safeNumber(data.interviews.upcoming_count)
        );
    }

    // ========================================
    // APPLICATION ACTIVITY CHART
    // ========================================

    function renderActivityChart(activity) {

        const canvas = $("insightActivityChart");
        const fallback = $("insightActivityFallback");

        if (fallback) {

            fallback.textContent = activity
                .map(item =>
                    `${item.label}: ${safeNumber(item.count)} applications`
                )
                .join(" | ");
        }

        if (!canvas || typeof window.Chart === "undefined") {

            if (canvas) {
                canvas.hidden = true;
            }

            if (fallback) {
                fallback.hidden = false;
            }

            return;
        }

        canvas.hidden = false;

        if (fallback) {
            fallback.hidden = true;
        }

        const isDark =
            document.documentElement.dataset.theme === "dark";

        const textColor = isDark
            ? "#94a3b8"
            : "#64748b";

        const gridColor = isDark
            ? "#263449"
            : "#e2e8f0";

        const labels = activity.map(
            item => item.label
        );

        const values = activity.map(
            item => safeNumber(item.count)
        );

        canvas.setAttribute(
            "aria-label",
            "Application activity: " +
            activity.map(item =>
                `${item.label}: ${safeNumber(item.count)}`
            ).join(", ")
        );

        if (activityChart) {

            activityChart.destroy();

            activityChart = null;
        }

        const reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;

        activityChart = new window.Chart(canvas, {

            type: "bar",

            data: {

                labels: labels,

                datasets: [{

                    label: "Applications",

                    data: values,

                    backgroundColor: isDark
                        ? "rgba(129, 140, 248, 0.8)"
                        : "rgba(99, 102, 241, 0.8)",

                    hoverBackgroundColor: "#4f46e5",

                    borderRadius: 6,

                    borderSkipped: false,

                    maxBarThickness: 38

                }]

            },

            options: {

                responsive: true,

                maintainAspectRatio: false,

                animation: reducedMotion
                    ? false
                    : { duration: 450 },

                plugins: {

                    legend: {
                        display: false
                    },

                    tooltip: {

                        displayColors: false,

                        callbacks: {

                            label: function (context) {

                                const count = context.parsed.y;

                                return `${count} application${count === 1 ? "" : "s"}`;
                            }

                        }

                    }

                },

                scales: {

                    x: {

                        grid: {
                            display: false
                        },

                        ticks: {

                            color: textColor,

                            maxRotation: 0,

                            autoSkip: true,

                            maxTicksLimit: 14,

                            font: {
                                size: 11
                            }

                        }

                    },

                    y: {

                        beginAtZero: true,

                        suggestedMax: 4,

                        ticks: {

                            color: textColor,

                            precision: 0

                        },

                        grid: {
                            color: gridColor
                        }

                    }

                }

            }

        });
    }

    // ========================================
    // PERSONALIZED RECOMMENDATIONS
    // ========================================

    function renderRecommendations(items) {

        const container = $("insightRecommendations");

        if (!container) {
            return;
        }

        container.replaceChildren();

        if (!items.length) {

            renderEmptyState(
                container,
                "check",
                "You're all caught up! Keep tracking your career progress."
            );

            return;
        }

        items.forEach(item => {

            const type = [
                "info",
                "warning",
                "success"
            ].includes(item.type)
                ? item.type
                : "info";

            const card = createElement(
                "div",
                `insight-recommendation ${type}`
            );

            const icon = createElement(
                "div",
                "insight-recommendation-icon"
            );

            icon.appendChild(
                createIcon(item.icon)
            );

            const content = createElement(
                "div",
                "insight-recommendation-content"
            );

            const title = createElement(
                "h4",
                "",
                item.title
            );

            const description = createElement(
                "p",
                "",
                item.description
            );

            content.append(
                title,
                description
            );

            card.append(
                icon,
                content
            );

            container.appendChild(card);

        });
    }

    // ========================================
    // SMART FOLLOW-UP LIST
    // ========================================

    function renderFollowUps(data) {

        const container = $("insightFollowupList");

        if (!container) {
            return;
        }

        container.replaceChildren();

        const applications = Array.isArray(
            data.applications
        )
            ? data.applications
            : [];

        if (!applications.length) {

            renderEmptyState(
                container,
                "check",
                "No follow-ups needed right now."
            );

            return;
        }

        applications.forEach(application => {

            const card = createElement(
                "div",
                "insight-followup-item"
            );

            const avatar = createElement(
                "div",
                "insight-company-avatar",
                getInitials(application.company)
            );

            const info = createElement(
                "div",
                "insight-followup-info"
            );

            const company = createElement(
                "div",
                "insight-followup-company",
                application.company
            );

            const role = createElement(
                "div",
                "insight-followup-role",
                application.role
            );

            const badge = createElement(
                "span",
                "insight-pending-badge",
                `${safeNumber(application.days_pending)} days pending`
            );

            info.append(
                company,
                role
            );

            card.append(
                avatar,
                info,
                badge
            );

            container.appendChild(card);

        });

        const remaining = safeNumber(
            data.count
        ) - applications.length;

        if (remaining > 0) {

            const note = createElement(
                "p",
                "insight-card-subtitle",
                `Showing ${applications.length} of ${data.count} applications needing review.`
            );

            container.appendChild(note);
        }
    }

    // ========================================
    // EMPTY STATE
    // ========================================

    function renderEmptyState(
        container,
        iconName,
        message
    ) {

        const empty = createElement(
            "div",
            "insights-empty-state"
        );

        empty.appendChild(
            createIcon(iconName)
        );

        empty.appendChild(
            createElement("div", "", message)
        );

        container.appendChild(empty);
    }

    // ========================================
    // RENDER COMPLETE DASHBOARD
    // ========================================

    function renderInsights(data) {

        renderCareerScore(
            data.career_score
        );

        renderWeeklyGoal(
            data.weekly_goal
        );

        renderPerformance(data);

        renderRecommendations(
            data.recommendations
        );

        renderFollowUps(
            data.follow_ups
        );

        setText(
            "insightLastUpdated",
            `Updated: ${formatDateTime(data.generated_at)} IST`
        );

        try {

            renderActivityChart(
                data.daily_activity
            );

        } catch (error) {

            console.warn(
                "Unable to render insights chart.",
                error
            );

            const canvas = $("insightActivityChart");
            const fallback = $("insightActivityFallback");

            if (canvas) {
                canvas.hidden = true;
            }

            if (fallback) {
                fallback.hidden = false;
            }
        }
    }

    // ========================================
    // THEME SUPPORT
    // ========================================

    function handleThemeChange() {

        if (insightsData) {

            try {

                renderActivityChart(
                    insightsData.daily_activity
                );

            } catch (error) {

                console.warn(
                    "Insights chart theme update failed.",
                    error
                );
            }
        }
    }

    // ========================================
    // AUTOMATIC REFRESH
    // ========================================

    function initializeAutoRefresh() {

        document.addEventListener(
            "applytrack:applicationschanged",
            scheduleRefresh
        );

        document.addEventListener(
            "applytrack:interviewschanged",
            scheduleRefresh
        );

        window.addEventListener(
            "focus",
            scheduleRefresh
        );

        document.addEventListener(
            "visibilitychange",
            function () {

                if (!document.hidden) {
                    scheduleRefresh();
                }

            }
        );

        setInterval(function () {

            if (!document.hidden) {
                loadInsights();
            }

        }, 60000);
    }

    // ========================================
    // INITIALIZATION
    // ========================================

    function initializeInsights() {

        if (!$("smartInsightsSection")) {
            return;
        }

        const refreshButton = $(
            "insightsRefreshButton"
        );

        if (refreshButton) {

            refreshButton.addEventListener(
                "click",
                loadInsights
            );
        }

        document.addEventListener(
            "applytrack:themechange",
            handleThemeChange
        );

        initializeAutoRefresh();

        loadInsights();
    }

    // ========================================
    // PUBLIC INSIGHTS API
    // ========================================

    window.ApplyTrackInsights = {

        refresh: scheduleRefresh

    };

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initializeInsights
        );

    } else {

        initializeInsights();
    }

})();