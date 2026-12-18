
"use strict";

/* =========================================
   APPLYTRACK 2.0 — APPLICATION WORKSPACE
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    if (document.getElementById("workspaceDialog")) return;

    let currentId = null;
    let busy = false;
    let dirty = false;
    let previousFocus = null;

    const fields = [
        "job_url",
        "job_description",
        "company_website",
        "recruiter_name",
        "recruiter_email",
        "recruiter_phone",
        "recruiter_linkedin",
        "job_type",
        "work_mode",
        "salary_expectation",
        "priority",
        "deadline",
        "follow_up_date",
        "skills_required",
        "personal_notes"
    ];

    /* API helper */

    async function api(path, options = {}) {

        const response = await fetch(path, {
            ...options,
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json",
                ...options.headers
            }
        });

        if (response.status === 401) {
            throw new Error("Session expired. Please log in again.");
        }

        if (!response.ok) {

            const data = await response.json().catch(() => ({}));

            throw new Error(
                typeof data.detail === "string"
                    ? data.detail
                    : `Request failed (${response.status}). Check your inputs.`
            );
        }

        return response.json();
    }

    /* Create workspace dialog */

    const dialog = document.createElement("dialog");

    dialog.id = "workspaceDialog";
    dialog.className = "workspace-dialog";
    dialog.setAttribute("aria-labelledby", "workspaceCompanyName");

    dialog.innerHTML = `

        <header class="workspace-header">

            <div class="workspace-company">

                <div class="workspace-company-logo"
                     id="workspaceLogo">A</div>

                <div>
                    <h2 id="workspaceCompanyName">
                        Application Workspace
                    </h2>

                    <p id="workspaceRole">
                        Manage your career journey
                    </p>
                </div>

            </div>

            <button type="button"
                    class="workspace-close"
                    id="workspaceClose"
                    aria-label="Close workspace">
                &times;
            </button>

        </header>

        <div class="workspace-selector">

            <div class="workspace-field">

                <label for="workspaceApplication">
                    Select application
                </label>

                <select id="workspaceApplication">
                    <option value="">Select application</option>
                </select>

            </div>

        </div>

        <nav class="workspace-tabs"
             aria-label="Workspace sections">

            <button type="button"
                    class="workspace-tab active"
                    data-tab="overview">
                Overview
            </button>

            <button type="button"
                    class="workspace-tab"
                    data-tab="recruiter">
                Recruiter
            </button>

            <button type="button"
                    class="workspace-tab"
                    data-tab="notes">
                Skills & Notes
            </button>

            <button type="button"
                    class="workspace-tab"
                    data-tab="activity">
                Activity Timeline
            </button>

        </nav>

        <div class="workspace-body">

            <form id="workspaceForm">

                <!-- OVERVIEW -->

                <div data-panel="overview">

                    <section class="workspace-section">

                        <h3>Job Information</h3>

                        <p class="workspace-section-description">
                            Manage important details about this opportunity.
                        </p>

                        <div class="workspace-grid">

                            <div class="workspace-field">

                                <label for="ws_job_type">
                                    Job type
                                </label>

                                <select id="ws_job_type" name="job_type">
                                    <option value="">Select type</option>
                                    <option>Full-time</option>
                                    <option>Part-time</option>
                                    <option>Internship</option>
                                    <option>Contract</option>
                                    <option>Freelance</option>
                                </select>

                            </div>

                            <div class="workspace-field">

                                <label for="ws_work_mode">
                                    Work mode
                                </label>

                                <select id="ws_work_mode" name="work_mode">
                                    <option value="">Select mode</option>
                                    <option>Remote</option>
                                    <option>Hybrid</option>
                                    <option>On-site</option>
                                </select>

                            </div>

                            <div class="workspace-field">

                                <label for="ws_priority">
                                    Priority
                                </label>

                                <select id="ws_priority" name="priority">
                                    <option>Low</option>
                                    <option selected>Medium</option>
                                    <option>High</option>
                                </select>

                            </div>

                            <div class="workspace-field">

                                <label for="ws_salary_expectation">
                                    Salary expectation
                                </label>

                                <input id="ws_salary_expectation"
                                       name="salary_expectation"
                                       maxlength="100"
                                       placeholder="e.g. 6 LPA">

                            </div>

                            <div class="workspace-field full-width">

                                <label for="ws_job_url">
                                    Job posting URL
                                </label>

                                <input id="ws_job_url"
                                       name="job_url"
                                       type="url"
                                       maxlength="2048"
                                       placeholder="https://example.com/jobs">

                            </div>

                            <div class="workspace-field full-width">

                                <label for="ws_company_website">
                                    Company website
                                </label>

                                <input id="ws_company_website"
                                       name="company_website"
                                       type="url"
                                       maxlength="2048"
                                       placeholder="https://example.com">

                            </div>

                            <div class="workspace-field full-width">

                                <label for="ws_job_description">
                                    Job description
                                </label>

                                <textarea id="ws_job_description"
                                          name="job_description"
                                          maxlength="30000"
                                          placeholder="Paste the complete job description..."></textarea>

                            </div>

                        </div>

                    </section>

                    <section class="workspace-section">

                        <h3>Important Dates</h3>

                        <p class="workspace-section-description">
                            Keep track of deadlines and follow-ups.
                        </p>

                        <div class="workspace-grid">

                            <div class="workspace-field">

                                <label for="ws_deadline">
                                    Application deadline
                                </label>

                                <input id="ws_deadline"
                                       name="deadline"
                                       type="date">

                            </div>

                            <div class="workspace-field">

                                <label for="ws_follow_up_date">
                                    Follow-up date
                                </label>

                                <input id="ws_follow_up_date"
                                       name="follow_up_date"
                                       type="date">

                            </div>

                        </div>

                    </section>

                </div>

                <!-- RECRUITER -->

                <div data-panel="recruiter" hidden>

                    <section class="workspace-section">

                        <h3>Recruiter Information</h3>

                        <p class="workspace-section-description">
                            Keep important professional contacts organized.
                        </p>

                        <div class="workspace-grid">

                            <div class="workspace-field">

                                <label for="ws_recruiter_name">
                                    Recruiter name
                                </label>

                                <input id="ws_recruiter_name"
                                       name="recruiter_name"
                                       maxlength="150"
                                       placeholder="Full name">

                            </div>

                            <div class="workspace-field">

                                <label for="ws_recruiter_email">
                                    Email address
                                </label>

                                <input id="ws_recruiter_email"
                                       name="recruiter_email"
                                       type="email"
                                       maxlength="255"
                                       placeholder="recruiter@example.com">

                            </div>

                            <div class="workspace-field">

                                <label for="ws_recruiter_phone">
                                    Phone number
                                </label>

                                <input id="ws_recruiter_phone"
                                       name="recruiter_phone"
                                       type="tel"
                                       maxlength="50"
                                       placeholder="+91">

                            </div>

                            <div class="workspace-field">

                                <label for="ws_recruiter_linkedin">
                                    LinkedIn profile
                                </label>

                                <input id="ws_recruiter_linkedin"
                                       name="recruiter_linkedin"
                                       type="url"
                                       maxlength="2048"
                                       placeholder="https://linkedin.com/in/...">

                            </div>

                        </div>

                    </section>

                </div>

                <!-- NOTES -->

                <div data-panel="notes" hidden>

                    <section class="workspace-section">

                        <h3>Skills Required</h3>

                        <p class="workspace-section-description">
                            Record the technical and professional skills
                            required for this opportunity.
                        </p>

                        <div class="workspace-field">

                            <label for="ws_skills_required">
                                Required skills
                            </label>

                            <textarea id="ws_skills_required"
                                      name="skills_required"
                                      maxlength="10000"
                                      placeholder="Python, JavaScript, SQL, FastAPI..."></textarea>

                        </div>

                    </section>

                    <section class="workspace-section">

                        <h3>Personal Notes</h3>

                        <p class="workspace-section-description">
                            Save interview preparation, research and ideas.
                        </p>

                        <div class="workspace-field">

                            <label for="ws_personal_notes">
                                Your notes
                            </label>

                            <textarea id="ws_personal_notes"
                                      name="personal_notes"
                                      maxlength="20000"
                                      placeholder="Write your notes here..."></textarea>

                        </div>

                    </section>

                </div>

            </form>

            <!-- ACTIVITY TIMELINE -->

            <div data-panel="activity" hidden>

                <section class="workspace-section">

                    <h3>Log an Activity</h3>

                    <p class="workspace-section-description">
                        Record important events in your application journey.
                    </p>

                    <form id="workspaceActivityForm">

                        <div class="workspace-grid">

                            <div class="workspace-field">

                                <label for="workspaceActivityType">
                                    Activity type
                                </label>

                                <select id="workspaceActivityType"
                                        name="activity_type">
                                    <option>Note</option>
                                    <option>Follow-up</option>
                                    <option>Email</option>
                                    <option>Phone Call</option>
                                    <option>Recruiter Contact</option>
                                    <option>Interview Update</option>
                                    <option>Other</option>
                                </select>

                            </div>

                            <div class="workspace-field">

                                <label for="workspaceActivityTitle">
                                    Title
                                </label>

                                <input id="workspaceActivityTitle"
                                       name="title"
                                       maxlength="255"
                                       required
                                       placeholder="Activity title">

                            </div>

                            <div class="workspace-field full-width">

                                <label for="workspaceActivityDescription">
                                    Description
                                </label>

                                <textarea id="workspaceActivityDescription"
                                          name="description"
                                          maxlength="10000"
                                          placeholder="What happened?"></textarea>

                            </div>

                            <div class="workspace-field full-width">

                                <button type="submit"
                                        class="workspace-btn workspace-btn-primary"
                                        id="workspaceAddActivity">
                                    + Add Activity
                                </button>

                            </div>

                        </div>

                    </form>

                </section>

                <section class="workspace-section">

                    <h3>Application Journey</h3>

                    <p class="workspace-section-description">
                        Your latest application activities.
                    </p>

                    <div class="workspace-timeline"
                         id="workspaceTimeline"></div>

                </section>

            </div>

        </div>

        <footer class="workspace-footer">

            <span class="workspace-message"
                  id="workspaceMessage"
                  role="status"
                  aria-live="polite">
                Select an application to begin.
            </span>

            <div class="workspace-footer-actions">

                <button type="button"
                        class="workspace-btn workspace-btn-secondary"
                        id="workspaceCancel">
                    Close
                </button>

                <button type="button"
                        class="workspace-btn workspace-btn-primary"
                        id="workspaceSave">
                    Save Changes
                </button>

            </div>

        </footer>

    `;

    document.body.appendChild(dialog);

    const $ = id => document.getElementById(id);

    const selector = $("workspaceApplication");
    const form = $("workspaceForm");
    const activityForm = $("workspaceActivityForm");
    const timeline = $("workspaceTimeline");
    const saveButton = $("workspaceSave");
    const activityButton = $("workspaceAddActivity");

    /* Launch button */

    const launch = document.createElement("button");

    launch.type = "button";
    launch.className = "workspace-launch-btn";
    launch.textContent = "Application Workspace";

    const host =
        document.querySelector(".main-content") ||
        document.querySelector("main") ||
        document.body;

    host.prepend(launch);

    /* Messages and loading state */

    function message(text, type = "") {

        const element = $("workspaceMessage");

        element.textContent = text;
        element.className =
            "workspace-message " + type;
    }

    function updateControls() {

        selector.disabled = busy;

        form.querySelectorAll("input, select, textarea")
            .forEach(element => {
                element.disabled = busy || !currentId;
            });

        activityForm.querySelectorAll("input, select, textarea")
            .forEach(element => {
                element.disabled = busy || !currentId;
            });

        saveButton.disabled = busy || !currentId;
        activityButton.disabled = busy || !currentId;
    }

    function setBusy(value) {

        busy = value;
        updateControls();
    }

    /* Tab navigation */

    function showTab(name) {

        dialog.querySelectorAll(".workspace-tab")
            .forEach(button => {

                const active = button.dataset.tab === name;

                button.classList.toggle("active", active);

                button.setAttribute(
                    "aria-pressed",
                    String(active)
                );

            });

        dialog.querySelectorAll("[data-panel]")
            .forEach(panel => {
                panel.hidden = panel.dataset.panel !== name;
            });

    }

    dialog.querySelectorAll(".workspace-tab")
        .forEach(button => {

            button.addEventListener("click", () => {
                showTab(button.dataset.tab);
            });

        });

    /* Reset workspace */

    function resetWorkspace() {

        currentId = null;
        dirty = false;

        form.reset();
        activityForm.reset();

        timeline.replaceChildren();

        $("workspaceCompanyName").textContent =
            "Application Workspace";

        $("workspaceRole").textContent =
            "Manage your career journey";

        $("workspaceLogo").textContent = "A";

        updateControls();
    }

    /* Load application list */

    async function loadApplications() {

        const data = await api("/applications");

        const applications = Array.isArray(data)
            ? data
            : data.applications;

        if (!Array.isArray(applications)) {
            throw new Error("Invalid application response.");
        }

        selector.replaceChildren();

        const placeholder = document.createElement("option");

        placeholder.value = "";
        placeholder.textContent = "Select application";

        selector.appendChild(placeholder);

        applications.forEach(application => {

            const option = document.createElement("option");

            option.value = String(application.id);

            option.textContent =
                `${application.company} - ${application.role}`;

            selector.appendChild(option);

        });

        if (!applications.length) {
            message("Add an application to use the workspace.");
        }

    }

    /* Activity timeline */

    async function loadActivities(id) {

        const data = await api(
            `/workspace/${id}/activities`
        );

        timeline.replaceChildren();

        if (!data.activities.length) {

            const empty = document.createElement("div");

            empty.className = "workspace-empty";
            empty.textContent = "No activities yet. Start your journey!";

            timeline.appendChild(empty);

            return;
        }

        data.activities.forEach(activity => {

            const card = document.createElement("article");

            card.className = "workspace-activity";

            const type = document.createElement("span");

            type.className = "workspace-activity-type";
            type.textContent = activity.activity_type;

            const title = document.createElement("h4");

            title.textContent = activity.title;

            const time = document.createElement("time");

            const rawDate = activity.created_at || "";

            const normalizedDate =
                rawDate && !/(Z|[+-]\d{2}:\d{2})$/i.test(rawDate)
                    ? rawDate + "Z"
                    : rawDate;

            const date = new Date(normalizedDate);

            time.textContent = Number.isNaN(date.getTime())
                ? ""
                : date.toLocaleString();

            card.append(type, title, time);

            if (activity.description) {

                const description = document.createElement("p");

                description.textContent = activity.description;

                card.appendChild(description);

            }

            timeline.appendChild(card);

        });

    }

    /* Load selected workspace */

    async function loadWorkspace(id) {

        resetWorkspace();

        if (!id) {

            message("Select an application to begin.");

            return;
        }

        setBusy(true);

        message("Loading workspace...");

        try {

            const data = await api(`/workspace/${id}`);

            $("workspaceCompanyName").textContent =
                data.application.company;

            $("workspaceRole").textContent =
                `${data.application.role} - ${data.application.status}`;

            $("workspaceLogo").textContent =
                data.application.company.charAt(0).toUpperCase();

            fields.forEach(field => {

                const element = form.elements.namedItem(field);

                if (element) {

                    element.value =
                        data.workspace[field] ??
                        (field === "priority" ? "Medium" : "");

                }

            });

            currentId = id;
            dirty = false;

            await loadActivities(id);

            message("Workspace ready.", "success");

        } catch (error) {

            message(error.message, "error");

        } finally {

            setBusy(false);

        }

    }

    /* Save workspace */

    async function saveWorkspace() {

        if (!currentId || busy) return;

        const invalid = form.querySelector(":invalid");

        if (invalid) {

            const panel = invalid.closest("[data-panel]");

            if (panel) {
                showTab(panel.dataset.panel);
            }

            invalid.reportValidity();

            return;
        }

        const payload = {};

        fields.forEach(field => {

            const element = form.elements.namedItem(field);

            payload[field] =
                element.value.trim() || null;

        });

        payload.priority = payload.priority || "Medium";

        setBusy(true);

        message("Saving workspace...");

        try {

            await api(`/workspace/${currentId}`, {

                method: "PUT",

                body: JSON.stringify(payload)

            });

            dirty = false;

            message("Workspace saved successfully.", "success");

            try {

                await loadActivities(currentId);

            } catch (error) {

                message(
                    "Workspace saved, but timeline refresh failed.",
                    "error"
                );

            }

        } catch (error) {

            message(error.message, "error");

        } finally {

            setBusy(false);

        }

    }

    /* Add manual activity */

    activityForm.addEventListener("submit", async event => {

        event.preventDefault();

        if (!currentId || busy) return;

        const payload = Object.fromEntries(
            new FormData(activityForm)
        );

        payload.title = payload.title.trim();

        if (!payload.title) {

            message("Activity title is required.", "error");

            return;
        }

        setBusy(true);

        message("Adding activity...");

        try {

            await api(
                `/workspace/${currentId}/activities`,
                {
                    method: "POST",
                    body: JSON.stringify(payload)
                }
            );

            activityForm.reset();

            message("Activity added successfully.", "success");

            try {

                await loadActivities(currentId);

            } catch (error) {

                message(
                    "Activity saved, but timeline refresh failed.",
                    "error"
                );

            }

        } catch (error) {

            message(error.message, "error");

        } finally {

            setBusy(false);

        }

    });

    /* Protect unsaved changes */

    form.addEventListener("input", () => {
        dirty = true;
    });

    selector.addEventListener("change", () => {

        if (busy) return;

        if (
            dirty &&
            !window.confirm("Discard unsaved workspace changes?")
        ) {

            selector.value = currentId || "";

            return;
        }

        loadWorkspace(selector.value);

    });

    /* Open workspace */

    async function openWorkspace() {

        if (dialog.open) return;

        previousFocus = document.activeElement;

        resetWorkspace();

        selector.replaceChildren();

        showTab("overview");

        dialog.showModal();

        setBusy(true);

        message("Loading applications...");

        try {

            await loadApplications();

            if (selector.options.length > 1) {

                selector.selectedIndex = 1;

                await loadWorkspace(selector.value);

            }

        } catch (error) {

            message(error.message, "error");

        } finally {

            setBusy(false);

        }

    }

    /* Close workspace */

    function closeWorkspace() {

        if (busy) return;

        if (
            dirty &&
            !window.confirm("Discard unsaved workspace changes?")
        ) {
            return;
        }

        dialog.close();
    }

    dialog.addEventListener("cancel", event => {

        event.preventDefault();

        closeWorkspace();

    });

    dialog.addEventListener("close", () => {

        resetWorkspace();

        if (previousFocus && previousFocus.isConnected) {
            previousFocus.focus();
        }

    });

    launch.addEventListener("click", openWorkspace);

    $("workspaceClose").addEventListener(
        "click",
        closeWorkspace
    );

    $("workspaceCancel").addEventListener(
        "click",
        closeWorkspace
    );

    saveButton.addEventListener(
        "click",
        saveWorkspace
    );

    form.addEventListener("submit", event => {

        event.preventDefault();

        saveWorkspace();

    });

    updateControls();

    console.info("ApplyTrack Application Workspace initialized.");

});
