// Top-center pill: a sliding indicator behind the active link.
export function initNav({ gsap, ScrollTrigger, reduced }) {
    const pill = document.querySelector(".pill");
    if (!pill) return;

    const indicator = pill.querySelector(".pill__indicator");
    const links = [...pill.querySelectorAll(".pill__link")];
    let active = links.find((l) => l.classList.contains("is-active")) || links[0];

    const place = (link, animate) => {
        const x = link.offsetLeft;
        const width = link.offsetWidth;
        if (animate && !reduced) {
            gsap.to(indicator, { x, width, duration: 0.55, ease: "power3.inOut" });
        } else {
            gsap.set(indicator, { x, width });
        }
    };

    const setActive = (link, animate = true) => {
        if (link === active) return;
        active.classList.remove("is-active");
        active.removeAttribute("aria-current");
        link.classList.add("is-active");
        link.setAttribute("aria-current", "true");
        active = link;
        place(link, animate);
    };

    place(active, false);
    document.documentElement.classList.add("pill-ready");

    links.forEach((link) => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            const target = document.querySelector(link.getAttribute("href"));
            setActive(link);
            if (target) {
                target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
            }
        });

        // Keep the indicator in sync with whichever section is on screen.
        const section = document.querySelector(link.getAttribute("href"));
        if (section) {
            ScrollTrigger.create({
                trigger: section,
                start: "top center",
                end: "bottom center",
                onToggle: (self) => self.isActive && setActive(link),
            });
        }
    });

    window.addEventListener("resize", () => place(active, false));
    document.fonts?.ready.then(() => place(active, false));
}
