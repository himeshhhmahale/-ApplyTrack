const $ = id => document.getElementById(id);

const statuses = [
    "Applied", "Assessment", "Interview", "Selected", "Rejected"
];

const statusColors = [
    "#2563eb", "#9333ea", "#d97706", "#16a34a", "#dc2626"
];

let allApplications = [];
let editingApplicationId = null;
let doughnutChart = null;
let barChart = null;
let isAddingApplication = false;
let isSavingApplication = false;
let applicationsLoaded = false;

// HELPER FUNCTIONS

function getStatusClass(status) {
    return "status-" + String(status || "Applied").toLowerCase();
}

function formatDate(value) {
    if (!value) return "—";
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
}

function getScrollBehavior() {
    return window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches ? "auto" : "smooth";
}

function getAnimationDuration() {
    return getScrollBehavior() === "auto" ? 0 : 800;
}

function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;

    return element;
}

// SVG ICONS

function createIcon(name, className = "") {
    const ns = "http://www.w3.org/2000/svg";

    const paths = {
        edit: [
            "M12 20h9",
            "M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z"
        ],
        delete: [
            "M3 6h18",
            "M19 6v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6",
            "M8 6V3h8v3",
            "M10 10v7",
            "M14 10v7"
        ],
        chevron: [
            "m6 9 6 6 6-6"
        ],
        location: [
            "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z",
            "M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
        ]
    };

    const svg = document.createElementNS(ns, "svg");

    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    if (className) {
        svg.setAttribute("class", className);
    }

    (paths[name] || []).forEach(value => {
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", value);
        svg.appendChild(path);
    });

    return svg;
}

// COMPANY AVATARS

function getCompanyInitials(company) {
    const words = String(company || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (!words.length) return "?";

    if (words.length === 1) {
        return Array.from(words[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();
    }

    return (
        Array.from(words[0])[0] +
        Array.from(words[1])[0]
    ).toUpperCase();
}

function getAvatarClass(company) {
    const colors = [
        "avatar-indigo",
        "avatar-blue",
        "avatar-green",
        "avatar-orange",
        "avatar-purple",
        "avatar-pink"
    ];

    let hash = 0;

    for (const character of String(company || "").toLowerCase()) {
        hash = (hash * 31 + character.codePointAt(0)) >>> 0;
    }

    return colors[hash % colors.length];
}

// SIDEBAR NAVIGATION

function initializeNavigation() {
    const sidebar = $("sidebar");
    const menuToggle = $("menuToggle");
    const overlay = $("sidebarOverlay");
    const mainContent = document.querySelector(".main-content");
    const navLinks = document.querySelectorAll(".nav-link");

    const mobileScreen = window.matchMedia("(max-width: 900px)");

    if (!sidebar || !menuToggle || !overlay || !mainContent) {
        return;
    }

    function setActiveLink(target) {
        navLinks.forEach(link => {
            const active = link.getAttribute("href") === target;

            link.classList.toggle("active", active);

            if (active) {
                link.setAttribute("aria-current", "location");
            } else {
                link.removeAttribute("aria-current");
            }
        });
    }

    function openSidebar() {
        if (!mobileScreen.matches) return;

        sidebar.inert = false;
        sidebar.classList.add("open");

        overlay.hidden = false;
        overlay.classList.add("active");

        document.body.classList.add("sidebar-open");

        menuToggle.setAttribute("aria-expanded", "true");

        const activeLink = sidebar.querySelector(".nav-link.active");

        if (activeLink) {
            activeLink.focus({ preventScroll: true });
        }

        mainContent.inert = true;
    }

    function closeSidebar(restoreFocus = false) {
        mainContent.inert = false;

        if (restoreFocus && mobileScreen.matches) {
            menuToggle.focus({ preventScroll: true });
        }

        sidebar.classList.remove("open");

        overlay.classList.remove("active");
        overlay.hidden = true;

        document.body.classList.remove("sidebar-open");

        menuToggle.setAttribute("aria-expanded", "false");

        sidebar.inert = mobileScreen.matches;
    }

    function navigateToSection(target) {
        if (!target) return;

        const section = $(target.replace("#", ""));

        if (!section) return;

        setActiveLink(target);
        closeSidebar();

        section.setAttribute("tabindex", "-1");
        section.focus({ preventScroll: true });

        if (window.location.hash !== target) {
            window.history.pushState(null, "", target);
        }

        section.scrollIntoView({
            behavior: getScrollBehavior(),
            block: "start"
        });
    }

    navLinks.forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            navigateToSection(link.getAttribute("href"));
        });
    });

    document.querySelectorAll(
        ".sidebar-brand, .header-add-btn, #emptyStateAddButton"
    ).forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            navigateToSection(link.getAttribute("href"));
        });
    });

    menuToggle.addEventListener("click", () => {
        if (sidebar.classList.contains("open")) {
            closeSidebar(true);
        } else {
            openSidebar();
        }
    });

    overlay.addEventListener("click", () => {
        closeSidebar(true);
    });

    document.addEventListener("keydown", event => {
        if (!sidebar.classList.contains("open")) return;

        if (event.key === "Escape") {
            event.preventDefault();
            closeSidebar(true);
        }

        if (event.key === "Tab") {
            const elements = Array.from(
                sidebar.querySelectorAll(
                    "a[href], button:not([disabled])"
                )
            );

            const first = elements[0];
            const last = elements[elements.length - 1];

            if (!first || !last) return;

            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (
                !event.shiftKey &&
                document.activeElement === last
            ) {
                event.preventDefault();
                first.focus();
            }
        }
    });

    function updateLayout() {
        const focusInsideSidebar =
            sidebar.contains(document.activeElement);

        menuToggle.hidden = !mobileScreen.matches;

        closeSidebar(
            mobileScreen.matches && focusInsideSidebar
        );
    }

    function syncNavigation() {
        const target =
            window.location.hash || "#dashboardSection";

        const exists = Array.from(navLinks).some(
            link => link.getAttribute("href") === target
        );

        setActiveLink(exists ? target : "#dashboardSection");

        if (sidebar.classList.contains("open")) {
            closeSidebar(true);
        }
    }

    mobileScreen.addEventListener("change", updateLayout);

    window.addEventListener("hashchange", syncNavigation);
    window.addEventListener("popstate", syncNavigation);

    document.body.classList.add("navigation-ready");

    updateLayout();
    syncNavigation();
}

// FORM FEEDBACK

function showFormMessage(id, text, type = "success") {
    const element = $(id);

    if (!element) return;

    element.classList.remove(
        "success", "error", "is-success", "is-error"
    );

    if (text) {
        element.classList.add(
            type === "success" ? "is-success" : "is-error"
        );
    }

    element.textContent = text;
}

function clearFormMessage(id) {
    showFormMessage(id, "");
}

function showFieldError(id, message) {
    const field = $(id);
    const error = $(id + "Error");

    if (!field) return;

    field.classList.add("is-invalid");
    field.setAttribute("aria-invalid", "true");

    if (error) {
        error.textContent = message;
        error.hidden = false;
    }
}

function clearFieldError(id) {
    const field = $(id);
    const error = $(id + "Error");

    if (field) {
        field.classList.remove("is-invalid");
        field.removeAttribute("aria-invalid");
    }

    if (error) {
        error.textContent = "";
        error.hidden = true;
    }
}

// FORM CONFIGURATION

function getFormFields(isEdit = false) {
    return isEdit
        ? {
            company: "editCompany",
            role: "editRole",
            location: "editLocation",
            stipend: "editStipend",
            date: "editAppliedDate",
            notes: "editNotes"
        }
        : {
            company: "company",
            role: "role",
            location: "location",
            stipend: "stipend",
            date: "appliedDate",
            notes: "notes"
        };
}

function clearFormErrors(isEdit = false) {
    Object.values(getFormFields(isEdit)).forEach(clearFieldError);
}

// FORM VALIDATION

function validateApplicationForm(isEdit = false) {
    const fields = getFormFields(isEdit);

    clearFormErrors(isEdit);

    const company = $(fields.company);
    const role = $(fields.role);
    const location = $(fields.location);
    const stipend = $(fields.stipend);
    const date = $(fields.date);

    const invalidFields = [];

    function addError(field, message) {
        showFieldError(field.id, message);
        invalidFields.push(field);
    }

    if (!company.value.trim()) {
        addError(company, "Please enter a company name.");
    }

    if (!role.value.trim()) {
        addError(role, "Please enter a job role.");
    }

    if (!location.value.trim()) {
        addError(location, "Please enter a location.");
    }

    const amount = Number(stipend.value);

    if (stipend.validity.badInput) {
        addError(stipend, "Please enter a valid stipend.");
    } else if (!stipend.value.trim()) {
        addError(stipend, "Please enter a stipend amount.");
    } else if (!(Number.isSafeInteger(amount) && amount <= 2147483647)) {
        addError(stipend, "Please enter a valid whole number.");
    } else if (amount < 0) {
        addError(stipend, "Stipend cannot be negative.");
    }

    if (date.validity.badInput) {
        addError(date, "Please enter a valid date.");
    } else if (!isEdit && !date.value) {
        addError(date, "Please select an applied date.");
    } else if (date.value && !date.validity.valid) {
        addError(date, "Please enter a valid date.");
    }

    if (invalidFields.length > 0) {
        invalidFields[0].focus();
        return false;
    }

    return true;
}

function initializeFormValidation() {
    [false, true].forEach(isEdit => {
        const form = $(isEdit ? "editForm" : "applicationForm");
        const messageId = isEdit ? "editMessage" : "message";

        if (!form) return;

        form.noValidate = true;

        Object.values(getFormFields(isEdit)).forEach(id => {
            const field = $(id);

            if (!field) return;

            ["input", "change"].forEach(eventName => {
                field.addEventListener(eventName, () => {
                    clearFieldError(id);
                    clearFormMessage(messageId);
                });
            });
        });
    });
}

// FORM LOADING STATE

function setFormLoading(isEdit, isLoading) {
    const form = $(isEdit ? "editForm" : "applicationForm");

    const button = $(
        isEdit ? "saveApplicationButton" : "addApplicationButton"
    );

    if (!form || !button) return;

    const buttonText = button.querySelector(".button-text");

    const normalText = isEdit
        ? "Save Changes"
        : "Add Application";

    const loadingText = isEdit
        ? "Saving Changes..."
        : "Adding Application...";

    button.disabled = isLoading;
    button.classList.toggle("is-loading", isLoading);

    if (buttonText) {
        buttonText.textContent = isLoading
            ? loadingText
            : normalText;
    }

    form.setAttribute("aria-busy", String(isLoading));

    form.querySelectorAll("input, textarea").forEach(field => {
        field.readOnly = isLoading;
    });

    if (isEdit && $("cancelEdit")) {
        $("cancelEdit").disabled = isLoading;
    }
}

// API REQUEST HELPERS

function getApplicationParams(isEdit = false) {
    const fields = getFormFields(isEdit);

    const params = new URLSearchParams({
        company: $(fields.company).value.trim(),
        role: $(fields.role).value.trim(),
        location: $(fields.location).value.trim(),
        stipend: String(Number($(fields.stipend).value)),
        notes: $(fields.notes).value.trim()
    });

    const date = $(fields.date).value;

    if (date) {
        params.set("applied_date", date);
    }

    return params;
}

async function getResponseError(response, fallback) {
    try {
        const data = await response.json();

        if (typeof data.detail === "string") {
            return data.detail;
        }

        if (Array.isArray(data.detail)) {
            return data.detail.map(
                item => item.msg || "Invalid input"
            ).join(". ");
        }
    } catch (error) {
        // Use fallback message.
    }

    return fallback;
}

// LOAD APPLICATIONS

async function loadApplications(showAlert = true) {
    try {
        const response = await fetch("/applications");

        if (!response.ok) {
            throw new Error("Could not load applications.");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error("Invalid application data.");
        }

        allApplications = data;
        applicationsLoaded = true;

        if ($("emptyMessage")) {
            $("emptyMessage").textContent = "";
        }

        updateDashboard();
        displayApplications();

        return true;

    } catch (error) {
        console.error("Load applications error:", error);

        if ($("emptyMessage")) {
            $("emptyMessage").textContent =
                "Could not refresh applications. Please reload the page.";
        }

        if (showAlert) {
            alert("Could not load applications. Please reload the page.");
        }

        return false;
    }
}

// DASHBOARD STATISTICS

function updateDashboard() {
    const count = {};

    statuses.forEach(status => {
        count[status] = 0;
    });

    allApplications.forEach(application => {
        if (Object.hasOwn(count, application.status)) {
            count[application.status]++;
        }
    });

    const statistics = {
        totalCount: allApplications.length,
        interviewCount: count.Interview,
        selectedCount: count.Selected,
        rejectedCount: count.Rejected
    };

    Object.entries(statistics).forEach(([id, value]) => {
        if ($(id)) {
            $(id).textContent = value;
        }
    });

    updateStatusOverview(count);
    updateRecentApplications();
    updateChartLegend(count);
    updateDoughnutChart(count);
    updateBarChart(count);
    updateSelectionRate(count);
}

// APPLICATION STATUS OVERVIEW

function updateStatusOverview(count) {
    const overview = $("statusOverview");

    if (!overview) return;

    overview.replaceChildren();

    statuses.forEach(status => {
        const card = createElement(
            "div",
            "status-card " + getStatusClass(status)
        );

        card.append(
            createElement("p", "", status),
            createElement("h3", "", count[status])
        );

        overview.appendChild(card);
    });
}

// RECENT APPLICATIONS

function updateRecentApplications() {
    const recent = $("recentApplications");

    if (!recent) return;

    recent.replaceChildren();

    const latest = [...allApplications]
        .sort((a, b) => b.id - a.id)
        .slice(0, 5);

    if (latest.length === 0) {
        recent.textContent = "No applications added yet.";
        return;
    }

    latest.forEach(application => {
        const item = createElement("div", "recent-item");
        const details = createElement("div");

        details.append(
            createElement("strong", "", application.company),
            createElement("p", "", application.role)
        );

        const status = createElement(
            "span",
            "recent-status " + getStatusClass(application.status),
            application.status
        );

        item.append(details, status);
        recent.appendChild(item);
    });
}

// DOUGHNUT CENTER PLUGIN

const doughnutCenterPlugin = {
    id: "doughnutCenter",

    afterDraw(chart, args, options) {
        const arc = chart.getDatasetMeta(0).data[0];

        if (!arc || !arc.innerRadius) return;

        const ctx = chart.ctx;
        const radius = arc.innerRadius;

        const fontSize = Math.max(
            10, Math.min(36, radius * 0.55)
        );

        const labelSize = Math.max(
            9, Math.min(12, radius * 0.20)
        );

        ctx.save();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
        ctx.fillStyle = "#182235";

        ctx.fillText(
            String(options.total ?? 0),
            arc.x,
            arc.y - labelSize * 0.65,
            radius * 1.7
        );

        ctx.font = `400 ${labelSize}px Inter, Arial, sans-serif`;
        ctx.fillStyle = "#64748b";

        ctx.fillText(
            "Applications",
            arc.x,
            arc.y + fontSize * 0.55,
            radius * 1.7
        );

        ctx.restore();
    }
};

// BAR CHART VALUE LABELS

const barValueLabelsPlugin = {
    id: "barValueLabels",

    afterDatasetsDraw(chart) {
        const ctx = chart.ctx;
        const dataset = chart.data.datasets[0];
        const meta = chart.getDatasetMeta(0);

        ctx.save();

        ctx.font = "600 12px Inter, Arial, sans-serif";
        ctx.fillStyle = "#182235";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";

        meta.data.forEach((bar, index) => {
            const value = dataset.data[index];

            if (!Number.isFinite(value)) return;

            const position = bar.tooltipPosition();

            ctx.fillText(
                String(value),
                position.x,
                Math.max(chart.chartArea.top + 12, position.y - 7)
            );
        });

        ctx.restore();
    }
};

// CUSTOM CHART LEGEND

function updateChartLegend(count) {
    const legend = $("statusChartLegend");

    if (!legend) return;

    legend.replaceChildren();

    statuses.forEach(status => {
        const item = createElement("div", "legend-item");
        const label = createElement("div", "legend-label");

        const dot = createElement(
            "span",
            "legend-dot " + status.toLowerCase()
        );

        dot.setAttribute("aria-hidden", "true");

        const name = createElement(
            "span", "legend-name", status
        );

        const value = createElement(
            "span", "legend-value", count[status]
        );

        label.append(dot, name);
        item.append(label, value);

        legend.appendChild(item);
    });

    legend.hidden = false;
}

// DOUGHNUT CHART

function updateDoughnutChart(count) {
    const canvas = $("statusDoughnutChart");

    if (!canvas) return;

    const values = statuses.map(status => count[status]);

    const total = values.reduce(
        (sum, value) => sum + value, 0
    );

    const hasApplications = total > 0;

    const labels = hasApplications
        ? [...statuses]
        : ["No Applications"];

    const data = hasApplications ? values : [1];

    const colors = hasApplications
        ? [...statusColors]
        : ["#e2e8f0"];

    canvas.setAttribute(
        "aria-label",
        statuses.map(
            status => `${status}: ${count[status]}`
        ).join(", ")
    );

    if (typeof Chart === "undefined") {
        console.warn("Chart.js is unavailable.");
        return;
    }

    try {
        if (doughnutChart) {
            doughnutChart.data.labels = labels;

            const dataset = doughnutChart.data.datasets[0];

            dataset.data = data;
            dataset.backgroundColor = colors;
            dataset.borderWidth = hasApplications ? 3 : 0;
            dataset.hoverOffset = hasApplications ? 6 : 0;

            doughnutChart.options.plugins.doughnutCenter.total = total;

            doughnutChart.options.plugins.tooltip.enabled =
                hasApplications;

            doughnutChart.options.animation.duration =
                getAnimationDuration();

            doughnutChart.update();
            return;
        }

        doughnutChart = new Chart(canvas, {
            type: "doughnut",

            plugins: [doughnutCenterPlugin],

            data: {
                labels,
                datasets: [{
                    label: "Applications",
                    data,
                    backgroundColor: colors,
                    borderColor: "#ffffff",
                    borderWidth: hasApplications ? 3 : 0,
                    hoverOffset: hasApplications ? 6 : 0
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "72%",

                layout: {
                    padding: 10
                },

                animation: {
                    duration: getAnimationDuration()
                },

                plugins: {
                    legend: {
                        display: false
                    },

                    doughnutCenter: {
                        total
                    },

                    tooltip: {
                        enabled: hasApplications,
                        backgroundColor: "#182235",
                        titleColor: "#ffffff",
                        bodyColor: "#ffffff",
                        padding: 12,
                        cornerRadius: 8,

                        callbacks: {
                            label(context) {
                                const value = context.raw;

                                const sum = context.dataset.data.reduce(
                                    (a, b) => a + b, 0
                                );

                                const percentage = sum > 0
                                    ? (value / sum * 100).toFixed(1)
                                    : "0.0";

                                return `${context.label}: ${value} (${percentage}%)`;
                            }
                        }
                    }
                }
            }
        });

    } catch (error) {
        console.error("Doughnut chart error:", error);
    }
}

// BAR CHART

function updateBarChart(count) {
    const canvas = $("statusBarChart");

    if (!canvas) return;

    const data = statuses.map(status => count[status]);

    canvas.setAttribute(
        "aria-label",
        statuses.map(
            status => `${status}: ${count[status]}`
        ).join(", ")
    );

    if (typeof Chart === "undefined") return;

    try {
        if (barChart) {
            barChart.data.datasets[0].data = data;

            barChart.options.animation.duration =
                getAnimationDuration();

            barChart.update();
            return;
        }

        barChart = new Chart(canvas, {
            type: "bar",

            plugins: [barValueLabelsPlugin],

            data: {
                labels: [...statuses],

                datasets: [{
                    label: "Applications",
                    data,
                    backgroundColor: [...statusColors],
                    borderRadius: 8,
                    borderSkipped: false,
                    maxBarThickness: 44,
                    categoryPercentage: 0.75,
                    barPercentage: 0.8
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                layout: {
                    padding: {
                        top: 18,
                        left: 4,
                        right: 4
                    }
                },

                animation: {
                    duration: getAnimationDuration()
                },

                scales: {
                    y: {
                        beginAtZero: true,
                        suggestedMax: 1,
                        grace: "20%",

                        border: {
                            display: false,
                            dash: [4, 4]
                        },

                        ticks: {
                            precision: 0,
                            color: "#64748b",
                            padding: 8,

                            font: {
                                family: "Inter, Arial, sans-serif",
                                size: 11
                            }
                        },

                        grid: {
                            color: "#e2e8f0",
                            drawTicks: false
                        }
                    },

                    x: {
                        border: {
                            display: false
                        },

                        grid: {
                            display: false
                        },

                        ticks: {
                            color: "#64748b",
                            autoSkip: false,
                            padding: 8,
                            maxRotation: 45,
                            minRotation: 0,

                            font: {
                                family: "Inter, Arial, sans-serif",
                                size: 11
                            },

                            callback(value) {
                                const label =
                                    this.getLabelForValue(value);

                                const shortLabels = {
                                    Applied: "App",
                                    Assessment: "Ass",
                                    Interview: "Int",
                                    Selected: "Sel",
                                    Rejected: "Rej"
                                };

                                return this.chart.width < 350
                                    ? shortLabels[label] || label
                                    : label;
                            }
                        }
                    }
                },

                plugins: {
                    legend: {
                        display: false
                    },

                    tooltip: {
                        backgroundColor: "#182235",
                        titleColor: "#ffffff",
                        bodyColor: "#ffffff",
                        padding: 12,
                        cornerRadius: 8,

                        callbacks: {
                            label(context) {
                                const value = context.raw;

                                return `${value} ${
                                    value === 1
                                        ? "application"
                                        : "applications"
                                }`;
                            }
                        }
                    }
                }
            }
        });

    } catch (error) {
        console.error("Bar chart error:", error);
    }
}

// SELECTION RATE

function updateSelectionRate(count) {
    const total = allApplications.length;
    const selected = count.Selected;

    const rate = total > 0
        ? selected / total * 100
        : 0;

    const formattedRate = Number(rate.toFixed(1));

    if ($("selectionRate")) {
        $("selectionRate").textContent = `${formattedRate}%`;
    }

    if ($("selectionProgressFill")) {
        $("selectionProgressFill").style.width = `${rate}%`;
    }

    if ($("selectionProgress")) {
        $("selectionProgress").setAttribute(
            "aria-valuenow",
            String(formattedRate)
        );
    }

    if ($("selectionRateText")) {
        $("selectionRateText").textContent =
            `${selected} out of ${total} applications selected`;
    }
}

// SEARCH, FILTER AND SORT

function getFilteredApplications() {
    const search = ($("searchInput")?.value || "")
        .toLowerCase()
        .trim();

    const status = $("statusFilter")?.value || "All";
    const sort = $("sortFilter")?.value || "newest";

    const filtered = allApplications.filter(application => {
        const company = String(
            application.company || ""
        ).toLowerCase();

        const role = String(
            application.role || ""
        ).toLowerCase();

        const matchesSearch =
            company.includes(search) ||
            role.includes(search);

        const matchesStatus =
            status === "All" ||
            application.status === status;

        return matchesSearch && matchesStatus;
    });

    switch (sort) {
        case "companyAZ":
            filtered.sort((a, b) =>
                a.company.localeCompare(
                    b.company,
                    undefined,
                    { sensitivity: "base" }
                )
            );
            break;

        case "companyZA":
            filtered.sort((a, b) =>
                b.company.localeCompare(
                    a.company,
                    undefined,
                    { sensitivity: "base" }
                )
            );
            break;

        case "stipendHigh":
            filtered.sort((a, b) => b.stipend - a.stipend);
            break;

        case "stipendLow":
            filtered.sort((a, b) => a.stipend - b.stipend);
            break;

        default:
            filtered.sort((a, b) => b.id - a.id);
            break;
    }

    return filtered;
}

// TABLE STATES AND RESULTS COUNT

function updateTableState(filteredCount) {
    const total = allApplications.length;

    const hasSearch = Boolean($("searchInput")?.value);

    const hasFilters =
        hasSearch ||
        ($("statusFilter")?.value || "All") !== "All" ||
        ($("sortFilter")?.value || "newest") !== "newest";

    if ($("clearSearchButton")) {
        $("clearSearchButton").hidden = !hasSearch;
    }

    if ($("resetFiltersButton")) {
        $("resetFiltersButton").hidden = !hasFilters;
    }

    if (!applicationsLoaded) return;

    if ($("applicationsTableContainer")) {
        $("applicationsTableContainer").hidden =
            filteredCount === 0;
    }

    if ($("noApplicationsState")) {
        $("noApplicationsState").hidden = total !== 0;
    }

    if ($("noResultsState")) {
        $("noResultsState").hidden =
            total === 0 || filteredCount !== 0;
    }

    if ($("applicationsTableFooter")) {
        $("applicationsTableFooter").hidden = false;
    }

    if ($("applicationResultsCount")) {
        $("applicationResultsCount").textContent =
            `Showing ${filteredCount} of ${total} applications`;
    }

    if ($("emptyMessage")) {
        $("emptyMessage").textContent = "";
    }
}

// CLEAR SEARCH AND RESET FILTERS

function clearSearch() {
    if ($("searchInput")) {
        $("searchInput").value = "";
    }

    displayApplications();
    $("searchInput")?.focus();
}

function resetFilters() {
    if ($("searchInput")) {
        $("searchInput").value = "";
    }

    if ($("statusFilter")) {
        $("statusFilter").value = "All";
    }

    if ($("sortFilter")) {
        $("sortFilter").value = "newest";
    }

    displayApplications();
    $("searchInput")?.focus();
}

// MODERN TABLE HEADER

function initializeTableHeader() {
    const table = $("applicationsTable");

    if (!table) return;

    const header = table.querySelector("thead tr");

    if (!header) return;

    const companyHeader =
        header.querySelector(".company-column") ||
        header.cells[0];

    const roleHeader =
        header.querySelector(".role-column") ||
        Array.from(header.cells).find(
            cell => cell.textContent.trim().toLowerCase() === "role"
        );

    if (companyHeader) {
        companyHeader.textContent = "Company / Role";
        companyHeader.classList.add("company-column");
    }

    if (roleHeader && roleHeader !== companyHeader) {
        roleHeader.remove();
    }
}

// COMPANY AND ROLE CELL

function createCompanyCell(application) {
    const cell = createElement("td", "company-cell");

    const info = createElement("div", "company-info");

    const avatar = createElement(
        "div",
        "company-avatar " + getAvatarClass(application.company),
        getCompanyInitials(application.company)
    );

    avatar.setAttribute("aria-hidden", "true");

    const details = createElement("div", "company-details");

    const companyName = createElement(
        "span",
        "company-name",
        application.company || "—"
    );

    const companyRole = createElement(
        "span",
        "company-role",
        application.role || "—"
    );

    companyName.title = application.company || "";
    companyRole.title = application.role || "";

    details.append(companyName, companyRole);

    info.append(avatar, details);

    cell.appendChild(info);

    return cell;
}

// LOCATION CELL

function createLocationCell(application) {
    const cell = createElement("td", "location-cell");

    const info = createElement("div", "location-info");

    info.append(
        createIcon("location"),
        createElement(
            "span", "", application.location || "—"
        )
    );

    cell.appendChild(info);

    return cell;
}

// STATUS DROPDOWN CELL

function createStatusCell(application) {
    const cell = createElement("td", "status-cell");

    const wrapper = createElement(
        "div",
        "status-select-wrapper"
    );

    const indicator = createElement(
        "span",
        "status-indicator"
    );

    indicator.setAttribute("aria-hidden", "true");

    const statusSelect = createElement(
        "select",
        "status-select " + getStatusClass(application.status)
    );

    statusSelect.setAttribute(
        "aria-label",
        `Application status for ${application.company}`
    );

    statuses.forEach(status => {
        const option = createElement("option", "", status);

        option.value = status;

        statusSelect.appendChild(option);
    });

    statusSelect.value = application.status;

    statusSelect.addEventListener("change", async () => {
        await updateApplicationStatus(
            application,
            statusSelect
        );
    });

    const chevron = createIcon(
        "chevron",
        "status-chevron"
    );

    wrapper.append(
        indicator,
        statusSelect,
        chevron
    );

    cell.appendChild(wrapper);

    return cell;
}

// EDIT AND DELETE ACTIONS

function createActionsCell(application) {
    const cell = createElement("td", "actions-cell");

    const wrapper = createElement("div", "table-actions");

    const editButton = createElement(
        "button",
        "edit-btn icon-action-btn"
    );

    editButton.type = "button";
    editButton.title = "Edit application";

    editButton.setAttribute(
        "aria-label",
        `Edit application for ${application.company}`
    );

    editButton.appendChild(createIcon("edit"));

    editButton.addEventListener("click", () => {
        openEditForm(application);
    });

    const deleteButton = createElement(
        "button",
        "delete-btn icon-action-btn"
    );

    deleteButton.type = "button";
    deleteButton.title = "Delete application";

    deleteButton.setAttribute(
        "aria-label",
        `Delete application for ${application.company}`
    );

    deleteButton.appendChild(createIcon("delete"));

    deleteButton.addEventListener("click", async () => {
        await deleteApplication(application, deleteButton);
    });

    wrapper.append(editButton, deleteButton);

    cell.appendChild(wrapper);

    return cell;
}

// DISPLAY APPLICATIONS

function displayApplications() {
    const list = $("applicationList");

    if (!list) return;

    initializeTableHeader();

    const filtered = getFilteredApplications();

    const fragment = document.createDocumentFragment();

    filtered.forEach(application => {
        const row = createElement("tr");

        const companyCell = createCompanyCell(application);

        const locationCell = createLocationCell(application);

        const stipendCell = createElement(
            "td",
            "stipend-cell",
            "₹" + Number(application.stipend).toLocaleString("en-IN")
        );

        const dateCell = createElement(
            "td",
            "date-cell",
            formatDate(application.applied_date)
        );

        const notesCell = createElement(
            "td",
            "notes-cell",
            String(application.notes || "").trim() || "—"
        );

        notesCell.title = application.notes || "";

        const statusCell = createStatusCell(application);

        const actionsCell = createActionsCell(application);

        row.append(
            companyCell,
            locationCell,
            stipendCell,
            dateCell,
            notesCell,
            statusCell,
            actionsCell
        );

        fragment.appendChild(row);
    });

    list.replaceChildren(fragment);

    updateTableState(filtered.length);

    // Synchronize Kanban board
    if (window.ApplyTrackKanban) {
        window.ApplyTrackKanban.render();
    }
}

// UPDATE APPLICATION STATUS

async function updateApplicationStatus(application, select) {
    const previousStatus = application.status;
    const newStatus = select.value;

    if (!statuses.includes(newStatus)) {
        select.value = previousStatus;
        return;
    }

    select.disabled = true;

    try {
        const params = new URLSearchParams({
            new_status: newStatus
        });

        const response = await fetch(
            `/applications/${application.id}`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(
                    Object.fromEntries(params)
                )
            }
        );

        if (!response.ok) {
            throw new Error("Could not update status.");
        }

        application.status = newStatus;

        select.className =
            "status-select " + getStatusClass(newStatus);

        const refreshed = await loadApplications(false);

        if (!refreshed) {
            updateDashboard();
            displayApplications();

            alert("Status updated. Please reload the page.");
        }

    } catch (error) {
        select.value = previousStatus;

        select.className =
            "status-select " + getStatusClass(previousStatus);

        console.error("Status update error:", error);

        alert(
            "Could not confirm the status update. " +
            "Reload the page before trying again."
        );

    } finally {
        select.disabled = false;
    }
}

// DELETE APPLICATION

async function deleteApplication(application, button) {
    if (
        isSavingApplication &&
        editingApplicationId === application.id
    ) {
        return;
    }

    if (!confirm("Delete this application?")) return;

    button.disabled = true;

    try {
        const response = await fetch(
            `/applications/${application.id}`,
            { method: "DELETE" }
        );

        if (!response.ok) {
            throw new Error("Could not delete application.");
        }

        if (editingApplicationId === application.id) {
            closeEditForm();
        }

        allApplications = allApplications.filter(
            item => item.id !== application.id
        );

        const refreshed = await loadApplications(false);

        if (!refreshed) {
            updateDashboard();
            displayApplications();

            alert("Application deleted. Please reload the page.");
        }

    } catch (error) {
        console.error("Delete application error:", error);

        alert(
            "Could not confirm deletion. " +
            "Reload the page before trying again."
        );

    } finally {
        button.disabled = false;
    }
}

// OPEN EDIT FORM

function openEditForm(application) {
    if (isSavingApplication) return;

    editingApplicationId = application.id;

    clearFormErrors(true);
    clearFormMessage("editMessage");

    $("editCompany").value = application.company;
    $("editRole").value = application.role;
    $("editLocation").value = application.location;
    $("editStipend").value = application.stipend;
    $("editAppliedDate").value = application.applied_date || "";
    $("editNotes").value = application.notes || "";

    const panel = $("editPanel");

    panel.style.display = "block";

    $("editCompany").focus({
        preventScroll: true
    });

    panel.scrollIntoView({
        behavior: getScrollBehavior(),
        block: "start"
    });
}

// CLOSE EDIT FORM

function closeEditForm() {
    editingApplicationId = null;

    $("editForm")?.reset();

    clearFormErrors(true);
    clearFormMessage("editMessage");

    if ($("editPanel")) {
        $("editPanel").style.display = "none";
    }
}

// ADD APPLICATION

async function addApplication(event) {
    event.preventDefault();

    if (isAddingApplication) return;

    clearFormMessage("message");

    if (!validateApplicationForm(false)) {
        showFormMessage(
            "message",
            "Please complete all required fields correctly.",
            "error"
        );

        return;
    }

    const params = getApplicationParams(false);

    isAddingApplication = true;

    setFormLoading(false, true);

    try {
        const response = await fetch(
            `/applications`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(
                    {
                        ...Object.fromEntries(params),
                        stipend: Number(params.get("stipend"))
                    }
                )
            }
        );

        if (!response.ok) {
            const message = await getResponseError(
                response,
                "Could not add application."
            );

            showFormMessage("message", message, "error");

            return;
        }

        $("applicationForm").reset();

        clearFormErrors(false);

        showFormMessage(
            "message",
            "Application added successfully!"
        );

        const refreshed = await loadApplications(false);

        if (!refreshed) {
            showFormMessage(
                "message",
                "Application saved. Please reload your dashboard."
            );
        }

    } catch (error) {
        console.error("Add application error:", error);

        showFormMessage(
            "message",
            "Could not confirm whether the application was saved. " +
            "Reload the page before retrying.",
            "error"
        );

    } finally {
        isAddingApplication = false;

        setFormLoading(false, false);
    }
}

// SAVE EDITED APPLICATION

async function saveEditedApplication(event) {
    event.preventDefault();

    if (
        editingApplicationId === null ||
        isSavingApplication
    ) {
        return;
    }

    clearFormMessage("editMessage");

    if (!validateApplicationForm(true)) {
        showFormMessage(
            "editMessage",
            "Please correct the highlighted fields.",
            "error"
        );

        return;
    }

    const applicationId = editingApplicationId;

    const params = getApplicationParams(true);

    isSavingApplication = true;

    setFormLoading(true, true);

    try {
        const response = await fetch(
            `/applications/${applicationId}/details`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(
                    {
                        ...Object.fromEntries(params),
                        stipend: Number(params.get("stipend"))
                    }
                )
            }
        );

        if (!response.ok) {
            const message = await getResponseError(
                response,
                "Could not update application."
            );

            showFormMessage(
                "editMessage",
                message,
                "error"
            );

            return;
        }

        clearFormErrors(true);

        showFormMessage(
            "editMessage",
            "Application updated successfully!"
        );

        const refreshed = await loadApplications(false);

        if (!refreshed) {
            showFormMessage(
                "editMessage",
                "Changes saved. Please reload your dashboard."
            );
        }

    } catch (error) {
        console.error("Edit application error:", error);

        showFormMessage(
            "editMessage",
            "Could not confirm whether changes were saved. " +
            "Reload the page before retrying.",
            "error"
        );

    } finally {
        isSavingApplication = false;

        setFormLoading(true, false);
    }
}

// EXPORT CSV

function exportApplications() {
    if (allApplications.length === 0) {
        alert("There are no applications to export.");
        return;
    }

    const headers = [
        "Company",
        "Job Role",
        "Location",
        "Stipend",
        "Applied Date",
        "Notes",
        "Status"
    ];

    const rows = allApplications.map(application => [
        application.company,
        application.role,
        application.location,
        application.stipend,
        application.applied_date || "",
        application.notes || "",
        application.status
    ]);

    function escapeCSV(value) {
        let text = String(value ?? "");

        if (/^[\s]*[=+\-@]|^[\t\r\n]/.test(text)) {
            text = "'" + text;
        }

        return '"' + text.replace(/"/g, '""') + '"';
    }

    const content = [
        headers.map(escapeCSV).join(","),
        ...rows.map(row => row.map(escapeCSV).join(","))
    ].join("\r\n");

    const blob = new Blob(
        ["\uFEFF" + content],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = "ApplyTrack_Applications.csv";

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// INITIALIZE EVENT LISTENERS

function initializeEvents() {
    $("searchInput")?.addEventListener(
        "input",
        displayApplications
    );

    $("searchInput")?.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            event.preventDefault();
            clearSearch();
        }
    });

    $("statusFilter")?.addEventListener(
        "change",
        displayApplications
    );

    $("sortFilter")?.addEventListener(
        "change",
        displayApplications
    );

    $("clearSearchButton")?.addEventListener(
        "click",
        clearSearch
    );

    $("resetFiltersButton")?.addEventListener(
        "click",
        resetFilters
    );

    $("clearFiltersButton")?.addEventListener(
        "click",
        resetFilters
    );

    $("exportButton")?.addEventListener(
        "click",
        exportApplications
    );

    $("applicationForm")?.addEventListener(
        "submit",
        addApplication
    );

    $("editForm")?.addEventListener(
        "submit",
        saveEditedApplication
    );

    $("cancelEdit")?.addEventListener("click", () => {
        if (isSavingApplication) return;

        closeEditForm();

        const section = $("applicationsSection");

        if (section) {
            section.setAttribute("tabindex", "-1");

            section.focus({
                preventScroll: true
            });

            section.scrollIntoView({
                behavior: getScrollBehavior(),
                block: "start"
            });
        }
    });
}

// INITIALIZE APPLYTRACK

function initializeApplyTrack() {
    console.log("ApplyTrack initializing...");

    try {
        initializeNavigation();
    } catch (error) {
        console.error("Navigation error:", error);
    }

    try {
        initializeFormValidation();
    } catch (error) {
        console.error("Form initialization error:", error);
    }

    try {
        initializeEvents();
    } catch (error) {
        console.error("Event initialization error:", error);
    }

    try {
        initializeTableHeader();
    } catch (error) {
        console.error("Table header error:", error);
    }

    loadApplications();
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeApplyTrack
    );
} else {
    initializeApplyTrack();
}