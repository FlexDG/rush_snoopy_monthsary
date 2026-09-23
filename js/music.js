// Background song ("No One Noticed" — The Marías) through a hidden YouTube
// player, looping from 1:38 forever. It starts as soon as the page loads:
// with sound if the browser allows it, otherwise silently (the button pulses)
// until the visitor's first tap/click/key anywhere on the page.
//
// Important: we never ask YouTube to play with sound unless we know the
// browser allows it. A blocked attempt leaves YouTube's player stuck
// ("unstarted") and it then ignores every play command — that was the bug on
// fresh visits (e.g. Live Server at 127.0.0.1:5500).
//
// The top-right button is a plain toggle based on what it shows:
//   playing  -> tap pauses
//   paused   -> tap plays (with sound)
//   waiting  -> (pulsing, playing silently) tap turns the sound on
const VIDEO_ID = "Qn8F_u0vBNI";
const START = 98; // 1:38
const VOLUME = 60;

function loadYouTubeAPI() {
    return new Promise((resolve) => {
        if (window.YT && window.YT.Player) return resolve(window.YT);
        const previous = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            previous?.();
            resolve(window.YT);
        };
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        document.head.appendChild(script);
    });
}

// 0.05s of silence as a WAV, used to ask the browser "may this page play
// sound right now?" without touching YouTube.
function silentClipURL() {
    const n = 400;
    const rate = 8000;
    const v = new DataView(new ArrayBuffer(44 + n));
    const text = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    text(0, "RIFF");
    v.setUint32(4, 36 + n, true);
    text(8, "WAVE");
    text(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); // PCM
    v.setUint16(22, 1, true); // mono
    v.setUint32(24, rate, true);
    v.setUint32(28, rate, true);
    v.setUint16(32, 1, true);
    v.setUint16(34, 8, true);
    text(36, "data");
    v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([v.buffer], { type: "audio/wav" }));
}

function canPlaySound() {
    try {
        if (navigator.getAutoplayPolicy) return Promise.resolve(navigator.getAutoplayPolicy("mediaelement") === "allowed");
    } catch {}
    const probe = new Promise((resolve) => {
        const clip = new Audio(silentClipURL());
        let attempt;
        try {
            attempt = clip.play();
        } catch {
            return resolve(false);
        }
        if (!attempt || !attempt.then) return resolve(!clip.paused);
        attempt.then(
            () => {
                clip.pause();
                resolve(true);
            },
            () => resolve(false)
        );
    });
    const timeout = new Promise((resolve) => setTimeout(() => resolve(false), 1200));
    return Promise.race([probe, timeout]);
}

export function initMusic() {
    const btn = document.querySelector(".sound");
    if (!btn) return;

    let YT = null;
    let host = null;
    let player = null;
    let ready = false;
    let mode = "waiting"; // what the button shows: waiting | playing | paused
    let intent = "auto"; // auto (decided on load) | play | pause
    let heard = false; // has it been heard from 1:38 yet?
    let rebuilt = false; // already rebuilt the player after a tap?
    let gestured = false; // has the visitor tapped/clicked/typed yet?
    let volume = 0;

    function show(next) {
        mode = next;
        btn.classList.toggle("is-hinting", next === "waiting");
        btn.classList.toggle("is-playing", next === "playing");
        btn.setAttribute("aria-pressed", String(next === "playing"));
        btn.setAttribute("aria-label", (next === "playing" ? "Pause" : "Play") + " music: No One Noticed by The Marías");
    }

    // Volume fades on a plain timer (not the animation loop, which browsers
    // freeze in background tabs), so pause/play always finish.
    let fadeTimer = null;
    function fadeTo(to, duration, onComplete) {
        clearInterval(fadeTimer);
        const from = volume;
        const steps = Math.max(1, Math.round((duration * 1000) / 50));
        let i = 0;
        fadeTimer = setInterval(() => {
            i++;
            volume = from + (to - from) * (i / steps);
            player.setVolume(Math.round(volume));
            if (i >= steps) {
                clearInterval(fadeTimer);
                onComplete?.();
            }
        }, 50);
    }

    const isPlaying = () => ready && player.getPlayerState() === YT.PlayerState.PLAYING;

    // Play with sound (from 1:38 the first time it's heard).
    function play() {
        intent = "play";
        show("playing");
        if (!ready) return; // onReady will start it
        if (!heard) {
            player.seekTo(START, true);
            heard = true;
            volume = 0;
            player.setVolume(0);
        }
        player.unMute();
        player.playVideo();
        fadeTo(VOLUME, 1.2);
        verifySound();
    }

    function pause() {
        intent = "pause";
        show("paused");
        clearTimeout(verifyTimer);
        if (!ready) return;
        // pause at the end of a short fade, unless play was pressed meanwhile
        fadeTo(0, 0.4, () => intent === "pause" && player.pauseVideo());
    }

    // Check that it really is playing with sound shortly after we asked.
    //  - No tap yet: the browser wants one before sound, so keep the song
    //    going silently from 1:38 and pulse the button.
    //  - After a tap: some browsers won't switch sound on in an already-loaded
    //    player, so rebuild it once — after a tap the new one may use sound.
    let verifyTimer = null;
    function verifySound() {
        clearTimeout(verifyTimer);
        verifyTimer = setTimeout(() => {
            if (intent !== "play" || !ready) return;
            if (isPlaying() && !player.isMuted()) return;
            if (!gestured && !navigator.userActivation?.hasBeenActive) {
                intent = "auto";
                heard = false;
                player.mute();
                player.seekTo(START, true);
                player.playVideo();
                show("waiting");
            } else if (!rebuilt) {
                rebuilt = true;
                heard = false;
                build(true); // its onReady sees intent "play" and starts it
            } else {
                // still couldn't start: show "paused" so the next tap tries again
                intent = "pause";
                show("paused");
            }
        }, 1800);
    }

    function onReady() {
        ready = true;
        if (intent === "pause") return player.pauseVideo();
        if (intent === "play" || navigator.userActivation?.hasBeenActive) return play();

        // Only use sound if the browser already allows it; otherwise play
        // silently and pulse the button until the visitor interacts.
        canPlaySound().then((allowed) => {
            if (intent !== "auto") return; // the visitor already chose
            if (allowed) return play();
            player.mute();
            player.seekTo(START, true);
            player.playVideo();
            show("waiting");
        });
    }

    // Loop forever from 1:38.
    function restartLoop() {
        player.seekTo(START, true);
        player.playVideo();
    }

    function build(withSound) {
        ready = false;
        if (player) {
            try {
                player.destroy();
            } catch {}
        }
        host.replaceChildren();
        const mount = document.createElement("div");
        host.appendChild(mount);

        player = new YT.Player(mount, {
            videoId: VIDEO_ID,
            width: 200,
            height: 200,
            playerVars: {
                autoplay: 1,
                mute: withSound ? 0 : 1, // muted autoplay is always allowed
                start: START,
                controls: 0,
                disablekb: 1,
                playsinline: 1,
                rel: 0,
                fs: 0,
                iv_load_policy: 3,
            },
            events: {
                onReady,
                onStateChange: (e) => {
                    if (e.data === YT.PlayerState.ENDED && intent !== "pause") restartLoop();
                },
                // e.g. 101/150: the owner blocked embedding; 153: missing referrer
                onError: (e) => console.warn("Music: YouTube player error", e.data),
            },
        });
    }

    function create() {
        loadYouTubeAPI().then((api) => {
            YT = api;
            host = document.createElement("div");
            host.className = "bgm";
            host.setAttribute("aria-hidden", "true");
            document.body.appendChild(host);
            build(false);

            // safety net for the loop (in case the "ended" event is missed)
            setInterval(() => {
                if (!ready || intent === "pause") return;
                const d = player.getDuration();
                if (player.getPlayerState() === YT.PlayerState.ENDED || (d && player.getCurrentTime() > d - 0.4)) restartLoop();
            }, 1000);
        });
    }

    // The button: a plain toggle.
    btn.addEventListener("click", () => {
        gestured = true;
        mode === "playing" ? pause() : play();
    });

    // The first tap/click/key anywhere else turns the sound on while it's
    // still playing silently. (Taps on the button are handled above.)
    const unlock = (e) => {
        gestured = true;
        if (btn.contains(e.target)) return;
        ["pointerdown", "keydown", "touchend"].forEach((t) => document.removeEventListener(t, unlock, true));
        if (mode === "waiting") play();
    };
    ["pointerdown", "keydown", "touchend"].forEach((t) => document.addEventListener(t, unlock, true));

    show("waiting");

    // Start the player as soon as the page has finished loading.
    const start = () => (window.requestIdleCallback || setTimeout)(create, { timeout: 800 });
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
}
