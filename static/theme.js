
/* ========================================
   APPLYTRACK - THEME MANAGER
======================================== */

(function () {
    "use strict";

    const STORAGE_KEY = "applytrack-theme";
    const root = document.documentElement;

    const moonIcon = `
        <svg xmlns="http://www.w3.org/2000/svg"
             width="24" height="24"
             viewBox="0 0 24 24"
             fill="none"
             stroke="currentColor"
             stroke-width="2"
             stroke-linecap="round"
             stroke-linejoin="round"
             aria-hidden="true">
            <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472
                     c.405-.022.617.46.402.803
                     a6.5 6.5 0 0 0 8.268 8.268
                     c.344-.215.825-.004.803.401"/>
        </svg>
    `;

    const sunIcon = `
        <svg xmlns="http://www.w3.org/2000/svg"
             width="24" height="24"
             viewBox="0 0 24 24"
             fill="none"
             stroke="currentColor"
             stroke-width="2"
             stroke-linecap="round"
             stroke-linejoin="round"
             aria-hidden="true">
            <circle cx="12" cy="12" r="4"/>
            <path d="M12 2v2"/>
            <path d="M12 20v2"/>
            <path d="m4.93 4.93 1.42 1.42"/>
            <path d="m17.65 17.65 1.42 1.42"/>
            <path d="M2 12h2"/>
            <path d="M20 12h2"/>
            <path d="m6.35 17.65-1.42 1.42"/>
            <path d="m19.07 4.93-1.42 1.42"/>
        </svg>
    `;

    /* Get Saved Theme */

    function getSavedTheme() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (saved === "dark" || saved === "light") {
                return saved;
            }
        } catch (error) {
            console.warn("Theme preference unavailable.");
        }

        return window.matchMedia(
            "(prefers-color-scheme: dark)"
        ).matches ? "dark" : "light";
    }

    /* Save Theme Preference */

    function saveTheme(theme) {
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch (error) {
            console.warn("Unable to save theme preference.");
        }
    }

    /* Update Theme Button */

    function updateThemeButton(theme) {
        const button = document.getElementById("themeToggle");

        if (!button) return;

        const isDark = theme === "dark";

        button.innerHTML = isDark ? sunIcon : moonIcon;

        button.setAttribute(
            "aria-label",
            isDark ? "Switch to light mode" : "Switch to dark mode"
        );

        button.setAttribute(
            "title",
            isDark ? "Switch to light mode" : "Switch to dark mode"
        );
    }

    /* Update Chart Colors */

    function updateChartTheme(theme) {
        if (typeof Chart === "undefined") return;

        const isDark = theme === "dark";

        const textColor = isDark ? "#94a3b8" : "#64748b";
        const gridColor = isDark ? "#263449" : "#e2e8f0";

        Chart.defaults.color = textColor;
        Chart.defaults.borderColor = gridColor;

        Object.values(Chart.instances || {}).forEach(function (chart) {
            if (!chart || !chart.options) return;

            const scales = chart.options.scales || {};

            Object.values(scales).forEach(function (scale) {
                if (!scale) return;

                if (scale.ticks) {
                    scale.ticks.color = textColor;
                }

                if (scale.grid) {
                    scale.grid.color = gridColor;
                }
            });

            if (chart.options.plugins?.legend?.labels) {
                chart.options.plugins.legend.labels.color = textColor;
            }

            chart.update("none");
        });
    }

    /* Apply Theme */

    function applyTheme(theme, persist = true) {
        const selectedTheme = theme === "dark" ? "dark" : "light";

        root.setAttribute("data-theme", selectedTheme);

        if (persist) {
            saveTheme(selectedTheme);
        }

        updateThemeButton(selectedTheme);
        updateChartTheme(selectedTheme);

        window.dispatchEvent(
            new CustomEvent("applytrack:themechange", {
                detail: { theme: selectedTheme }
            })
        );
    }

    /* Toggle Theme */

    function toggleTheme() {
        const currentTheme = root.getAttribute("data-theme");

        const nextTheme = currentTheme === "dark"
            ? "light"
            : "dark";

        applyTheme(nextTheme);
    }

    /* Apply Saved Theme Immediately */

    root.setAttribute("data-theme", getSavedTheme());

    /* Initialize Theme Manager */

    function initializeTheme() {
        const button = document.getElementById("themeToggle");

        if (button) {
            button.addEventListener("click", toggleTheme);
        }

        applyTheme(getSavedTheme(), false);

        console.log("ApplyTrack Theme Manager initialized.");
    }

    /* Synchronize Theme Across Browser Tabs */

    window.addEventListener("storage", function (event) {
        if (event.key === STORAGE_KEY) {
            applyTheme(getSavedTheme(), false);
        }
    });

    /* Public Theme Manager */

    window.ApplyTrackTheme = {
        toggle: toggleTheme,
        set: applyTheme,
        get: function () {
            return root.getAttribute("data-theme");
        },
        refreshCharts: function () {
            updateChartTheme(root.getAttribute("data-theme"));
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeTheme
        );
    } else {
        initializeTheme();
    }

})();