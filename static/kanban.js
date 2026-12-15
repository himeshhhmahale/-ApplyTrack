
/* ApplyTrack - Kanban Board Module */

(() => {
    "use strict";

    let currentView = "table";
    let draggedId = null;
    let isMoving = false;

    const boardStatuses = [
        "Applied",
        "Assessment",
        "Interview",
        "Selected",
        "Rejected"
    ];

    const boardColors = {
        Applied: "#2563eb",
        Assessment: "#9333ea",
        Interview: "#d97706",
        Selected: "#16a34a",
        Rejected: "#dc2626"
    };

    function element(tag, className, text) {
        const node = document.createElement(tag);

        if (className) node.className = className;

        if (text !== undefined) {
            node.textContent = text;
        }

        return node;
    }

    function getBoard() {
        return document.getElementById("kanbanBoard");
    }

    // VIEW SWITCHER

    function switchView(view) {
        currentView = view === "board" ? "board" : "table";

        renderKanban();
    }

    function syncView() {
        const board = getBoard();

        const table = document.getElementById(
            "applicationsTableContainer"
        );

        const tableButton = document.getElementById(
            "tableViewButton"
        );

        const boardButton = document.getElementById(
            "kanbanViewButton"
        );

        const hint = document.getElementById("kanbanHint");

        if (!board || !table) return;

        const isBoard = currentView === "board";
        const filtered = getFilteredApplications();

        board.hidden = !isBoard || !applicationsLoaded;

        table.hidden =
            isBoard ||
            !applicationsLoaded ||
            filtered.length === 0;

        if (hint) {
            hint.hidden = !isBoard;
        }

        if (tableButton) {
            tableButton.classList.toggle("active", !isBoard);

            tableButton.setAttribute(
                "aria-pressed",
                String(!isBoard)
            );
        }

        if (boardButton) {
            boardButton.classList.toggle("active", isBoard);

            boardButton.setAttribute(
                "aria-pressed",
                String(isBoard)
            );
        }
    }

    // APPLICATION CARD

    function createKanbanCard(application) {
        const card = element("article", "kanban-card");

        card.draggable = !isMoving;
        card.dataset.applicationId = application.id;

        const header = element("div", "kanban-card-header");

        const avatar = element(
            "div",
            "company-avatar " +
                getAvatarClass(application.company),
            getCompanyInitials(application.company)
        );

        avatar.setAttribute("aria-hidden", "true");

        const details = element("div", "kanban-company-details");

        details.append(
            element(
                "h4",
                "kanban-company-name",
                application.company
            ),
            element(
                "p",
                "kanban-job-role",
                application.role
            )
        );

        header.append(avatar, details);

        const location = element(
            "div",
            "kanban-card-location"
        );

        location.append(
            createIcon("location"),
            element("span", "", application.location || "—")
        );

        const stipend = element(
            "p",
            "kanban-stipend",
            "₹" + Number(
                application.stipend || 0
            ).toLocaleString("en-IN")
        );

        const date = element(
            "p",
            "kanban-date",
            "Applied: " + formatDate(application.applied_date)
        );

        card.append(header, location, stipend, date);

        if (application.notes) {
            const notes = element(
                "p",
                "kanban-notes",
                application.notes
            );

            notes.title = application.notes;

            card.appendChild(notes);
        }

        // MOBILE AND KEYBOARD STATUS CONTROL

        const moveSelect = element(
            "select",
            "kanban-move-select"
        );

        moveSelect.setAttribute(
            "aria-label",
            `Move ${application.company} to another stage`
        );

        boardStatuses.forEach(status => {
            const option = element("option", "", status);

            option.value = status;

            moveSelect.appendChild(option);
        });

        moveSelect.value = application.status;
        moveSelect.disabled = isMoving;

        moveSelect.addEventListener("change", async () => {
            await moveApplication(
                application.id,
                moveSelect.value
            );
        });

        const footer = element(
            "div",
            "kanban-card-footer"
        );

        const editButton = element(
            "button",
            "kanban-edit-button",
            "View details"
        );

        editButton.type = "button";
        editButton.disabled = isMoving;

        editButton.setAttribute(
            "aria-label",
            `View details for ${application.company}`
        );

        editButton.addEventListener("click", () => {
            openEditForm(application);
        });

        const grip = element(
            "span",
            "kanban-drag-handle",
            "⠿"
        );

        grip.title = "Drag to move application";
        grip.setAttribute("aria-hidden", "true");

        footer.append(editButton, grip);

        card.append(moveSelect, footer);

        // DRAG EVENTS

        card.addEventListener("dragstart", event => {
            if (
                isMoving ||
                isSavingApplication ||
                isAddingApplication ||
                !event.dataTransfer
            ) {
                event.preventDefault();
                return;
            }

            draggedId = application.id;

            event.dataTransfer.effectAllowed = "move";

            event.dataTransfer.setData(
                "text/plain",
                String(application.id)
            );

            card.classList.add("is-dragging");
        });

        card.addEventListener("dragend", () => {
            draggedId = null;

            card.classList.remove("is-dragging");

            clearDropHighlights();
        });

        return card;
    }

    // DROP HIGHLIGHTS

    function clearDropHighlights() {
        document.querySelectorAll(
            ".kanban-column"
        ).forEach(column => {
            column.classList.remove("is-drop-target");
        });
    }

    // CREATE STATUS COLUMN

    function createColumn(status, applications) {
        const column = element("section", "kanban-column");

        column.dataset.status = status;

        column.setAttribute(
            "aria-label",
            `${status}: ${applications.length} applications`
        );

        column.style.setProperty(
            "--stage-color",
            boardColors[status]
        );

        const header = element(
            "div",
            "kanban-column-header"
        );

        const heading = element(
            "div",
            "kanban-column-heading"
        );

        const dot = element("span", "kanban-status-dot");

        dot.setAttribute("aria-hidden", "true");

        heading.append(
            dot,
            element("h3", "", status)
        );

        const count = element(
            "span",
            "kanban-column-count",
            applications.length
        );

        header.append(heading, count);

        const cards = element(
            "div",
            "kanban-column-cards"
        );

        if (applications.length === 0) {
            cards.appendChild(
                element(
                    "div",
                    "kanban-empty-column",
                    "No applications in this stage"
                )
            );
        } else {
            applications.forEach(application => {
                cards.appendChild(
                    createKanbanCard(application)
                );
            });
        }

        column.append(header, cards);

        // DROP EVENTS

        column.addEventListener("dragover", event => {
            if (
                draggedId === null ||
                isMoving ||
                !event.dataTransfer
            ) return;

            event.preventDefault();

            event.dataTransfer.dropEffect = "move";

            clearDropHighlights();

            column.classList.add("is-drop-target");
        });

        column.addEventListener("dragleave", event => {
            if (!column.contains(event.relatedTarget)) {
                column.classList.remove("is-drop-target");
            }
        });

        column.addEventListener("drop", async event => {
            event.preventDefault();

            clearDropHighlights();

            if (draggedId === null || isMoving) return;

            const applicationId = draggedId;

            draggedId = null;

            await moveApplication(applicationId, status);
        });

        return column;
    }

    // UPDATE STATUS IN DATABASE

    async function moveApplication(applicationId, newStatus) {
        if (
            isMoving ||
            isAddingApplication ||
            isSavingApplication ||
            !boardStatuses.includes(newStatus)
        ) {
            renderKanban();
            return;
        }

        const application = allApplications.find(
            item => String(item.id) === String(applicationId)
        );

        if (!application) return;

        if (application.status === newStatus) {
            renderKanban();
            return;
        }

        isMoving = true;

        renderKanban();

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
                throw new Error(
                    await getResponseError(
                        response,
                        "Unable to move application."
                    )
                );
            }

            application.status = newStatus;

            const refreshed = await loadApplications(false);

            if (!refreshed) {
                updateDashboard();
                displayApplications();

                alert(
                    "Status saved. Reload the page to refresh your data."
                );
            }

        } catch (error) {
            console.error("Kanban update error:", error);

            alert(
                "Could not confirm the status update. " +
                "Reload the page before trying again."
            );

        } finally {
            isMoving = false;

            renderKanban();
        }
    }

    // RENDER KANBAN BOARD

    function renderKanban() {
        const board = getBoard();

        if (!board) return;

        syncView();

        if (
            currentView !== "board" ||
            !applicationsLoaded
        ) return;

        const applications = getFilteredApplications();

        const fragment = document.createDocumentFragment();

        boardStatuses.forEach(status => {
            const stageApplications = applications.filter(
                application => application.status === status
            );

            fragment.appendChild(
                createColumn(status, stageApplications)
            );
        });

        board.replaceChildren(fragment);

        board.setAttribute(
            "aria-busy",
            String(isMoving)
        );
    }

    // INITIALIZE KANBAN MODULE

    function initializeKanban() {
        if (!getBoard()) return;

        const tableButton = document.getElementById(
            "tableViewButton"
        );

        const boardButton = document.getElementById(
            "kanbanViewButton"
        );

        tableButton?.addEventListener("click", () => {
            switchView("table");
        });

        boardButton?.addEventListener("click", () => {
            switchView("board");
        });

        renderKanban();

        console.log("ApplyTrack Kanban module initialized.");
    }

    // PUBLIC MODULE INTERFACE

    window.ApplyTrackKanban = {
        render: renderKanban,
        switchView: switchView
    };

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeKanban
        );
    } else {
        initializeKanban();
    }

})();