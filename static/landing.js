
"use strict";

/* =========================================
   APPLYTRACK 2.0 — LANDING PAGE
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const navbar = document.querySelector(".navbar");
    const menuToggle = document.getElementById("menuToggle");
    const navLinks = document.getElementById("navLinks");
    const currentYear = document.getElementById("currentYear");

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    );

    /* =========================================
       DYNAMIC COPYRIGHT YEAR
    ========================================= */

    if (currentYear) {
        currentYear.textContent = new Date().getFullYear();
    }

    /* =========================================
       RESPONSIVE MOBILE NAVIGATION
    ========================================= */

    if (menuToggle && navLinks) {

        function setMenu(open, restoreFocus = false) {

            navLinks.classList.toggle("open", open);

            menuToggle.setAttribute(
                "aria-expanded",
                String(open)
            );

            menuToggle.setAttribute(
                "aria-label",
                open ? "Close navigation" : "Open navigation"
            );

            menuToggle.textContent = open ? "✕" : "☰";

            if (restoreFocus) {
                menuToggle.focus();
            }
        }

        menuToggle.addEventListener("click", () => {

            const isOpen =
                menuToggle.getAttribute("aria-expanded") === "true";

            setMenu(!isOpen);

        });

        navLinks.querySelectorAll("a").forEach(link => {

            link.addEventListener("click", () => {
                setMenu(false);
            });

        });

        document.addEventListener("click", event => {

            if (
                !navLinks.contains(event.target) &&
                !menuToggle.contains(event.target)
            ) {
                setMenu(false);
            }

        });

        document.addEventListener("keydown", event => {

            if (
                event.key === "Escape" &&
                menuToggle.getAttribute("aria-expanded") === "true"
            ) {
                setMenu(false, true);
            }

        });

        const desktopMedia = window.matchMedia(
            "(min-width: 761px)"
        );

        desktopMedia.addEventListener("change", event => {

            if (event.matches) {
                setMenu(false);
            }

        });

    }

    /* =========================================
       NAVIGATION SCROLL EFFECT
    ========================================= */

    let scrollScheduled = false;

    function updateNavbar() {

        if (navbar) {

            navbar.style.boxShadow =
                window.scrollY > 20
                    ? "0 8px 30px rgba(0, 0, 0, 0.25)"
                    : "none";

        }

        scrollScheduled = false;

    }

    window.addEventListener("scroll", () => {

        if (!scrollScheduled) {

            scrollScheduled = true;

            window.requestAnimationFrame(updateNavbar);

        }

    }, { passive: true });

    updateNavbar();

    /* =========================================
       SCROLL REVEAL ANIMATIONS
    ========================================= */

    const revealElements = document.querySelectorAll(
        ".feature-card, " +
        ".workflow-card, " +
        ".section-heading, " +
        ".intelligence-content, " +
        ".intelligence-visual, " +
        ".cta-card"
    );

    if (
        "IntersectionObserver" in window &&
        !reducedMotion.matches
    ) {

        const revealObserver = new IntersectionObserver(
            (entries, observer) => {

                entries.forEach(entry => {

                    if (entry.isIntersecting) {

                        entry.target.classList.remove(
                            "reveal-pending"
                        );

                        entry.target.classList.add(
                            "reveal-visible"
                        );

                        observer.unobserve(entry.target);

                    }

                });

            },
            {
                threshold: 0.08,
                rootMargin: "0px 0px 20px 0px"
            }
        );

        revealElements.forEach(element => {

            const rect = element.getBoundingClientRect();

            if (rect.top >= window.innerHeight) {

                element.classList.add(
                    "reveal",
                    "reveal-pending"
                );

                revealObserver.observe(element);

            }

        });

        reducedMotion.addEventListener("change", event => {

            if (event.matches) {

                revealObserver.disconnect();

                revealElements.forEach(element => {

                    element.classList.remove("reveal-pending");
                    element.classList.add("reveal-visible");

                });

            }

        });

    }

    /* =========================================
       ACTIVE SECTION NAVIGATION
    ========================================= */

    const sectionLinks = document.querySelectorAll(
        '.nav-links a[href^="#"]'
    );

    const sections = Array.from(sectionLinks)
        .map(link => {

            const id = link.getAttribute("href").slice(1);

            return document.getElementById(id);

        })
        .filter(Boolean);

    if ("IntersectionObserver" in window) {

        const sectionObserver = new IntersectionObserver(
            entries => {

                entries.forEach(entry => {

                    if (entry.isIntersecting) {

                        sectionLinks.forEach(link => {

                            const active =
                                link.getAttribute("href") ===
                                "#" + entry.target.id;

                            if (active) {

                                link.setAttribute(
                                    "aria-current",
                                    "location"
                                );

                                link.style.color = "#c4b5fd";

                            } else {

                                link.removeAttribute(
                                    "aria-current"
                                );

                                link.style.color = "";

                            }

                        });

                    }

                });

            },
            {
                rootMargin: "-15% 0px -55% 0px",
                threshold: 0
            }
        );

        sections.forEach(section => {
            sectionObserver.observe(section);
        });

    }

    console.info("ApplyTrack landing page initialized.");

});
