// Instant-film photo cards: drop onto the table, flip on click/tap, drag on desktop.
export function initCards({ gsap, ScrollTrigger, Draggable, InertiaPlugin, reduced, finePointer, dragBounds, raise }) {
    const cards = gsap.utils.toArray(".card");
    const state = new Map();

    // Current tilt (deg) from CSS, so desktop/phone layouts can use different angles.
    const tiltOf = (card) => parseFloat(getComputedStyle(card).getPropertyValue("--r")) || 0;

    // When a card is picked up to read, scale it so the handwriting is at least ~15.5px.
    const liftOf = (card) => gsap.utils.clamp(1.06, 1.5, 15.5 / parseFloat(getComputedStyle(card).fontSize));

    // Nudge a lifted card back inside the viewport if the bigger size would clip it.
    function keepOnScreen(card, scale) {
        const rect = state.get(card).drag.getBoundingClientRect();
        const vw = document.documentElement.clientWidth;
        const margin = 10;
        const half = (rect.width * scale) / 2;
        const cx = rect.left + rect.width / 2;
        if (half * 2 > vw - margin * 2) return vw / 2 - cx;
        if (cx - half < margin) return margin - (cx - half);
        if (cx + half > vw - margin) return vw - margin - (cx + half);
        return 0;
    }

    function flip(card) {
        const s = state.get(card);
        s.flipped = !s.flipped;
        const { flipped, inner } = s;

        card.classList.toggle("is-flipped", flipped);
        card.classList.toggle("is-lifted", flipped);
        card.setAttribute("aria-pressed", String(flipped));
        raise(card);

        const lift = liftOf(card);
        const dur = reduced ? 0.01 : 0.95;

        gsap.timeline({ defaults: { overwrite: "auto" } })
            .to(inner, {
                rotationY: flipped ? 180 : 0,
                rotation: flipped ? -tiltOf(card) : 0, // straighten up while being read
                x: flipped ? keepOnScreen(card, lift) : 0,
                y: 0,
                duration: dur,
                ease: "power3.inOut",
            }, 0)
            .to(inner, { scale: (flipped ? lift : 1) * 1.08, duration: dur * 0.45, ease: "power2.out" }, 0)
            .to(inner, { scale: flipped ? lift : 1, duration: dur * 0.55, ease: "power2.inOut" }, dur * 0.45);
    }

    cards.forEach((card) => {
        const drag = card.querySelector(".card__drag");
        const inner = card.querySelector(".card__inner");
        const s = { flipped: false, inner, drag };
        state.set(card, s);

        card.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                flip(card);
            }
        });

        // Touch screens: cards only flip, so they never hijack page scrolling.
        if (!finePointer) {
            card.addEventListener("click", () => flip(card));
            return;
        }

        // Mouse: cards can also be slid around the table. A press without movement is a click.
        Draggable.create(drag, {
            type: "x,y",
            bounds: dragBounds,
            inertia: true,
            edgeResistance: 0.85,
            minimumMovement: 6,
            zIndexBoost: false,
            // pressing inside the message box scrolls it (and its scrollbar
            // works) instead of dragging the card
            dragClickables: false,
            clickableTest: (el) => !!el?.closest?.(".card__text"),
            onPress() {
                raise(card);
            },
            onDragStart() {
                card.classList.add("is-lifted");
                gsap.to(inner, {
                    scale: (s.flipped ? liftOf(card) : 1) * 1.05,
                    duration: 0.3,
                    ease: "power2.out",
                    overwrite: "auto",
                });
            },
            onDrag() {
                // Swing a little in the direction it's being pulled.
                gsap.to(drag, {
                    rotation: gsap.utils.clamp(-9, 9, InertiaPlugin.getVelocity(drag, "x") * 0.006),
                    duration: 0.45,
                    ease: "power2.out",
                    overwrite: "auto",
                });
            },
            onDragEnd() {
                card.classList.toggle("is-lifted", s.flipped);
                gsap.to(inner, { scale: s.flipped ? liftOf(card) : 1, duration: 0.5, ease: "back.out(2)", overwrite: "auto" });
                gsap.to(drag, { rotation: 0, duration: 1.2, ease: "elastic.out(1, 0.45)", overwrite: "auto" });
            },
            onClick() {
                flip(card);
            },
        });

        // A plain click on the message still flips the card back — but not a
        // click on its scrollbar, or the end of selecting some text.
        const text = card.querySelector(".card__text");
        text?.addEventListener("click", (e) => {
            if ((e.target === text && e.offsetX > text.clientWidth) || String(window.getSelection())) return;
            flip(card);
        });
    });
}
