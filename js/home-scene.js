import * as THREE from "three";

/*
   Home hero objects: a gold heart locket hanging from the top of the page on a
   chain, and a little bow & arrow dangling on a thread under the subheading.
   Both are modelled here (no external models). They hang in open sunset sky,
   so there are no shadows.

   World units are CSS pixels on the z = 0 plane, so DOM positions map
   straight into the scene. Models are built in "design units" and scaled.
*/

// One photo per heart. `crop` is the part of the photo shown in the heart
// (image coords, 0..1 from the top-left); keep it roughly 1.1 : 1 wide.
const PHOTO_LEFT = { url: "img/web/locket_1.jpg", crop: { u0: 0.283, u1: 0.768, v0: 0.185, v1: 0.777 } };
const PHOTO_RIGHT = { url: "img/web/locket_2.jpg", crop: { u0: 0.198, u1: 0.762, v0: 0.06, v1: 0.744 } };

const HS = 150 / 32;          // heart outline scale: 150 design units wide
const HEART_GAP = 3;          // gap between the two halves at the hinge
const RIM_FRONT = 7.2;        // front face of the rim (heart-local z)
const OPEN_ANGLE = 0.3;       // each half turns this far toward the viewer
const LOCKET_TOP = 44;        // top of the jump ring (pivot-local y)
const LOCKET_BOTTOM = -98.5;  // tip of the hearts
const BOW_HEIGHT = 150;       // thread + arrow, design units
const THREAD = 36;

/* ------------------------------------------------------------------ helpers */

function heartPoints(scale, { k = 1, cy = 0, n = 160 } = {}) {
    const pts = [];
    for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        pts.push(new THREE.Vector2(x * k * scale, (cy + (y - cy) * k) * scale));
    }
    return pts;
}

// Fit a crop of the photo into the heart-shaped geometry.
function mapPhoto(geo, crop) {
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
        const fx = (pos.getX(i) - min.x) / (max.x - min.x);
        const fy = (max.y - pos.getY(i)) / (max.y - min.y);
        uv.setXY(i, crop.u0 + fx * (crop.u1 - crop.u0), 1 - (crop.v0 + fy * (crop.v1 - crop.v0)));
    }
    uv.needsUpdate = true;
}

// A tube that is thick in the middle and thin at the ends (bow limbs).
function taperedTube(points, segments, rMid, rEnd) {
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    const radial = 10;
    const geo = new THREE.TubeGeometry(curve, segments, 1, radial, false);
    const pos = geo.attributes.position;
    const c = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        curve.getPointAt(t, c);
        const r = rEnd + (rMid - rEnd) * Math.pow(1 - Math.abs(2 * t - 1), 0.7);
        for (let j = 0; j <= radial; j++) {
            const k = i * (radial + 1) + j;
            v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
            pos.setXYZ(k, v.x, v.y, v.z);
        }
    }
    return geo;
}

function rod(a, b, radius, material, radial = 8) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), radial), material);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
}

function chain(from, to, linkLen, material) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    dir.normalize();
    const count = Math.max(2, Math.round(len / (linkLen * 0.78)));
    const geo = new THREE.TorusGeometry(linkLen * 0.32, linkLen * 0.085, 6, 14);
    geo.scale(1.45, 1, 1);
    const mesh = new THREE.InstancedMesh(geo, material, count);
    const base = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    const twist = new THREE.Quaternion();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < count; i++) {
        p.copy(from).addScaledVector(dir, (i + 0.5) * (len / count));
        twist.setFromAxisAngle(dir, (i % 2) * (Math.PI / 2));
        q.copy(twist).multiply(base);
        m.compose(p, q, one);
        mesh.setMatrixAt(i, m);
    }
    return mesh;
}

/* ------------------------------------------------------------------- locket */

function buildHalf(side, gold, photoMat, crop) {
    const half = new THREE.Group(); // origin = hinge axis, on the rim's front plane
    const heart = new THREE.Group();
    heart.position.set(side * (16 * HS + HEART_GAP / 2), -4 * HS, -RIM_FRONT);
    half.add(heart);

    const outer = heartPoints(HS);
    const inner = heartPoints(HS, { k: 0.8, cy: -1 });

    const rimShape = new THREE.Shape(outer);
    rimShape.holes.push(new THREE.Path(inner));
    const rim = new THREE.Mesh(
        new THREE.ExtrudeGeometry(rimShape, {
            depth: 5,
            bevelEnabled: true,
            bevelThickness: 2.2,
            bevelSize: 2,
            bevelSegments: 5,
            curveSegments: 4,
        }),
        gold
    );
    heart.add(rim);

    const plate = new THREE.Mesh(
        new THREE.ExtrudeGeometry(new THREE.Shape(outer), {
            depth: 2,
            bevelEnabled: true,
            bevelThickness: 1,
            bevelSize: 0.8,
            bevelSegments: 3,
        }),
        gold
    );
    plate.position.z = -4.6;
    heart.add(plate);

    const photoGeo = new THREE.ShapeGeometry(new THREE.Shape(inner), 4);
    mapPhoto(photoGeo, crop);
    const photo = new THREE.Mesh(photoGeo, photoMat);
    photo.position.z = 1.2;
    heart.add(photo);

    // beaded border on the rim
    const beadPts = heartPoints(HS, { k: 0.9, cy: -0.5, n: 64 });
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1.45, 10, 8), gold, beadPts.length);
    const m = new THREE.Matrix4();
    beadPts.forEach((pt, i) => beads.setMatrixAt(i, m.makeTranslation(pt.x, pt.y, RIM_FRONT + 0.4)));
    heart.add(beads);

    return { half, hits: [rim, plate, photo] };
}

function buildLocket(gold, leftMat, rightMat) {
    const pivot = new THREE.Group();

    const left = buildHalf(-1, gold, leftMat, PHOTO_LEFT.crop);
    const right = buildHalf(1, gold, rightMat, PHOTO_RIGHT.crop);
    pivot.add(left.half, right.half);

    // hinge knuckles
    [[-15, -5.5], [-4.5, 4.5], [5.5, 15]].forEach(([y0, y1]) => {
        const k = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, y1 - y0, 16), gold);
        k.position.set(0, (y0 + y1) / 2, -4.6);
        pivot.add(k);
    });

    // stem, bail and jump ring the chain hangs from
    const stem = rod(new THREE.Vector3(0, 14, -4.6), new THREE.Vector3(0, 24, -4.6), 2, gold);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(7, 1.8, 10, 28), gold);
    bail.position.set(0, 31, -4.6);
    const jump = new THREE.Mesh(new THREE.TorusGeometry(4.2, 1.3, 8, 20), gold);
    jump.position.set(0, 39.5, -4.6);
    jump.rotation.y = Math.PI / 2;
    pivot.add(stem, bail, jump);

    return { pivot, left: left.half, right: right.half, hits: [...left.hits, ...right.hits] };
}

/* ---------------------------------------------------------------- bow & arrow */

function buildBow(gold, threadMat) {
    const swing = new THREE.Group();   // pivot where the thread is tied
    const body = new THREE.Group();    // arrow tip at y = 0
    body.position.y = -THREAD;
    swing.add(body);

    swing.add(rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -THREAD - 1, 0), 0.5, threadMat, 6));

    // heart-shaped arrowhead, point up
    const headPts = heartPoints(0.62, { n: 90 }).map((p) => new THREE.Vector2(p.x, -p.y - 10.5));
    const head = new THREE.Mesh(
        new THREE.ExtrudeGeometry(new THREE.Shape(headPts), {
            depth: 2.2,
            bevelEnabled: true,
            bevelThickness: 0.9,
            bevelSize: 0.7,
            bevelSegments: 3,
        }),
        gold
    );
    head.position.z = -1.1;
    body.add(head);

    body.add(rod(new THREE.Vector3(0, -12, 0), new THREE.Vector3(0, -113, 0), 1.25, gold));

    // fletching (four flat vanes)
    const vane = new THREE.Shape([
        new THREE.Vector2(0, 0),
        new THREE.Vector2(6.5, 4.5),
        new THREE.Vector2(7, -12),
        new THREE.Vector2(0, -16),
    ]);
    const vaneGeo = new THREE.ExtrudeGeometry(vane, { depth: 0.6, bevelEnabled: false });
    vaneGeo.translate(1, 0, -0.3);
    for (let i = 0; i < 4; i++) {
        const v = new THREE.Mesh(vaneGeo, gold);
        v.position.y = -97;
        v.rotation.y = (i * Math.PI) / 2;
        body.add(v);
    }

    // the bow: a recurve with curled tips, grip at y = -60
    const bow = new THREE.Group();
    bow.position.y = -60;
    body.add(bow);
    const right = [
        [8, 1.5], [20, 6], [34, 11.5], [48, 13.5], [61, 10.5], [71, 3.5], [77, -5],
        [78, -12.5], [74.5, -17.5], [69, -18], [66, -14.5], [67.5, -11], [71, -10.5],
    ];
    const pts = [
        ...right.slice().reverse().map(([x, y]) => new THREE.Vector3(-x, y, 0)),
        new THREE.Vector3(0, 0, 0),
        ...right.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    ];
    bow.add(new THREE.Mesh(taperedTube(pts, 260, 3.4, 1.2), gold));

    // grip wrap + a little heart where the arrow crosses
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(3.2, 1.3, 8, 18), gold);
    wrap.rotation.x = Math.PI / 2;
    bow.add(wrap);
    const gem = new THREE.Mesh(
        new THREE.ExtrudeGeometry(new THREE.Shape(heartPoints(0.42, { n: 70 })), {
            depth: 1.6,
            bevelEnabled: true,
            bevelThickness: 0.8,
            bevelSize: 0.6,
            bevelSegments: 3,
        }),
        gold
    );
    gem.position.set(0, 1, 2.2);
    bow.add(gem);

    // drawn string, pulled back to the nock
    const nock = new THREE.Vector3(0, -40, 0);
    bow.add(rod(new THREE.Vector3(-78, -12.5, 0), nock, 0.45, threadMat, 5));
    bow.add(rod(new THREE.Vector3(78, -12.5, 0), nock, 0.45, threadMat, 5));

    const hits = [];
    swing.traverse((o) => {
        if (o.isMesh) hits.push(o);
    });
    return { swing, body, hits };
}

/* --------------------------------------------------------------------- scene */

// A tiny sunset "sky dome" baked into an environment map for reflections:
// slate overhead, peach at the horizon and a bright sun low in front.
function sunsetEnvironment(renderer) {
    const envScene = new THREE.Scene();
    envScene.add(
        new THREE.Mesh(
            new THREE.SphereGeometry(10, 48, 24),
            new THREE.ShaderMaterial({
                side: THREE.BackSide,
                vertexShader: /* glsl */ `
                    varying vec3 vDir;
                    void main() {
                        vDir = normalize(position);
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: /* glsl */ `
                    varying vec3 vDir;
                    void main() {
                        float h = vDir.y;
                        vec3 top = vec3(0.12, 0.14, 0.2);
                        vec3 horizon = vec3(0.9, 0.74, 0.58);
                        vec3 ground = vec3(0.45, 0.33, 0.25);
                        vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.55)) : mix(horizon, ground, pow(-h, 0.7));
                        vec3 sunDir = normalize(vec3(0.35, -0.12, 1.0));
                        float s = max(dot(vDir, sunDir), 0.0);
                        c += vec3(1.0, 0.82, 0.55) * (pow(s, 90.0) * 8.0 + pow(s, 10.0) * 0.9);
                        gl_FragColor = vec4(c, 1.0);
                    }
                `,
            })
        )
    );
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(envScene, 0.02).texture;
    pmrem.dispose();
    return env;
}

export function createHomeScene({ canvas, section, content, bowAnchor, gsap, ScrollTrigger, reduced, lite }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.25 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setClearColor(0x000000, 0);

    // Everything hangs in open sky: no shadows, and the gold reflects the sunset.
    const scene = new THREE.Scene();
    scene.environment = sunsetEnvironment(renderer);
    scene.environmentIntensity = 0.9;

    // Low sun in front of the page, a cool sky light from above.
    const sun = new THREE.DirectionalLight(0xffe2bd, 1.5);
    sun.position.set(0.35, -0.2, 1).multiplyScalar(1000);
    scene.add(sun, new THREE.HemisphereLight(0x8d93a8, 0xf2c99a, 0.6));

    const camera = new THREE.PerspectiveCamera(24, 1, 1, 10000);

    const Material = lite ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
    const gold = new Material({
        color: new THREE.Color("#d9b06a"),
        metalness: 1,
        roughness: 0.24,
        clearcoat: 0.4,
        clearcoatRoughness: 0.15,
    });
    const threadMat = new THREE.MeshStandardMaterial({ color: new THREE.Color("#efe4d0"), roughness: 0.85 });

    // A print behind "glass": a little self-light keeps the photo readable
    // inside the gold frame.
    const loader = new THREE.TextureLoader();
    const photoMaterial = (url) => {
        const tex = loader.load(url, () => render());
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        return new Material({
            map: tex,
            color: new THREE.Color("#fbf5ec"),
            emissive: new THREE.Color("#fff6ea"),
            emissiveMap: tex,
            emissiveIntensity: 0.35,
            roughness: 0.6,
            clearcoat: 1,
            clearcoatRoughness: 0.08,
        });
    };

    // swing (pivot above the page) -> chain + locket pivot
    const swing = new THREE.Group();
    scene.add(swing);
    const locket = buildLocket(gold, photoMaterial(PHOTO_LEFT.url), photoMaterial(PHOTO_RIGHT.url));
    swing.add(locket.pivot);
    let chains = [];

    const bow = buildBow(gold, threadMat);
    scene.add(bow.swing);

    const st = {
        open: reduced ? 1 : 0.12,
        drop: 0,
        scrollClose: 0,
        clickClose: 0,
        spin: 0,
        px: 0,
        py: 0,
    };
    const aim = { x: 0, y: 0 };
    const pend = {
        locket: { a: 0, w: 0 },
        bow: { a: 0, w: 0 },
    };
    const dims = { W: 1, H: 1, s: 1, swingY: 0, dropPx: 0 };

    /* ---------------------------------------------------------- layout */
    function layout() {
        const W = section.clientWidth;
        const H = section.clientHeight;
        if (!W || !H) return;
        dims.W = W;
        dims.H = H;

        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        const D = H / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        camera.position.set(0, 0, D);
        camera.near = D - 800;
        camera.far = D + 800;
        camera.updateProjectionMatrix();

        // Locket: fills the space reserved above the headline (the content's padding-top).
        const region = parseFloat(getComputedStyle(content).paddingTop) || H * 0.4;
        const bodyH = LOCKET_TOP - LOCKET_BOTTOM;
        const s = Math.min(((region - 24) * 0.6) / bodyH, (W * 0.84) / 330);
        const bailPx = region - 24 - bodyH * s;
        dims.s = s;
        dims.dropPx = region;

        dims.swingY = H / 2 + 40;
        swing.scale.setScalar(s);
        const bailLocalY = (H / 2 - bailPx - dims.swingY) / s;
        locket.pivot.position.set(0, bailLocalY - LOCKET_TOP, 0);

        chains.forEach((c) => {
            swing.remove(c);
            c.geometry.dispose();
        });
        const bail = new THREE.Vector3(0, bailLocalY, -4.6);
        const spread = 62;
        chains = [-1, 1].map((sd) => chain(new THREE.Vector3(sd * spread, 0, -4.6), bail, 7, gold));
        swing.add(...chains);

        // Bow: hangs from the anchor under the subheading.
        const sr = section.getBoundingClientRect();
        const ar = bowAnchor.getBoundingClientRect();
        const ax = ar.left - sr.left + ar.width / 2;
        const ay = ar.top - sr.top;
        const sb = Math.max(ar.height, 60) / BOW_HEIGHT;
        bow.swing.position.set(ax - W / 2, H / 2 - ay, 0);
        bow.swing.scale.setScalar(sb);

        pose();
        render();
    }

    /* ---------------------------------------------------------- render */
    let visible = true;
    let clock = 0;
    const breeze = reduced || lite ? 0 : 1; // idle sway only on capable devices

    function render() {
        renderer.render(scene, camera);
    }

    // Apply the current state to the models (also used by layout, so the
    // scene is posed correctly even before the first animation frame).
    function pose() {
        swing.position.set(0, dims.swingY + st.drop * dims.dropPx, 0);
        swing.rotation.z = pend.locket.a;
        locket.pivot.rotation.y = breeze * Math.sin(clock * 0.35) * 0.1 + st.px * 0.28;
        locket.pivot.rotation.x = st.py * 0.12;

        const o = gsap.utils.clamp(0, 1, st.open - st.scrollClose * 0.55) * (1 - st.clickClose);
        locket.left.rotation.y = OPEN_ANGLE * o;
        locket.right.rotation.y = -Math.PI + (Math.PI - OPEN_ANGLE) * o;
        // as it closes, slide the folded heart back under the chain
        const shift = (16 * HS + HEART_GAP / 2) * (1 - o);
        locket.left.position.x = shift;
        locket.right.position.x = shift;

        bow.swing.rotation.z = pend.bow.a;
        bow.body.rotation.y = breeze * Math.sin(clock * 0.45) * 0.6 + st.spin + pend.bow.w * 0.25;
    }

    // Skip the GPU work when nothing has moved since the last frame.
    let lastPose = "";
    let lastRender = 0;
    const poseKey = () =>
        [
            swing.position.y, swing.rotation.z,
            locket.pivot.rotation.x, locket.pivot.rotation.y,
            locket.left.rotation.y, locket.right.rotation.y, locket.left.position.x,
            bow.swing.rotation.z, bow.body.rotation.y,
        ].map((n) => n.toFixed(4)).join();

    function tick(time, deltaMs) {
        if (!visible || document.hidden) return;
        const dt = Math.min(deltaMs / 1000, 0.05);
        clock = time;

        // Pendulums: gentle idle breeze + whatever nudges came in.
        const L = pend.locket;
        L.w += (-3.2 * L.a - 0.9 * L.w + breeze * Math.sin(time * 0.8) * 0.012) * dt;
        L.a += L.w * dt;
        const B = pend.bow;
        B.w += (-7 * B.a - 1.1 * B.w + breeze * Math.sin(time * 1.1) * 0.05) * dt;
        B.a += B.w * dt;

        st.px += (aim.x - st.px) * 0.06;
        st.py += (aim.y - st.py) * 0.06;

        pose();
        const key = poseKey();
        if (key === lastPose) return;
        if (lite && time - lastRender < 1 / 30) return; // 30fps is plenty on weak devices
        lastPose = key;
        lastRender = time;
        render();
    }

    /* ----------------------------------------------------- interaction */
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    function pick(e) {
        const r = section.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        if (raycaster.intersectObjects(locket.hits, false).length) return "locket";
        if (raycaster.intersectObjects(bow.hits, false).length) return "bow";
        return null;
    }

    let lastX = null;
    section.addEventListener("pointermove", (e) => {
        const r = section.getBoundingClientRect();
        aim.x = ((e.clientX - r.left) / r.width) * 2 - 1;
        aim.y = ((e.clientY - r.top) / r.height) * 2 - 1;

        // brushing past the bow sets it swinging
        if (lastX !== null && !reduced) {
            const b = bow.swing.position;
            const bx = b.x + dims.W / 2;
            const by = dims.H / 2 - b.y + (BOW_HEIGHT * bow.swing.scale.x) / 2;
            const near = Math.hypot(e.clientX - r.left - bx, e.clientY - r.top - by) < BOW_HEIGHT * bow.swing.scale.x * 0.7;
            if (near) pend.bow.w += (e.clientX - lastX) * 0.012;
        }
        lastX = e.clientX;

        if (e.pointerType === "mouse") section.style.cursor = pick(e) ? "pointer" : "";
    });
    section.addEventListener("pointerleave", () => {
        aim.x = 0;
        aim.y = 0;
        lastX = null;
    });

    section.addEventListener("click", (e) => {
        const hit = pick(e);
        if (hit === "locket") {
            // click toggles: shut it, click again to open
            gsap.to(st, {
                clickClose: st.clickClose > 0.5 ? 0 : 1,
                duration: reduced ? 0.01 : 0.9,
                ease: "power3.inOut",
                overwrite: true,
            });
            pend.locket.w += 0.08;
        } else if (hit === "bow") {
            gsap.to(st, { spin: st.spin + Math.PI * 2, duration: reduced ? 0.01 : 1.4, ease: "power3.inOut" });
            pend.bow.w += 1.2;
        }
    });

    // Scrolling closes the locket a little and makes things sway.
    if (!reduced) {
        ScrollTrigger.create({
            trigger: section,
            start: "top top",
            end: "bottom top",
            onUpdate: (self) => {
                st.scrollClose = self.progress;
                const v = self.getVelocity();
                pend.locket.w += v * 0.0000035;
                pend.bow.w -= v * 0.000012;
            },
        });
    }

    /* ------------------------------------------------------------ boot */
    new ResizeObserver(layout).observe(section);
    new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(section);
    document.fonts?.ready.then(layout);
    window.addEventListener("load", layout);
    layout();

    gsap.ticker.add(tick);
    canvas.classList.add("is-ready");

    return {
        // The locket swings open (no drop-in).
        intro() {
            if (reduced) return;
            gsap.to(st, { open: 1, duration: 1.6, ease: "power3.inOut", delay: 0.2 });
            pend.locket.w += 0.06;
        },
        relayout: layout,
    };
}
