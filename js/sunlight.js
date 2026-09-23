import * as THREE from "three";

/*
   Soft window light falling across the table, with leaf shadows swaying outside.
   The canvas is blended with `mix-blend-mode: multiply`, so 1.0 = untouched and
   anything lower shades whatever is underneath (wood, photos, objects).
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

    uniform vec2 uRes;
    uniform float uTime;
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
        for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = p * 2.02 + vec2(3.1, 1.7);
            a *= 0.5;
        }
        return v;
    }

    mat2 rot(float a) {
        float c = cos(a);
        float s = sin(a);
        return mat2(c, -s, s, c);
    }

    float sdBox(vec2 p, vec2 b) {
        vec2 d = abs(p) - b;
        return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    }

    void main() {
        float aspect = uRes.x / uRes.y;
        vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
        float t = uTime;

        // A big slanted window patch coming in from the upper right.
        vec2 w = rot(0.42) * (p - vec2(0.28 * aspect, 0.16));
        w.x += w.y * 0.28;
        float win = 1.0 - smoothstep(-0.07, 0.14, sdBox(w, vec2(0.5, 0.36)));

        // Window frame bars.
        float bars = smoothstep(0.006, 0.03, abs(w.x)) * smoothstep(0.006, 0.03, abs(w.y - 0.02));
        win *= mix(0.3, 1.0, bars);

        // Leaves swaying outside.
        vec2 lp = p * 2.6 + vec2(sin(t * 0.21) * 0.12, cos(t * 0.17) * 0.08);
        float leaves = fbm(lp + 0.6 * fbm(lp * 1.3 + vec2(t * 0.05, -t * 0.04)));
        float leafShade = smoothstep(0.46, 0.68, leaves);

        float light = win * (1.0 - 0.5 * leafShade);

        // Everything outside the sun patch sits in soft, warm shade.
        float vign = smoothstep(0.35, 1.2, length(p * vec2(0.85, 1.1)));
        float shade = 0.925 - 0.075 * vign;
        vec3 shadeCol = vec3(shade) * vec3(1.0, 0.975, 0.945);

        gl_FragColor = vec4(mix(shadeCol, vec3(1.0), light), 1.0);
    }
`;

export function createSunlight(canvas, { gsap, ScrollTrigger, reduced, lite, letter }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "low-power" });
    renderer.setPixelRatio(0.5); // the light is soft, so a quarter of the pixels is plenty

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = {
        uRes: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 12 },
    };
    scene.add(
        new THREE.Mesh(
            new THREE.PlaneGeometry(2, 2),
            new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false })
        )
    );

    function resize() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        renderer.setSize(w, h, false);
        uniforms.uRes.value.set(w, h);
        if (reduced || lite) renderer.render(scene, camera);
    }
    window.addEventListener("resize", resize);
    resize();

    renderer.render(scene, camera);

    // The light only falls on the letter desk: fade in with that section, and clip
    // off whatever part of the screen is still showing the section above it.
    let active = false;
    const clip = () => {
        const top = Math.max(0, Math.round(letter.getBoundingClientRect().top));
        canvas.style.clipPath = top > 0 ? `inset(${top}px 0 0 0)` : "none";
    };
    ScrollTrigger.create({
        trigger: letter,
        start: "top bottom",
        end: "bottom top",
        onToggle: (self) => {
            active = self.isActive;
            // fully hidden (not just transparent) when off-screen, so the
            // blended full-screen layer costs nothing elsewhere on the page
            if (active) canvas.style.visibility = "visible";
            canvas.classList.toggle("is-on", active);
        },
        onLeave: () => (canvas.style.visibility = "hidden"),
        onLeaveBack: () => (canvas.style.visibility = "hidden"),
        onUpdate: clip,
    });
    clip();
    canvas.style.visibility = "hidden";

    // Low-end devices: painted once, no swaying leaves.
    if (reduced || lite) return;

    // ~30fps is plenty for slow-moving shadows.
    let last = 0;
    gsap.ticker.add((time) => {
        if (!active || document.hidden || time - last < 1 / 30) return;
        last = time;
        uniforms.uTime.value = 12 + time;
        renderer.render(scene, camera);
    });
}
