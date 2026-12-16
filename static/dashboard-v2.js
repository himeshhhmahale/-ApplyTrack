
"use strict";

/* =========================================
   APPLYTRACK 2.0 — COMMAND PALETTE
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    if (document.getElementById("v2CommandPalette")) {
        return;
    }

    let selectedIndex = 0;
    let filteredCommands = [];
    let previousFocus = null;

    const commands = [];

    /* Discover existing navigation */

    const navigationItems = document.querySelectorAll(
        ".sidebar a, .sidebar button, " +
        ".sidebar .nav-item, .sidebar .menu-item"
    );

    const seen = new Set();

    navigationItems.forEach(item => {

        const label = item.textContent
            .trim()
            .replace(/\s+/g, " ");

        if (
            !label ||
            label.length > 65 ||
            /logout|log out|sign out/i.test(label) ||
            seen.has(label.toLowerCase())
        ) {
            return;
        }

        seen.add(label.toLowerCase());

        commands.push({
            title: label,
            category: "Navigation",
            action: () => item.click()
        });

    });

    /* Create command palette */

    const palette = document.createElement("dialog");

    palette.id = "v2CommandPalette";
    palette.className = "v2-command-palette";
    palette.setAttribute(
        "aria-label",
        "Quick navigation"
    );

    palette.innerHTML = `
        <div class="v2-command-search">
            <span aria-hidden="true">⌕</span>

            <input
                id="v2CommandInput"
                type="search"
                placeholder="Search pages and actions..."
                aria-label="Search commands"
                aria-controls="v2CommandResults"
                autocomplete="off"
            >

            <button
                type="button"
                id="v2CommandClose"
                aria-label="Close command palette"
            >ESC</button>
        </div>

        <div class="v2-command-heading">
            QUICK NAVIGATION
        </div>

        <div
            id="v2CommandResults"
            class="v2-command-results"
        ></div>

        <div class="v2-command-footer">
            <span>↑ ↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Close</span>
        </div>
    `;

    document.body.appendChild(palette);

    const input = document.getElementById(
        "v2CommandInput"
    );

    const results = document.getElementById(
        "v2CommandResults"
    );

    const closeButton = document.getElementById(
        "v2CommandClose"
    );

    /* Create floating search shortcut */

    const trigger = document.createElement("button");

    trigger.type = "button";
    trigger.className = "v2-command-trigger";

    trigger.setAttribute(
        "aria-label",
        "Open quick navigation"
    );

    trigger.innerHTML = `
        <span aria-hidden="true">⌕</span>
        <span>Quick search</span>
        <kbd>Ctrl K</kbd>
    `;

    document.body.appendChild(trigger);

    /* Execute selected command */

    function executeCommand(command) {

        if (!command) return;

        closePalette();

        command.action();

    }

    /* Render filtered commands safely */

    function renderCommands() {

        const query = input.value
            .trim()
            .toLowerCase();

        filteredCommands = commands.filter(command =>
            command.title.toLowerCase().includes(query)
        );

        selectedIndex = 0;

        results.replaceChildren();

        if (!filteredCommands.length) {

            const empty = document.createElement("div");

            empty.className = "v2-command-empty";
            empty.textContent = "No matching commands found.";

            results.appendChild(empty);

            return;

        }

        filteredCommands.forEach((command, index) => {

            const button = document.createElement("button");

            button.type = "button";
            button.className = "v2-command-item";

            const icon = document.createElement("span");

            icon.className = "v2-command-icon";
            icon.textContent = "↗";
            icon.setAttribute("aria-hidden", "true");

            const title = document.createElement("span");

            title.textContent = command.title;

            const category = document.createElement("small");

            category.textContent = command.category;

            button.append(icon, title, category);

            button.addEventListener("click", () => {
                executeCommand(command);
            });

            button.addEventListener("mouseenter", () => {

                selectedIndex = index;

                updateSelection(false);

            });

            results.appendChild(button);

        });

        updateSelection(false);

    }

    /* Keyboard selection */

    function updateSelection(scroll = true) {

        const items = results.querySelectorAll(
            ".v2-command-item"
        );

        items.forEach((item, index) => {

            item.classList.toggle(
                "selected",
                index === selectedIndex
            );

        });

        if (scroll && items[selectedIndex]) {

            items[selectedIndex].scrollIntoView({
                block: "nearest"
            });

        }

    }

    /* Open and close */

    function openPalette() {

        if (palette.open) return;

        previousFocus = document.activeElement;

        input.value = "";

        renderCommands();

        palette.showModal();

        input.focus();

    }

    function closePalette() {

        if (palette.open) {
            palette.close();
        }

    }

    palette.addEventListener("close", () => {

        if (
            previousFocus &&
            previousFocus.isConnected
        ) {
            previousFocus.focus();
        }

    });

    trigger.addEventListener("click", openPalette);

    closeButton.addEventListener("click", closePalette);

    input.addEventListener("input", renderCommands);

    palette.addEventListener("click", event => {

        if (event.target !== palette) return;

        const rect = palette.getBoundingClientRect();

        if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
        ) {
            closePalette();
        }

    });

    /* Global keyboard shortcut */

    document.addEventListener("keydown", event => {

        if (
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === "k"
        ) {

            event.preventDefault();

            if (palette.open) {
                closePalette();
            } else {
                openPalette();
            }

            return;

        }

        if (!palette.open) return;

        if (
            event.key === "ArrowDown" &&
            filteredCommands.length
        ) {

            event.preventDefault();

            selectedIndex =
                (selectedIndex + 1) %
                filteredCommands.length;

            updateSelection();

        }

        if (
            event.key === "ArrowUp" &&
            filteredCommands.length
        ) {

            event.preventDefault();

            selectedIndex =
                (selectedIndex - 1 +
                filteredCommands.length) %
                filteredCommands.length;

            updateSelection();

        }

        if (
            event.key === "Enter" &&
            event.target === input
        ) {

            event.preventDefault();

            executeCommand(
                filteredCommands[selectedIndex]
            );

        }

    });

    console.info(
        "ApplyTrack V2 initialized:",
        commands.length,
        "navigation commands"
    );

});
