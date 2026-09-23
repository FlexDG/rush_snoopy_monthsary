import * as THREE from "three";

/*
   Home backdrop: a sunset sky in the site palette — dusky slate overhead,
   fading through mauve-taupe and champagne to an ivory glow where a low sun
   sits just below the bottom edge. Soft clouds drift slowly, lit warm from
   underneath.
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

    uniform vec2 uRes;    // CSS px
    uniform float uDpr;
    uniform float uTime;
    uniform vec2 uSun;    // sun centre, CSS px (y down)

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
            p = p * 2.02 + vec2(5.2, 1.3);
            a *= 0.5;
        }
        return v;
    }

    // Palette gradient, top (0) to bottom (1).
    vec3 skyColour(float y) {
        vec3 c0 = vec3(0.247, 0.275, 0.349);   // dusky slate (deep night, lifted)
        vec3 c1 = vec3(0.431, 0.420, 0.471);   // muted mauve-grey
        vec3 c2 = vec3(0.663, 0.588, 0.525);   // warm taupe-rose
        vec3 c3 = vec3(0.851, 0.725, 0.557);   // champagne
        vec3 c4 = vec3(0.937, 0.827, 0.667);   // peach glow
        vec3 c5 = vec3(0.969, 0.905, 0.805);   // ivory at the horizon
        vec3 c = mix(c0, c1, smoothstep(0.0, 0.24, y));
        c = mix(c, c2, smoothstep(0.2, 0.46, y));
        c = mix(c, c3, smoothstep(0.42, 0.66, y));
        c = mix(c, c4, smoothstep(0.62, 0.84, y));
        c = mix(c, c5, smoothstep(0.8, 1.0, y));
        return c;
    }

    // One band of clouds. Returns (coverage, lit-from-below amount).
    vec2 cloudLayer(vec2 p, float scale, float stretch, float speed, float lo, float hi, float seed) {
        vec2 q = vec2(p.x / uRes.y * scale, p.y / uRes.y * scale * stretch);
        q.x += uTime * speed + seed * 13.0;
        vec2 warp = vec2(fbm(q * 0.6 + seed), fbm(q * 0.6 + seed + 4.7));
        float d = fbm(q + warp * 0.7);
        float band = smoothstep(lo - 0.12, lo, p.y / uRes.y) * (1.0 - smoothstep(hi, hi + 0.14, p.y / uRes.y));
        float cover = smoothstep(0.5, 0.74, d) * band;
        // brighter where the cloud thins out toward the sun below
        float below = fbm(q + warp * 0.7 + vec2(0.0, 0.09 * stretch));
        float lit = clamp((d - below) * 5.0 + 0.5, 0.0, 1.0);
        return vec2(cover, lit);
    }

    void main() {
        vec2 c = gl_FragCoord.xy / uDpr;
        vec2 p = vec2(c.x, uRes.y - c.y);
        float y = p.y / uRes.y;

        vec3 col = skyColour(y);

        // low sun glow
        float d = length((p - uSun) / uRes.y);
        col = mix(col, vec3(1.0, 0.955, 0.87), exp(-d * 2.6) * 0.5);
        col += vec3(1.0, 0.88, 0.7) * exp(-d * 11.0) * 0.35;

        // clouds: high wisps, a middle band, long low streaks near the horizon
        vec2 hiC = cloudLayer(p, 2.2, 2.6, 0.006, 0.04, 0.3, 1.0);
        vec2 midC = cloudLayer(p, 1.6, 3.4, 0.009, 0.3, 0.58, 2.0);
        vec2 lowC = cloudLayer(p, 1.3, 5.0, 0.013, 0.6, 0.86, 3.0);

        vec3 shadowCol = mix(vec3(0.42, 0.39, 0.43), vec3(0.72, 0.6, 0.55), y);
        vec3 litCol = mix(vec3(0.88, 0.72, 0.62), vec3(1.0, 0.9, 0.76), y);

        col = mix(col, mix(shadowCol, litCol, hiC.y), hiC.x * 0.32);
        col = mix(col, mix(shadowCol, litCol, midC.y), midC.x * 0.4);
        col = mix(col, mix(shadowCol * 1.1, litCol, lowC.y), lowC.x * 0.45);

        col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.012;   // grain, no banding
        gl_FragColor = vec4(col, 1.0);
    }
`;

export function createSky(canvas, { gsap, reduced, lite }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    // Soft sky, so it can render at reduced resolution.
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * (lite ? 0.45 : 0.6);
    renderer.setPixelRatio(dpr);

    const uniforms = {
        uRes: { value: new THREE.Vector2(1, 1) },
        uDpr: { value: dpr },
        uTime: { value: 20 },
        uSun: { value: new THREE.Vector2() },
    };

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    scene.add(
        new THREE.Mesh(
            new THREE.PlaneGeometry(2, 2),
            new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false })
        )
    );

    const render = () => renderer.render(scene, camera);

    function resize() {
        const W = canvas.clientWidth;
        const H = canvas.clientHeight;
        if (!W || !H) return;
        renderer.setSize(W, H, false);
        uniforms.uRes.value.set(W, H);
        uniforms.uSun.value.set(W * 0.5, H * 1.04);
        render();
    }
    new ResizeObserver(resize).observe(canvas);
    resize();
    canvas.classList.add("is-ready");

    // Low-end devices: the sky is painted once (and again on resize) and stays still.
    if (reduced || lite) return;

    let visible = true;
    new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);

    // Clouds move slowly, so ~20fps is plenty.
    let last = 0;
    gsap.ticker.add((time) => {
        if (!visible || document.hidden || time - last < 1 / 20) return;
        last = time;
        uniforms.uTime.value = 20 + time;
        render();
    });
}
