// Letter desk: a passport that opens like a book, with the letter tucked inside it.
export function initLetter({ gsap, reduced, finePointer, letter }) {
    const root = document.documentElement;
    const passport = letter.querySelector(".passport");
    const item = letter.querySelector(".letter__passport");
    const book = passport.querySelector(".passport__book");
    const cover = passport.querySelector(".passport__cover");
    const tucked = passport.querySelector(".passport__letter");
    const reader = document.getElementById("letter-reader");
    const scroller = reader.querySelector(".reader__scroll");
    const sheet = reader.querySelector(".visa");
    const backdrop = reader.querySelector(".reader__backdrop");
    const closeBtn = reader.querySelector(".reader__close");
    const background = [document.querySelector(".topbar"), document.querySelector("main")];

    letter.querySelectorAll("[data-barcode]").forEach(drawBarcode);

    // closed -> open -> reading -> open -> closed
    let state = "closed";
    let busy = false;
    const dur = (s) => (reduced ? 0.01 : s);

    // Hover (closed): the cover lifts a little, like a thumb peeking inside.
    if (finePointer && !reduced) {
        cover.addEventListener("pointerenter", () => {
            if (state !== "closed" || busy) return;
            gsap.to(cover, { rotationY: -16, duration: 0.6, ease: "power3.out", overwrite: "auto" });
            gsap.to(item, { y: -6, duration: 0.6, ease: "power3.out", overwrite: "auto" });
        });
        cover.addEventListener("pointerleave", () => {
            if (state !== "closed" || busy) return;
            gsap.to(cover, { rotationY: 0, duration: 0.7, ease: "power3.out", overwrite: "auto" });
            gsap.to(item, { y: 0, duration: 0.7, ease: "power3.out", overwrite: "auto" });
        });
    }

    function openPassport() {
        busy = true;
        state = "open";
        passport.classList.add("is-open");
        cover.setAttribute("aria-expanded", "true");
        cover.setAttribute("aria-label", "Open passport. Tap the left page to close it");
        tucked.tabIndex = 0;

        return gsap.timeline({ onComplete: () => (busy = false) })
            .to(item, { y: 0, duration: dur(0.3), ease: "power2.out", overwrite: "auto" }, 0)
            .to(cover, { rotationY: -180, duration: dur(1.15), ease: "power3.inOut", overwrite: "auto" }, 0)
            // slide over so the open spread stays centered
            .to(book, { xPercent: 50, duration: dur(1.15), ease: "power3.inOut" }, 0);
    }

    function closePassport() {
        busy = true;
        state = "closed";
        cover.setAttribute("aria-expanded", "false");
        cover.setAttribute("aria-label", "Philippine passport. Tap to open it and read the letter");
        tucked.tabIndex = -1;

        return gsap.timeline({
            onComplete: () => {
                busy = false;
                passport.classList.remove("is-open");
            },
        })
            .to(cover, { rotationY: 0, duration: dur(1), ease: "power3.inOut", overwrite: "auto" }, 0)
            .to(book, { xPercent: 0, duration: dur(1), ease: "power3.inOut" }, 0);
    }

    // Where the sheet has to sit to look like it's still the envelope in the passport.
    function envelopeOffset() {
        const from = tucked.getBoundingClientRect();
        const to = sheet.getBoundingClientRect();
        return {
            x: from.left + from.width / 2 - (to.left + to.width / 2),
            y: from.top + from.height / 2 - (to.top + to.height / 2),
            scale: from.width / to.width,
        };
    }

    function openReader() {
        busy = true;
        state = "reading";

        reader.hidden = false;
        root.classList.add("is-reading");
        background.forEach((el) => el && (el.inert = true));
        scroller.scrollTop = 0;
        gsap.set(sheet, { clearProps: "transform" });

        const env = envelopeOffset();

        gsap.timeline({ onComplete: () => (busy = false) })
            .fromTo(backdrop, { autoAlpha: 0 }, { autoAlpha: 1, duration: dur(0.5), ease: "power2.out" }, 0)
            // the envelope lifts out of the passport...
            .to(tucked, { y: "-35%", autoAlpha: 0, duration: dur(0.35), ease: "power2.in" }, 0)
            // ...and opens up into the letter
            .fromTo(
                sheet,
                { x: env.x, y: env.y, scale: env.scale, rotation: -5, autoAlpha: 0 },
                { x: 0, y: 0, scale: 1, rotation: 0, autoAlpha: 1, duration: dur(0.95), ease: "expo.out" },
                dur(0.12)
            )
            .fromTo(closeBtn, { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: dur(0.45), ease: "back.out(2)" }, dur(0.5));

        closeBtn.focus({ preventScroll: true });
    }

    function closeReader() {
        busy = true;

        const env = envelopeOffset();

        gsap.timeline({
            onComplete: () => {
                reader.hidden = true;
                root.classList.remove("is-reading");
                background.forEach((el) => el && (el.inert = false));
                state = "open";
                busy = false;
                tucked.focus({ preventScroll: true });
            },
        })
            .to(closeBtn, { autoAlpha: 0, duration: dur(0.2) }, 0)
            .to(sheet, { x: env.x, y: env.y, scale: env.scale, rotation: -5, duration: dur(0.7), ease: "power3.inOut" }, 0)
            .to(sheet, { autoAlpha: 0, duration: dur(0.25) }, dur(0.5))
            .to(backdrop, { autoAlpha: 0, duration: dur(0.5), ease: "power2.inOut" }, dur(0.25))
            .to(tucked, { y: 0, autoAlpha: 1, duration: dur(0.4), ease: "power2.out" }, dur(0.55));
    }

    function toggle() {
        if (busy) return;
        if (state === "closed") {
            // open the passport, then the letter slides out of it
            openPassport().then(() => state === "open" && openReader());
        } else if (state === "open") {
            closePassport();
        }
    }

    cover.addEventListener("click", toggle);
    cover.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
        }
    });

    tucked.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!busy && state === "open") openReader();
    });

    // Close on the X, the backdrop, or anywhere around the letter (but not on it).
    reader.addEventListener("click", (e) => {
        if (state === "reading" && !busy && !e.target.closest(".visa")) {
            closeReader();
        }
    });

    document.addEventListener("keydown", (e) => {
        if (state !== "reading") return;
        if (e.key === "Escape") {
            if (!busy) closeReader();
        } else if (e.key === "Tab") {
            // the close button is the only thing to focus in the dialog
            e.preventDefault();
            closeBtn.focus();
        }
    });

    // No entrance animation (keeps low-end devices smooth): everything on the
    // desk is simply there.
    function intro() {
        gsap.set([...gsap.utils.toArray(".letter__item", letter), ".letter__pass", ".letter__strip", ".letter__peony"], {
            autoAlpha: 1,
        });
    }

    return { intro };
}

// A stacked (PDF417-looking) barcode, seeded from the text so it never changes.
// A viewBox of 0 0 26 100 (instead of 0 0 100 26) draws it running sideways.
function drawBarcode(svg) {
    const vb = svg.viewBox.baseVal;
    const vertical = vb && vb.height > vb.width;
    let seed = [...svg.dataset.barcode].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
    const rnd = () => {
        seed = (Math.imul(seed, 1103515245) + 12345) | 0;
        return ((seed >>> 16) & 0x7fff) / 0x7fff;
    };

    const rows = 5;
    const rowH = 26 / rows;
    let d = "";
    for (let r = 0; r < rows; r++) {
        const y = (r * rowH).toFixed(2);
        const h = (rowH - 0.35).toFixed(2);
        // same start / stop guards on every row, random data in between
        const bars = [[0, 3], [4, 0.8], [5.6, 0.8], [7.2, 0.8]];
        let x = 10;
        while (x < 88) {
            const w = 0.5 + Math.floor(rnd() * 4) * 0.5;
            if (rnd() > 0.45) bars.push([x, w]);
            x += w + 0.5;
        }
        bars.push([91, 0.8], [92.6, 0.8], [94.4, 1.2], [96.8, 3.2]);
        bars.forEach(([bx, bw]) => {
            d += vertical
                ? `M${y} ${bx.toFixed(2)}v${bw}h${h}v-${bw}z`
                : `M${bx.toFixed(2)} ${y}h${bw}v${h}h-${bw}z`;
        });
    }

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
}
