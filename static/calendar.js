(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);

    let interviews = [];
    let applications = [];
    let currentMonth = new Date();
    let selectedDate = dateKey(new Date());
    let editingId = null;
    let isSaving = false;
    let isLoading = false;
    let isMutating = false;

    const defaultTimezone = "Asia/Kolkata";

    /* ========================================
       HELPER FUNCTIONS
    ======================================== */

    function element(tag, className, text) {
        const node = document.createElement(tag);

        if (className) {
            node.className = className;
        }

        if (text !== undefined) {
            node.textContent = text;
        }

        return node;
    }

    function dateKey(date) {
        const year = date.getFullYear();
        const month = String(
            date.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
            date.getDate()
        ).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function parseDate(value) {
        const [year, month, day] = value
            .split("-")
            .map(Number);

        return new Date(year, month - 1, day);
    }

    function formatDate(value) {
        return parseDate(value).toLocaleDateString(
            "en-IN",
            {
                day: "numeric",
                month: "short",
                year: "numeric"
            }
        );
    }

    function formatTime(value) {
        const [hours, minutes] = value
            .split(":")
            .map(Number);

        const period = hours >= 12 ? "PM" : "AM";

        return `${hours % 12 || 12}:${String(
            minutes
        ).padStart(2, "0")} ${period}`;
    }

    function getInitials(company) {
        return String(company || "?")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(word => word.charAt(0))
            .join("")
            .toUpperCase();
    }

    /* ========================================
       TIMEZONE AND COUNTDOWN
    ======================================== */

    function getInterviewTimestamp(interview) {
        try {
            const [year, month, day] =
                interview.interview_date
                    .split("-")
                    .map(Number);

            const [hour, minute, second = 0] =
                interview.interview_time
                    .split(":")
                    .map(Number);

            const target = Date.UTC(
                year,
                month - 1,
                day,
                hour,
                minute,
                second
            );

            const formatter = new Intl.DateTimeFormat(
                "en-GB",
                {
                    timeZone: interview.timezone,
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hourCycle: "h23"
                }
            );

            let timestamp = target;

            for (let i = 0; i < 4; i++) {
                const parts = {};

                formatter
                    .formatToParts(new Date(timestamp))
                    .forEach(part => {
                        if (part.type !== "literal") {
                            parts[part.type] =
                                Number(part.value);
                        }
                    });

                const actual = Date.UTC(
                    parts.year,
                    parts.month - 1,
                    parts.day,
                    parts.hour,
                    parts.minute,
                    parts.second
                );

                const difference = target - actual;

                if (difference === 0) {
                    return timestamp;
                }

                timestamp += difference;
            }

            return NaN;

        } catch (error) {
            console.error(
                "Invalid interview timezone:",
                error
            );

            return NaN;
        }
    }

    function getCountdown(interview) {
        const timestamp =
            getInterviewTimestamp(interview);

        if (!Number.isFinite(timestamp)) {
            return "Check interview date and timezone";
        }

        const difference = timestamp - Date.now();

        if (difference <= 0) {
            return "Scheduled time reached";
        }

        const totalMinutes = Math.ceil(
            difference / 60000
        );

        const days = Math.floor(
            totalMinutes / 1440
        );

        const hours = Math.floor(
            (totalMinutes % 1440) / 60
        );

        const minutes = totalMinutes % 60;

        if (days > 0) {
            return `Starts in ${days}d ${hours}h`;
        }

        if (hours > 0) {
            return `Starts in ${hours}h ${minutes}m`;
        }

        return `Starts in ${minutes}m`;
    }

    function isUpcoming(interview) {
        return (
            interview.status === "Scheduled" &&
            getInterviewTimestamp(interview) > Date.now()
        );
    }

    function getLocalInterviewDate(interview) {
        const timestamp =
            getInterviewTimestamp(interview);

        if (!Number.isFinite(timestamp)) {
            return interview.interview_date;
        }

        return dateKey(new Date(timestamp));
    }

    function getUpcomingInterviews() {
        return interviews
            .filter(isUpcoming)
            .sort((a, b) =>
                getInterviewTimestamp(a) -
                getInterviewTimestamp(b)
            );
    }

    /* ========================================
       API REQUESTS
    ======================================== */

    async function apiRequest(
        path,
        method = "GET",
        data = null
    ) {
        const options = {
            method,
            credentials: "same-origin",
            cache: "no-store"
        };

        if (data !== null) {
            options.headers = {
                "Content-Type": "application/json"
            };

            options.body = JSON.stringify(data);
        }

        const response = await fetch(path, options);

        let result;

        try {
            result = await response.json();
        } catch {
            result = {};
        }

        if (!response.ok) {
            let message = "Something went wrong.";

            if (typeof result.detail === "string") {
                message = result.detail;
            } else if (Array.isArray(result.detail)) {
                message = result.detail
                    .map(item => item.msg)
                    .join(", ");
            }

            throw new Error(message);
        }

        return result;
    }

    function showMessage(
        message,
        type = "success",
        target = "calendarMessage"
    ) {
        const node = $(target);

        if (!node) {
            return;
        }

        node.className = `calendar-message ${type}`;
        node.textContent = message;
        node.hidden = false;
    }

    function clearMessage(target = "calendarMessage") {
        const node = $(target);

        if (node) {
            node.hidden = true;
            node.textContent = "";
        }
    }

    async function loadInterviews() {
        if (isLoading) {
            return false;
        }

        isLoading = true;

        try {
            const result = await apiRequest(
                "/interviews"
            );

            if (!Array.isArray(result)) {
                throw new Error(
                    "Invalid interview response."
                );
            }

            interviews = result;

            renderCalendar();

            return true;

        } catch (error) {
            showMessage(error.message, "error");
            return false;

        } finally {
            isLoading = false;
        }
    }

    async function loadApplications() {
        const result = await apiRequest(
            "/applications"
        );

        if (!Array.isArray(result)) {
            throw new Error(
                "Could not load applications."
            );
        }

        applications = result;

        const select = $("calendarApplication");

        select.replaceChildren();

        const placeholder = element(
            "option",
            "",
            "Select an application"
        );

        placeholder.value = "";

        select.appendChild(placeholder);

        applications.forEach(application => {
            const option = element(
                "option",
                "",
                `${application.company} — ${application.role}`
            );

            option.value = application.id;

            select.appendChild(option);
        });

        return applications.length > 0;
    }

    /* ========================================
       STATISTICS
    ======================================== */

    function renderStatistics() {
        const today = dateKey(new Date());

        const upcoming = getUpcomingInterviews();

        const todayInterviews = interviews.filter(
            interview =>
                interview.status === "Scheduled" &&
                getLocalInterviewDate(interview) === today
        );

        const completed = interviews.filter(
            interview =>
                interview.status === "Completed"
        );

        $("calendarUpcomingCount").textContent =
            upcoming.length;

        $("calendarTodayCount").textContent =
            todayInterviews.length;

        $("calendarCompletedCount").textContent =
            completed.length;
    }

    /* ========================================
       MONTHLY CALENDAR
    ======================================== */

    function renderMonth() {
        const grid = $("calendarGrid");

        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();

        $("calendarMonthTitle").textContent =
            currentMonth.toLocaleDateString(
                "en-IN",
                {
                    month: "long",
                    year: "numeric"
                }
            );

        const firstDay = new Date(year, month, 1);

        const offset =
            (firstDay.getDay() + 6) % 7;

        const today = dateKey(new Date());

        const fragment =
            document.createDocumentFragment();

        for (let i = 0; i < 42; i++) {
            const day = new Date(
                year,
                month,
                i - offset + 1
            );

            const key = dateKey(day);

            const events = interviews.filter(
                interview =>
                    getLocalInterviewDate(interview) === key
            );

            const button = element(
                "button",
                "calendar-day"
            );

            button.type = "button";

            button.setAttribute(
                "aria-label",
                `${formatDate(key)}, ${events.length} interviews`
            );

            button.setAttribute(
                "aria-pressed",
                String(key === selectedDate)
            );

            if (day.getMonth() !== month) {
                button.classList.add("is-outside");
            }

            if (key === today) {
                button.classList.add("is-today");

                button.setAttribute(
                    "aria-current",
                    "date"
                );
            }

            if (key === selectedDate) {
                button.classList.add("is-selected");
            }

            if (events.length > 0) {
                button.classList.add("has-interview");
            }

            button.appendChild(
                element(
                    "span",
                    "calendar-day-number",
                    day.getDate()
                )
            );

            if (events.length > 0) {
                const dots = element(
                    "span",
                    "calendar-event-dots"
                );

                events.slice(0, 3).forEach(event => {
                    const dot = element(
                        "span",
                        `calendar-event-dot ${event.status.toLowerCase()}`
                    );

                    dot.setAttribute(
                        "aria-hidden",
                        "true"
                    );

                    dots.appendChild(dot);
                });

                button.appendChild(dots);

                if (events.length > 3) {
                    button.appendChild(
                        element(
                            "span",
                            "calendar-event-count",
                            `+${events.length - 3}`
                        )
                    );
                }
            }

            button.dataset.date = key;

            button.addEventListener("click", () => {
                selectedDate = key;

                currentMonth = new Date(
                    day.getFullYear(),
                    day.getMonth(),
                    1
                );

                renderCalendar();

                const nextButton = Array.from(
                    grid.querySelectorAll("button")
                ).find(node => node.dataset.date === key);

                nextButton?.focus();
            });

            fragment.appendChild(button);
        }

        grid.replaceChildren(fragment);
    }

    function changeMonth(amount) {
        currentMonth = new Date(
            currentMonth.getFullYear(),
            currentMonth.getMonth() + amount,
            1
        );

        selectedDate = dateKey(currentMonth);

        renderCalendar();
    }

    function goToToday() {
        currentMonth = new Date();
        selectedDate = dateKey(new Date());

        renderCalendar();
    }

    /* ========================================
       INTERVIEW CARDS
    ======================================== */

    function createActionButton(
        label,
        handler,
        danger = false
    ) {
        const button = element(
            "button",
            `calendar-action-btn${danger ? " danger" : ""}`,
            label
        );

        button.type = "button";
        button.disabled = isMutating;

        button.addEventListener("click", handler);

        return button;
    }

    function createInterviewCard(interview) {
        const card = element(
            "article",
            "calendar-interview-card"
        );

        const header = element(
            "div",
            "calendar-interview-header"
        );

        const avatar = element(
            "div",
            "calendar-company-avatar",
            getInitials(interview.company)
        );

        const companyInfo = element("div");

        companyInfo.appendChild(
            element(
                "h4",
                "calendar-interview-company",
                interview.company
            )
        );

        companyInfo.appendChild(
            element(
                "p",
                "calendar-interview-role",
                interview.role
            )
        );

        header.append(avatar, companyInfo);

        card.appendChild(header);

        const details = element(
            "div",
            "calendar-interview-details"
        );

        details.appendChild(
            element(
                "span",
                "",
                `${interview.interview_type} Interview`
            )
        );

        details.appendChild(
            element(
                "span",
                "",
                `${formatDate(interview.interview_date)} • ${formatTime(interview.interview_time)}`
            )
        );

        details.appendChild(
            element(
                "span",
                "",
                `Timezone: ${interview.timezone}`
            )
        );

        details.appendChild(
            element(
                "span",
                "",
                `Mode: ${interview.interview_mode}`
            )
        );

        if (interview.location) {
            details.appendChild(
                element(
                    "span",
                    "",
                    `Location: ${interview.location}`
                )
            );
        }

        if (interview.notes) {
            details.appendChild(
                element(
                    "span",
                    "",
                    `Notes: ${interview.notes}`
                )
            );
        }

        details.appendChild(
            element(
                "span",
                `calendar-status-badge ${interview.status.toLowerCase()}`,
                interview.status
            )
        );

        if (
            interview.meeting_link &&
            interview.status === "Scheduled"
        ) {
            try {
                const url = new URL(
                    interview.meeting_link
                );

                if (
                    url.protocol === "https:" &&
                    !url.username &&
                    !url.password
                ) {
                    const link = element(
                        "a",
                        "calendar-meeting-link",
                        "Open meeting link ↗"
                    );

                    link.href = url.href;
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";

                    details.appendChild(link);
                }
            } catch {
                // Ignore invalid meeting links.
            }
        }

        card.appendChild(details);

        if (interview.status === "Scheduled") {
            const countdown = element(
                "div",
                "calendar-countdown",
                getCountdown(interview)
            );

            countdown.dataset.interviewId =
                interview.id;

            card.appendChild(countdown);
        }

        const actions = element(
            "div",
            "calendar-interview-actions"
        );

        actions.appendChild(
            createActionButton(
                "Edit",
                () => openInterviewModal(interview)
            )
        );

        if (interview.status === "Scheduled") {
            actions.appendChild(
                createActionButton(
                    "Complete",
                    () => updateStatus(
                        interview.id,
                        "Completed"
                    )
                )
            );

            actions.appendChild(
                createActionButton(
                    "Cancel",
                    () => updateStatus(
                        interview.id,
                        "Cancelled"
                    )
                )
            );
        } else {
            actions.appendChild(
                createActionButton(
                    "Reschedule",
                    () => updateStatus(
                        interview.id,
                        "Scheduled"
                    )
                )
            );
        }

        actions.appendChild(
            createActionButton(
                "Delete",
                () => deleteInterview(interview.id),
                true
            )
        );

        card.appendChild(actions);

        return card;
    }

    function renderInterviewList(
        containerId,
        records,
        emptyTitle,
        emptyText
    ) {
        const container = $(containerId);

        container.replaceChildren();

        if (!records.length) {
            const empty = element(
                "div",
                "calendar-empty-state"
            );

            empty.appendChild(
                element(
                    "div",
                    "calendar-empty-icon",
                    "📅"
                )
            );

            empty.appendChild(
                element("h4", "", emptyTitle)
            );

            empty.appendChild(
                element("p", "", emptyText)
            );

            container.appendChild(empty);

            return;
        }

        records.forEach(interview => {
            container.appendChild(
                createInterviewCard(interview)
            );
        });
    }

    function renderSelectedDate() {
        $("calendarSelectedDate").textContent =
            formatDate(selectedDate);

        const records = interviews
            .filter(interview =>
                getLocalInterviewDate(interview) === selectedDate
            )
            .sort((a, b) =>
                getInterviewTimestamp(a) -
                getInterviewTimestamp(b)
            );

        renderInterviewList(
            "calendarDayInterviews",
            records,
            "No interviews scheduled",
            "Select another date or schedule a new interview."
        );
    }

    function renderUpcoming() {
        renderInterviewList(
            "calendarUpcomingList",
            getUpcomingInterviews().slice(0, 5),
            "No upcoming interviews",
            "Your next interviews will appear here."
        );
    }

    function renderCalendar() {
        renderStatistics();
        renderMonth();
        renderSelectedDate();
        renderUpcoming();
    }

    /* ========================================
       SCHEDULE / EDIT MODAL
    ======================================== */

    async function openInterviewModal(interview = null) {
        if (isSaving || isMutating) {
            return;
        }

        clearMessage();
        clearMessage("calendarFormMessage");

        const dialog = $("calendarModal");

        if (dialog.open) {
            return;
        }

        try {
            const hasApplications =
                await loadApplications();

            if (!hasApplications) {
                showMessage(
                    "Add a job application before scheduling an interview.",
                    "error"
                );

                return;
            }

            if (dialog.open) {
                return;
            }

            $("calendarForm").reset();

            editingId = interview
                ? interview.id
                : null;

            $("calendarModalTitle").textContent =
                interview
                    ? "Edit Interview"
                    : "Schedule Interview";

            $("calendarSaveButton").textContent =
                interview
                    ? "Save Changes"
                    : "Schedule Interview";

            $("calendarApplication").value =
                interview
                    ? interview.application_id
                    : "";

            $("calendarDate").value =
                interview
                    ? interview.interview_date
                    : selectedDate;

            $("calendarTime").value =
                interview
                    ? interview.interview_time.slice(0, 5)
                    : "10:00";

            $("calendarTimezone").value =
                interview
                    ? interview.timezone
                    : defaultTimezone;

            $("calendarType").value =
                interview
                    ? interview.interview_type
                    : "Technical";

            $("calendarMode").value =
                interview
                    ? interview.interview_mode
                    : "Online";

            $("calendarMeetingLink").value =
                interview?.meeting_link || "";

            $("calendarLocation").value =
                interview?.location || "";

            $("calendarNotes").value =
                interview?.notes || "";

            dialog.showModal();

        } catch (error) {
            showMessage(error.message, "error");
        }
    }

    function closeInterviewModal() {
        if (isSaving) {
            return;
        }

        $("calendarModal").close();

        editingId = null;

        clearMessage("calendarFormMessage");
    }

    async function saveInterview(event) {
        event.preventDefault();

        if (isSaving || isMutating) {
            return;
        }

        const form = $("calendarForm");

        if (!form.reportValidity()) {
            return;
        }

        clearMessage("calendarFormMessage");

        const data = {
            application_id: Number(
                $("calendarApplication").value
            ),

            interview_date:
                $("calendarDate").value,

            interview_time:
                $("calendarTime").value,

            timezone:
                $("calendarTimezone").value.trim(),

            interview_type:
                $("calendarType").value,

            interview_mode:
                $("calendarMode").value,

            meeting_link:
                $("calendarMeetingLink").value.trim() ||
                null,

            location:
                $("calendarLocation").value.trim() ||
                null,

            notes:
                $("calendarNotes").value.trim() ||
                null
        };

        if (!Number.isFinite(
            getInterviewTimestamp(data)
        )) {
            showMessage(
                "Please enter a valid date, time and timezone.",
                "error",
                "calendarFormMessage"
            );

            return;
        }

        const saveButton = $("calendarSaveButton");

        const originalText = saveButton.textContent;

        const controls = Array.from(form.elements)
            .filter(control => !control.disabled);

        isSaving = true;

        controls.forEach(control => {
            control.disabled = true;
        });

        saveButton.textContent = "Saving...";

        try {
            const result = await apiRequest(
                editingId === null
                    ? "/interviews"
                    : `/interviews/${editingId}`,

                editingId === null
                    ? "POST"
                    : "PUT",

                data
            );

            if (result.interview) {
                const saved = result.interview;

                interviews = interviews.filter(
                    item => item.id !== saved.id
                );

                interviews.push(saved);

                selectedDate =
                    getLocalInterviewDate(saved);

                currentMonth = parseDate(selectedDate);
            }

            $("calendarModal").close();

            editingId = null;

            renderCalendar();

            showMessage(
                result.message ||
                "Interview saved successfully!"
            );

            await loadInterviews();

        } catch (error) {
            showMessage(
                error.message,
                "error",
                "calendarFormMessage"
            );

        } finally {
            isSaving = false;

            controls.forEach(control => {
                control.disabled = false;
            });

            saveButton.textContent = originalText;
        }
    }

    /* ========================================
       STATUS AND DELETE
    ======================================== */

    async function updateStatus(id, status) {
        if (isMutating || isSaving) {
            return;
        }

        if (
            status === "Cancelled" &&
            !window.confirm("Cancel this interview?")
        ) {
            return;
        }

        if (status === "Scheduled") {
            const interview = interviews.find(
                item => item.id === id
            );

            if (
                interview &&
                getInterviewTimestamp(interview) <= Date.now()
            ) {
                showMessage(
                    "Edit the interview date and time before rescheduling.",
                    "error"
                );

                return;
            }
        }

        isMutating = true;

        clearMessage();

        renderCalendar();

        try {
            const result = await apiRequest(
                `/interviews/${id}/status`,
                "PATCH",
                { status }
            );

            const interview = interviews.find(
                item => item.id === id
            );

            if (interview) {
                interview.status = result.status;
            }

            showMessage(result.message);

            await loadInterviews();

        } catch (error) {
            showMessage(error.message, "error");

        } finally {
            isMutating = false;
            renderCalendar();
        }
    }

    async function deleteInterview(id) {
        if (isMutating || isSaving) {
            return;
        }

        if (!window.confirm(
            "Permanently delete this interview?"
        )) {
            return;
        }

        isMutating = true;

        clearMessage();

        renderCalendar();

        try {
            const result = await apiRequest(
                `/interviews/${id}`,
                "DELETE"
            );

            interviews = interviews.filter(
                interview => interview.id !== id
            );

            showMessage(result.message);

            await loadInterviews();

        } catch (error) {
            showMessage(error.message, "error");

        } finally {
            isMutating = false;
            renderCalendar();
        }
    }

    /* ========================================
       LIVE COUNTDOWN
    ======================================== */

    function refreshCountdowns() {
        document.querySelectorAll(
            ".calendar-countdown"
        ).forEach(node => {
            const id = Number(
                node.dataset.interviewId
            );

            const interview = interviews.find(
                item => item.id === id
            );

            if (interview) {
                node.textContent =
                    getCountdown(interview);
            }
        });

        renderStatistics();

        const upcomingIds =
            getUpcomingInterviews()
                .slice(0, 5)
                .map(item => String(item.id))
                .join(",");

        const displayedIds = Array.from(
            $("calendarUpcomingList")
                .querySelectorAll(".calendar-countdown")
        ).map(node => node.dataset.interviewId)
            .join(",");

        if (upcomingIds !== displayedIds) {
            renderUpcoming();
        }
    }

    /* ========================================
       INITIALIZATION
    ======================================== */

    function initializeCalendar() {
        if (!$("calendarGrid")) {
            return;
        }

        $("calendarPrevMonth").addEventListener(
            "click",
            () => changeMonth(-1)
        );

        $("calendarNextMonth").addEventListener(
            "click",
            () => changeMonth(1)
        );

        $("calendarTodayButton").addEventListener(
            "click",
            goToToday
        );

        $("calendarScheduleButton").addEventListener(
            "click",
            () => openInterviewModal()
        );

        $("calendarCloseButton").addEventListener(
            "click",
            closeInterviewModal
        );

        $("calendarCancelButton").addEventListener(
            "click",
            closeInterviewModal
        );

        $("calendarForm").addEventListener(
            "submit",
            saveInterview
        );

        $("calendarModal").addEventListener(
            "cancel",
            event => {
                if (isSaving) {
                    event.preventDefault();
                }
            }
        );

        $("calendarModal").addEventListener(
            "close",
            () => {
                editingId = null;
            }
        );

        renderCalendar();

        loadInterviews();

        setInterval(refreshCountdowns, 30000);

        console.log(
            "ApplyTrack Interview Calendar initialized."
        );
    }

    window.ApplyTrackCalendar = {
        refresh: loadInterviews
    };

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeCalendar
        );
    } else {
        initializeCalendar();
    }

})();