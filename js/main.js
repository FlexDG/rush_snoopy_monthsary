import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger.js";
import { Draggable } from "gsap/Draggable.js";
import { InertiaPlugin } from "gsap/InertiaPlugin.js";

import { initNav } from "./nav.js";
import { initCards } from "./cards.js";
import { initObjects } from "./objects.js";
import { initMusic } from "./music.js";
import { initLetter } from "./letter.js";

window.__tableReady = true;

gsap.registerPlugin(ScrollTrigger, Draggable, InertiaPlugin);

const root = document.documentElement;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const table = document.querySelector(".table");
const letter = document.querySelector(".letter");
const dragBounds = document.querySelector(".table__bounds") || table;

/*
   Low-end devices get "lite" mode: backgrounds are painted once instead of
   animating, 3D only re-renders when something moves, cheaper materials and
   lower resolution. Every interaction still works. Add ?lite or ?full to the
   URL to force a mode.
*/
const params = new URLSearchParams(location.search);
const lite = params.has("full")
    ? false
    : params.has("lite") ||
      (navigator.hardwareConcurrency || 4) < 8 ||
      (navigator.deviceMemory || 4) < 8 ||
      navigator.connection?.saveData === true;
root.classList.toggle("is-lite", lite);

// Whatever was touched last sits on top of the pile.
let topZ = 20;
const raise = (el) => {
    el.style.zIndex = String(++topZ);
};

const ctx = { gsap, ScrollTrigger, Draggable, InertiaPlugin, reduced, lite, finePointer, table, letter, dragBounds, raise };

// After a slow frame, don't make GSAP race to catch up.
gsap.ticker.lagSmoothing(250, 33);

// No entrance animations: everything is simply there.
root.classList.remove("js");
initNav(ctx);
initMusic(ctx);
initCards(ctx);
initObjects(ctx);
initLetter(ctx).intro();

// Three.js is big, so it loads once the page is already usable.
const whenIdle = window.requestIdleCallback || ((cb) => setTimeout(cb, 1));
whenIdle(() => loadThree(), { timeout: 600 });

async function loadThree() {
    const home = document.querySelector(".home");
    const skyCanvas = document.querySelector(".home__sky");
    const sceneCanvas = document.querySelector(".home__scene");
    const wallCanvas = document.querySelector(".table__wall");
    const peanutsEl = document.querySelector('[data-3d="peanuts"]');
    const sunCanvas = document.querySelector(".sunlight");

    // Home first: it's what's on screen.
    try {
        const [{ createSky }, { createHomeScene }] = await Promise.all([import("./sky.js"), import("./home-scene.js")]);
        createSky(skyCanvas, ctx);
        const locket = createHomeScene({
            ...ctx,
            canvas: sceneCanvas,
            section: home,
            content: home.querySelector(".home__content"),
            bowAnchor: home.querySelector(".home__bow"),
        });
        locket.intro();
    } catch (err) {
        console.warn("Home scene failed to start:", err);
        skyCanvas?.remove();
        sceneCanvas?.remove();
    }

    try {
        const [{ createWall }, { createPeanuts }, { createSunlight }] = await Promise.all([
            import("./wall.js"),
            import("./peanuts.js"),
            import("./sunlight.js"),
        ]);
        if (wallCanvas) createWall(wallCanvas, table, ctx);
        if (peanutsEl) peanutsEl.closest(".object").__helmet = createPeanuts(peanutsEl, ctx);
        if (sunCanvas) createSunlight(sunCanvas, ctx);
    } catch (err) {
        console.warn("Gallery / letter 3D failed to start:", err);
        wallCanvas?.remove();
        peanutsEl?.closest(".object")?.remove();
        sunCanvas?.remove();
    }

    ScrollTrigger.refresh();
}

// Photos below the fold change layout once loaded.
window.addEventListener("load", () => ScrollTrigger.refresh());
