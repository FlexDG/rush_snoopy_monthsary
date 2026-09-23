import * as THREE from "three";

/*
   Gallery backdrop: the inside of a warm, limewashed room. A painted-trim
   window sits in the top-left corner with a deep recess, an interior sill and
   a sheer linen curtain on a bronze rod. Sunlight comes through as soft
   shafts with floating dust and lands on the wall as a window-shaped patch
   (softened where the curtain filters it). Leaves outside sway gently.

   Painted once onto a canvas as tall as the gallery (no per-frame work).
   Positions are CSS pixels from the top of the section (y down).
*/

const vertexShader = /* glsl */ `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
    }
`;

const fragmentShader = /* glsl */ `
    precision highp float;

    uniform vec2 uRes;       // canvas size, CSS px
    uniform float uDpr;
    uniform float uTime;
    uniform sampler2D uDiff; // plaster colour (only its light/dark variation is used)
    uniform sampler2D uNorm; // plaster normal map
    uniform float uTile;     // CSS px per texture tile
    uniform vec4 uWin;       // window casing (outer edge of the trim): x, y, w, h
    uniform vec2 uSun;       // direction the light travels (y down)
    uniform vec3 uPatch;     // sun patch centre (xy) + scale (z)
    uniform float uOffset;   // how far the section has scrolled under the canvas
    uniform vec2 uView;      // viewport size, CSS px (the room is lit/laid out for one screen)

    varying vec2 vUv;

    float hash(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
    }

    float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
        );
    }

    float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
            v += a * noise(p);
            p = p * 2.03 + vec2(3.1, 1.7);
            a *= 0.5;
        }
        return v;
    }

    // Signed distance to an axis-aligned box given its corners.
    float sdRect(vec2 p, vec2 a, vec2 b) {
        vec2 d = abs(p - (a + b) * 0.5) - (b - a) * 0.5;
        return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    }

    /* ---- window anatomy (outer casing -> opening -> sash -> glass) ---- */
    float S() { return uWin.z / 260.0; }
    vec2 casingA() { return uWin.xy; }
    vec2 casingB() { return uWin.xy + uWin.zw; }
    vec2 openA() { return casingA() + vec2(14.0) * S(); }
    vec2 openB() { return casingB() - vec2(14.0, 16.0) * S(); }
    vec2 sashA() { return openA() + vec2(17.0, 13.0) * S(); }   // left + top reveal visible
    vec2 sashB() { return openB() - vec2(3.0, 2.0) * S(); }
    vec2 glassA() { return sashA() + vec2(8.0) * S(); }
    vec2 glassB() { return sashB() - vec2(8.0) * S(); }
    float rodY() { return casingA().y - 15.0 * S(); }

    // Divided-light glass: 2 columns x 3 rows (1 = clear glass).
    float glassPanes(vec2 p, float soft) {
        float s = S();
        vec2 a = glassA();
        vec2 b = glassB();
        float glass = 1.0 - smoothstep(-soft, soft, sdRect(p, a, b));
        float m = 2.4 * s;
        float cx = (a.x + b.x) * 0.5;
        float h = b.y - a.y;
        float bars = smoothstep(m - soft, m + soft, abs(p.x - cx));
        bars *= smoothstep(m - soft, m + soft, abs(p.y - (a.y + h / 3.0)));
        bars *= smoothstep(m - soft, m + soft, abs(p.y - (a.y + h * 2.0 / 3.0)));
        return glass * bars;
    }

    // Trees outside, far away and blown out by the sun.
    float leafOcc(vec2 p) {
        float s = S();
        vec2 q = (p - uWin.xy) / (58.0 * s);
        q += vec2(sin(uTime * 0.33) * 0.3, cos(uTime * 0.27) * 0.22);
        float f = fbm(q + 0.5 * fbm(q * 1.4 + uTime * 0.04));
        return smoothstep(0.5, 0.72, f) * smoothstep(0.1, 0.55, (p.y - glassA().y) / (glassB().y - glassA().y) + 0.25);
    }

    // Sheer curtain hanging on the right side of the window.
    // x = coverage (0..1), y = fold brightness.
    vec2 curtain(vec2 p) {
        float s = S();
        float top = rodY();
        float bottom = casingB().y + 34.0 * s;
        float len = bottom - top;
        float k = clamp((p.y - top) / len, 0.0, 1.0);
        float sway = sin(uTime * 0.7 + p.y * 0.015) * 3.5 * s * k + sin(uTime * 0.43 + 1.3) * 2.0 * s * k;
        float edge = mix(glassA().x + (glassB().x - glassA().x) * 0.62, glassA().x + (glassB().x - glassA().x) * 0.5, k * k) + sway;
        float right = casingB().x + 22.0 * s + sway * 0.4;
        float hem = bottom + sin(p.x * 0.05 / s + uTime * 0.6) * 2.0 * s;
        float cover = smoothstep(edge - 1.0, edge + 1.5, p.x) * (1.0 - smoothstep(right - 1.0, right + 1.0, p.x))
                    * step(top, p.y) * (1.0 - smoothstep(hem - 1.0, hem + 1.0, p.y));
        float x = (p.x - edge) / s;
        float folds = 0.5 + 0.5 * sin(x * 0.2 + sin(p.y * 0.012 + uTime * 0.35) * 1.3 + noise(vec2(x * 0.05, p.y * 0.004)) * 2.0);
        return vec2(cover, folds);
    }

    // Sunlight that makes it through the window at point p.
    float windowLight(vec2 p, float soft) {
        vec2 cu = curtain(p);
        return glassPanes(p, soft) * (1.0 - 0.55 * leafOcc(p)) * (1.0 - 0.5 * cu.x);
    }

    void main() {
        vec2 c = gl_FragCoord.xy / uDpr;           // canvas CSS px, y up
        vec2 pv = vec2(c.x, uRes.y - c.y);         // canvas CSS px, y down
        vec2 p = pv + vec2(0.0, uOffset);          // section CSS px, y down
        vec2 uv = p / uView;
        float s = S();
        vec2 winC = (glassA() + glassB()) * 0.5;

        /* ----------------------------------------------- limewashed wall */
        vec2 tuv = vec2(p.x, -p.y) / uTile;
        float lum = dot(texture2D(uDiff, tuv).rgb, vec3(0.299, 0.587, 0.114));
        float lum2 = dot(texture2D(uDiff, tuv * 0.37 + 0.31).rgb, vec3(0.299, 0.587, 0.114));
        vec3 n = texture2D(uNorm, tuv * 1.6).xyz * 2.0 - 1.0;
        n = normalize(vec3(n.xy * 0.45, n.z));      // smooth interior plaster, barely any grit
        vec3 wallCol = vec3(0.935, 0.9, 0.845) * (1.0 + (lum - 0.47) * 0.32 + (lum2 - 0.47) * 0.28);

        vec2 toWin = winC - p;
        float dist = length(toWin);
        vec3 L = normalize(vec3(normalize(vec2(toWin.x, -toWin.y) + 1e-4) * 0.8, 0.6));
        float spill = exp(-dist / (uWin.z * 2.1));
        float relief = (dot(n, L) - L.z) * (0.06 + 0.22 * spill);

        // room ambience: brighter near the window, dimmer away from it,
        // soft shadow along the ceiling line and the left corner
        float shade = 0.86 + 0.15 * spill - 0.07 * smoothstep(0.3, 1.35, uv.x * 0.55 + uv.y * 0.85);
        shade -= 0.1 * exp(-p.y / (uView.y * 0.07));
        shade -= 0.06 * exp(-p.x / (uRes.x * 0.05));
        vec3 col = wallCol * (shade + relief);

        /* ------------------------------------- sun patch thrown on the wall */
        vec2 pw = winC + (p - uPatch.xy) / uPatch.z;
        float sunPatch = windowLight(pw, 6.0);
        col += sunPatch * (vec3(0.14, 0.105, 0.06) + wallCol * relief * 1.5);

        /* ---------------------------------------------------------- window */
        vec2 ca = casingA();
        vec2 cb = casingB();
        float dCasing = sdRect(p, ca, cb);

        // contact shadow around the trim
        col *= 1.0 - 0.12 * exp(-max(dCasing, 0.0) / (4.0 * s)) * step(0.0, dCasing);

        if (dCasing < 1.0) {
            float inCasing = 1.0 - smoothstep(-0.75, 0.75, dCasing);
            vec2 oa = openA();
            vec2 ob = openB();
            float dOpen = sdRect(p, oa, ob);

            // painted trim, slightly bevelled
            float bevel = smoothstep(0.0, 6.0 * s, -dCasing) * (1.0 - smoothstep(0.0, 5.0 * s, dOpen));
            vec3 trim = vec3(0.965, 0.95, 0.915) * mix(0.9, 1.02, bevel);
            vec3 inner = trim;

            if (dOpen < 0.0) {
                vec2 wl = p - oa;
                vec2 sa = sashA();
                vec2 sb = sashB();
                float rl = sa.x - oa.x;
                float rt = sa.y - oa.y;

                // deep plaster reveals (left + top), mitred at the corner
                vec3 revealL = wallCol * mix(0.72, 0.9, clamp(wl.x / rl, 0.0, 1.0));
                vec3 revealT = wallCol * mix(0.6, 0.82, clamp(wl.y / rt, 0.0, 1.0));

                // sash frame, then glass: bright sky with distant trees
                vec2 wn = (p - glassA()) / (glassB() - glassA());
                vec3 sky = mix(vec3(1.0, 0.995, 0.975), vec3(0.99, 0.955, 0.89), clamp(wn.y, 0.0, 1.0));
                sky = mix(sky, vec3(0.8, 0.82, 0.74), leafOcc(p) * 0.45);
                vec3 frame = vec3(0.9, 0.885, 0.85);
                inner = mix(frame, sky, glassPanes(p, 0.8));

                if (wl.x < rl && wl.x / rl <= wl.y / rt) {
                    inner = revealL;
                } else if (wl.y < rt) {
                    inner = revealT;
                } else if (p.y > sb.y || p.x > sb.x) {
                    inner = wallCol * 0.95;   // sliver of reveal on the far sides
                }
            }
            col = mix(col, inner, inCasing);
        }

        // interior sill board sticking out under the window, with its shadow
        float sillTop = openB().y;
        float sillH = 11.0 * s;
        float sx0 = ca.x - 10.0 * s;
        float sx1 = cb.x + 10.0 * s;
        float inSillX = step(sx0, p.x) * step(p.x, sx1);
        float inSill = inSillX * step(sillTop, p.y) * step(p.y, sillTop + sillH);
        vec3 sillCol = mix(vec3(1.0, 0.985, 0.95), vec3(0.93, 0.915, 0.88), smoothstep(0.0, 3.5 * s, p.y - sillTop));
        col = mix(col, sillCol, inSill);
        float below = p.y - (sillTop + sillH);
        col *= 1.0 - inSillX * step(0.0, below) * step(cb.y, p.y) * 0.2 * exp(-below / (8.0 * s));

        // bronze curtain rod with ball finials
        float ry = rodY();
        float rx0 = ca.x - 12.0 * s;
        float rx1 = cb.x + 28.0 * s;
        float rod = step(rx0, p.x) * step(p.x, rx1) * (1.0 - smoothstep(1.6 * s, 2.4 * s, abs(p.y - ry)));
        float fin = 1.0 - smoothstep(3.6 * s, 4.6 * s, min(length(p - vec2(rx0, ry)), length(p - vec2(rx1, ry))));
        vec3 bronze = mix(vec3(0.42, 0.33, 0.24), vec3(0.7, 0.58, 0.42), smoothstep(1.5 * s, -1.5 * s, p.y - ry));
        col = mix(col, bronze, max(rod, fin));
        col *= 1.0 - 0.1 * step(rx0, p.x) * step(p.x, rx1) * step(ry + 2.4 * s, p.y) * exp(-(p.y - ry - 2.4 * s) / (3.0 * s));

        // the sheer curtain: glows where the sun is behind it
        vec2 cu = curtain(p);
        if (cu.x > 0.0) {
            float behind = glassPanes(p, 1.5);
            vec3 lit = vec3(1.0, 0.975, 0.93) * mix(0.9, 1.0, cu.y);
            vec3 dim = vec3(0.935, 0.91, 0.865) * mix(0.8, 0.97, cu.y) * shade;
            vec3 fabric = mix(dim, lit, behind);
            col = mix(col, fabric, cu.x * mix(0.9, 0.7, behind));
        }

        /* ------------------------------------------ light shafts + dust */
        vec2 SD = uSun;
        vec2 perp = vec2(-SD.y, SD.x);
        vec2 rel = p - winC;
        float along = dot(rel, SD);
        float across = dot(rel, perp);
        vec2 gsz = glassB() - glassA();
        float halfW = 0.5 * (abs(perp.x) * gsz.x + abs(perp.y) * gsz.y);
        float halfD = 0.5 * (abs(SD.x) * gsz.x + abs(SD.y) * gsz.y);
        float beamLen = length(uPatch.xy - winC) * 1.1;

        if (along > -halfD && abs(across) < halfW + 20.0) {
            // walk the line through this pixel back across the window
            float jitter = hash(p + fract(uTime * 7.0));
            float lit = 0.0;
            for (int i = 0; i < 12; i++) {
                float u = -halfD + (float(i) + jitter) / 12.0 * 2.0 * halfD;
                lit += windowLight(p - SD * (along - u), 2.5);
            }
            lit /= 12.0;

            float beam = lit * smoothstep(-halfD * 0.4, halfD * 1.2, along) * exp(-max(along, 0.0) / beamLen);
            float shimmer = 0.8 + 0.35 * noise(vec2(across * 0.018, uTime * 0.12));
            col += beam * shimmer * vec3(1.0, 0.9, 0.74) * 0.24;

            float dust = 0.0;
            for (int l = 0; l < 2; l++) {
                float fl = float(l);
                float cell = 34.0 + fl * 22.0;
                vec2 q = p + vec2(uTime * (5.0 + 3.0 * fl), -uTime * (3.0 + 2.0 * fl))
                           + vec2(sin(uTime * 0.4 + fl * 2.0) * 12.0, cos(uTime * 0.3 + fl) * 6.0);
                vec2 id = floor(q / cell);
                vec2 f = fract(q / cell);
                float h = hash(id + fl * 17.0);
                vec2 r = vec2(hash(id + 3.1 + fl), hash(id + 8.7 + fl)) * 0.8 + 0.1;
                float size = 0.6 + 1.1 * hash(id + 5.3);
                float d = length((f - r) * cell);
                float tw = 0.55 + 0.45 * sin(uTime * (1.2 + h * 2.0) + h * 30.0);
                dust += step(0.5, h) * smoothstep(size + 0.9, size - 0.4, d) * tw;
            }
            col += dust * lit * exp(-max(along, 0.0) / (beamLen * 1.4)) * vec3(1.0, 0.95, 0.86) * 0.7;
        }

        /* ---------------------------------------------------------- grade */
        col *= 1.0 - 0.08 * smoothstep(0.55, 1.45, length((p / uView - vec2(0.3, 0.25)) * vec2(1.0, 1.15)));
        col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.012;   // grain, kills banding

        gl_FragColor = vec4(col, 1.0);
    }
`;

// Where the window, light direction and sun patch go for a given canvas size.
// `win` is the outer edge of the window trim.
function layout(W, H) {
    if (W < 700) {
        // Phone: the window peeks in from the top-left corner.
        const w = W * 0.4;
        const h = Math.min(H * 0.3, w * 1.45);
        const win = [-W * 0.1, -h * 0.04, w, h];
        const sun = new THREE.Vector2(0.5, 0.866);
        const c = new THREE.Vector2(win[0] + w / 2, win[1] + h / 2);
        const spot = c.clone().addScaledVector(sun, H * 0.5);
        return { win, sun, patch: [spot.x, spot.y, 1.45] };
    }
    const w = Math.min(Math.max(W * 0.16, 180), 300);
    const h = Math.min(w * 1.45, H * 0.6);
    const win = [W * 0.05, H * 0.08, w, h];
    const sun = new THREE.Vector2(0.86, 0.52).normalize();
    const c = new THREE.Vector2(win[0] + w / 2, win[1] + h / 2);
    const spot = c.clone().addScaledVector(sun, Math.min(Math.max(W * 0.5, 420), 900));
    return { win, sun, patch: [spot.x, spot.y, 1.35] };
}

export function createWall(canvas, section, { lite }) {
    // Painted once, at the full height of the gallery, so scrolling costs
    // nothing: the canvas just scrolls with the page like a background image.
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: lite ? "low-power" : "high-performance" });

    const loader = new THREE.TextureLoader();
    const load = (url) =>
        new Promise((resolve) => {
            loader.load(url, (t) => {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                t.anisotropy = 4;
                resolve(t);
            });
        });

    const uniforms = {
        uRes: { value: new THREE.Vector2(1, 1) },
        uDpr: { value: 1 },
        uTime: { value: 6 },
        uDiff: { value: null },
        uNorm: { value: null },
        uTile: { value: 1100 },
        uWin: { value: new THREE.Vector4() },
        uSun: { value: new THREE.Vector2(1, 0) },
        uPatch: { value: new THREE.Vector3() },
        uOffset: { value: 0 },
        uView: { value: new THREE.Vector2(1, 1) },
    };

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    scene.add(
        new THREE.Mesh(
            new THREE.PlaneGeometry(2, 2),
            new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false })
        )
    );

    let ready = false;
    let lastSize = "";

    function paint() {
        if (!ready) return;
        const W = canvas.clientWidth;
        const H = canvas.clientHeight;
        if (!W || !H) return;
        const viewH = Math.min(window.innerHeight, H);
        const size = W + "x" + H + "x" + viewH;
        if (size === lastSize) return;
        lastSize = size;

        // keep the (tall) canvas within GPU limits and cheap to paint
        const dpr = Math.min(window.devicePixelRatio || 1, lite ? 0.75 : 1, 4096 / H, 4096 / W);
        renderer.setPixelRatio(dpr);
        renderer.setSize(W, H, false);
        uniforms.uDpr.value = dpr;
        uniforms.uRes.value.set(W, H);
        uniforms.uView.value.set(W, viewH);
        const { win, sun, patch } = layout(W, viewH);
        uniforms.uWin.value.set(...win);
        uniforms.uSun.value.copy(sun);
        uniforms.uPatch.value.set(...patch);
        uniforms.uTile.value = W < 700 ? 760 : 1100;
        renderer.render(scene, camera);
    }

    let timer;
    new ResizeObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(paint, 150);
    }).observe(canvas);

    Promise.all([load("assets/textures/plaster-white-diff-1k.jpg"), load("assets/textures/plaster-white-nor-1k.jpg")]).then(
        ([diff, nor]) => {
            uniforms.uDiff.value = diff;
            uniforms.uNorm.value = nor;
            ready = true;
            paint();
            canvas.classList.add("is-ready");
        }
    );
}
