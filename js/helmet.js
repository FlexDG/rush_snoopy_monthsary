import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/*
   A blue cap-style safety helmet (the kind airport ground crew wear), modelled
   procedurally so there's no external asset to download.

   The shell is a superellipse dome: (rho/R)^N + (y/H)^N = 1, stretched a bit
   longer front-to-back. +z is the front (where the peak is).
*/
const R = 1;
const H = 0.96;
const N = 2.6;
const SX = 0.9;
const SZ = 1.1;

const BASE_YAW = -0.55; // resting pose: peak pointing toward the lower-left

// Meridian profile: theta = 0 at the rim, PI/2 at the crown.
function profile(theta) {
    return {
        r: R * Math.pow(Math.max(Math.cos(theta), 0), 2 / N),
        y: H * Math.pow(Math.max(Math.sin(theta), 0), 2 / N),
    };
}

function shellPoint(phi, theta) {
    const { r, y } = profile(theta);
    return new THREE.Vector3(Math.sin(phi) * r * SX, y, Math.cos(phi) * r * SZ);
}

function shellField(x, y, z) {
    const rho = Math.hypot(x / SX, z / SZ) / R;
    return Math.pow(rho, N) + Math.pow(Math.max(y, 0) / H, N) - 1;
}

function shellNormal(p) {
    const e = 1e-3;
    return new THREE.Vector3(
        shellField(p.x + e, p.y, p.z) - shellField(p.x - e, p.y, p.z),
        shellField(p.x, p.y + e, p.z) - shellField(p.x, p.y - e, p.z),
        shellField(p.x, p.y, p.z + e) - shellField(p.x, p.y, p.z - e)
    ).normalize();
}

/* ---------------------------------------------------------------- geometry */

function shellGeometry() {
    const pts = [];
    const steps = 56;
    for (let i = 0; i <= steps; i++) {
        const { r, y } = profile((i / steps) * (Math.PI / 2));
        pts.push(new THREE.Vector2(r, y));
    }
    return new THREE.LatheGeometry(pts, 128);
}

// Brim: short all the way round, widening into a drooping peak at the front.
function brimGeometry() {
    const seg = 180;
    const rings = 12;
    const pos = [];
    const idx = [];
    const edge = [];

    for (let i = 0; i <= seg; i++) {
        const phi = Math.PI + (i / seg) * Math.PI * 2; // seam at the back
        const s = Math.sin(phi);
        const c = Math.cos(phi);
        const bx = s * R * SX;
        const bz = c * R * SZ;
        let nx = s / SX;
        let nz = c / SZ;
        const nl = Math.hypot(nx, nz);
        nx /= nl;
        nz /= nl;

        const front = Math.pow(Math.max(0, c), 1.6);
        const width = 0.1 + 0.52 * front;
        const droop = 0.04 + 0.14 * front;

        for (let j = 0; j <= rings; j++) {
            const t = j / rings;
            pos.push(bx + nx * width * t, 0.012 - droop * t * t, bz + nz * width * t);
        }
        if (i < seg) edge.push(new THREE.Vector3(bx + nx * width, 0.012 - droop, bz + nz * width));
    }

    for (let i = 0; i < seg; i++) {
        for (let j = 0; j < rings; j++) {
            const a = i * (rings + 1) + j;
            const b = a + rings + 1;
            idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return { geometry: g, edge: new THREE.CatmullRomCurve3(edge, true) };
}

// A raised ridge that grows out of the shell and sinks back in at both ends.
function ridge(pointAt, radius, samples = 64) {
    const pts = [];
    for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const p = pointAt(t);
        const n = shellNormal(p);
        const rise = Math.min(1, Math.sin(Math.PI * t) * 3.2);
        pts.push(p.addScaledVector(n, -0.035 + 0.055 * rise));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, radius, 12, false);
}

function centerRidge() {
    const t0 = 0.16;
    return ridge((t) => {
        const u = t * 2;
        return u < 1
            ? shellPoint(0, t0 + (Math.PI / 2 - t0) * u)
            : shellPoint(Math.PI, t0 + (Math.PI / 2 - t0) * (2 - u));
    }, 0.055);
}

function sideRidge(x) {
    const zMax = SZ * Math.sqrt(R * R - (x / SX) ** 2);
    return ridge((t) => {
        const z = zMax * Math.sin((t - 0.5) * Math.PI * 0.9);
        const rho = Math.hypot(x / SX, z / SZ) / R;
        const y = H * Math.pow(Math.max(0, 1 - Math.pow(rho, N)), 1 / N);
        return new THREE.Vector3(x, y, z);
    }, 0.034);
}

/* ---------------------------------------------------------------- textures */

function reflectiveTapeTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 64;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, "#e9ecef");
    grad.addColorStop(0.5, "#c9ced3");
    grad.addColorStop(1, "#dfe3e6");
    g.fillStyle = grad;
    g.beginPath();
    g.roundRect(2, 4, 508, 56, 10);
    g.fill();
    // retro-reflective micro-prism texture
    g.globalAlpha = 0.18;
    g.strokeStyle = "#8f979e";
    g.lineWidth = 1;
    for (let x = -64; x < 512; x += 7) {
        g.beginPath();
        g.moveTo(x, 4);
        g.lineTo(x + 56, 60);
        g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function heartStickerTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    const heart = (scale) => {
        g.save();
        g.translate(128, 136);
        g.scale(scale, scale);
        g.beginPath();
        g.moveTo(0, 70);
        g.bezierCurveTo(-92, 12, -96, -58, -48, -74);
        g.bezierCurveTo(-18, -84, 0, -58, 0, -44);
        g.bezierCurveTo(0, -58, 18, -84, 48, -74);
        g.bezierCurveTo(96, -58, 92, 12, 0, 70);
        g.closePath();
        g.restore();
    };
    // die-cut white border
    heart(1.18);
    g.fillStyle = "#f7f4ef";
    g.shadowColor = "rgba(0,0,0,0.25)";
    g.shadowBlur = 6;
    g.fill();
    g.shadowColor = "transparent";
    // champagne heart
    heart(0.98);
    const grad = g.createLinearGradient(60, 50, 190, 210);
    grad.addColorStop(0, "#e2c893");
    grad.addColorStop(0.5, "#c9a96e");
    grad.addColorStop(1, "#8a6f4d");
    g.fillStyle = grad;
    g.fill();
    // glossy highlight
    g.fillStyle = "rgba(255,255,255,0.45)";
    g.beginPath();
    g.ellipse(92, 92, 18, 10, -0.6, 0, Math.PI * 2);
    g.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function orientation(p, n, roll = 0) {
    const o = new THREE.Object3D();
    o.position.copy(p);
    o.lookAt(p.clone().add(n));
    o.rotateZ(roll);
    return o.rotation.clone();
}

/* ------------------------------------------------------------------- scene */

function buildHelmet() {
    const helmet = new THREE.Group();

    const blue = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#1b4fae"),
        roughness: 0.36,
        metalness: 0,
        clearcoat: 0.85,
        clearcoatRoughness: 0.2,
        side: THREE.DoubleSide,
    });
    const dark = new THREE.MeshStandardMaterial({ color: "#23282f", roughness: 0.6 });

    const shell = new THREE.Mesh(shellGeometry(), blue);
    shell.scale.set(SX, 1, SZ);
    helmet.add(shell);

    const { geometry: brimGeo, edge } = brimGeometry();
    helmet.add(new THREE.Mesh(brimGeo, blue));
    helmet.add(new THREE.Mesh(new THREE.TubeGeometry(edge, 260, 0.028, 10, true), blue));

    // rain gutter where the dome meets the brim
    const gutterPts = [];
    for (let i = 0; i < 128; i++) {
        const phi = (i / 128) * Math.PI * 2;
        gutterPts.push(new THREE.Vector3(Math.sin(phi) * (R * SX + 0.006), 0.03, Math.cos(phi) * (R * SZ + 0.006)));
    }
    helmet.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gutterPts, true), 200, 0.032, 10, true), blue));

    helmet.add(new THREE.Mesh(centerRidge(), blue));
    helmet.add(new THREE.Mesh(sideRidge(0.36), blue));
    helmet.add(new THREE.Mesh(sideRidge(-0.36), blue));

    // accessory slots on each side
    [-1, 1].forEach((side) => {
        const slot = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.13, 0.3, 3, 0.025), dark);
        slot.position.set(side * (R * SX + 0.01), 0.13, 0.06);
        helmet.add(slot);
    });

    // Decals need the shell's world matrix.
    helmet.updateMatrixWorld(true);

    const tapeMat = new THREE.MeshStandardMaterial({
        map: reflectiveTapeTexture(),
        metalness: 0.85,
        roughness: 0.3,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
    });
    [-1, 1].forEach((side) => {
        const p = shellPoint(side * (Math.PI / 2), 0.4);
        const decal = new THREE.Mesh(
            new DecalGeometry(shell, p, orientation(p, shellNormal(p)), new THREE.Vector3(1.05, 0.12, 0.35)),
            tapeMat
        );
        decal.renderOrder = 1;
        helmet.add(decal);
    });

    const stickerMat = new THREE.MeshStandardMaterial({
        map: heartStickerTexture(),
        roughness: 0.45,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
    });
    const sp = shellPoint(0.5, 0.55); // front-right, the side that faces the camera
    const sticker = new THREE.Mesh(
        new DecalGeometry(shell, sp, orientation(sp, shellNormal(sp), 0.25), new THREE.Vector3(0.34, 0.34, 0.4)),
        stickerMat
    );
    sticker.renderOrder = 2;
    helmet.add(sticker);

    return helmet;
}

/* --------------------------------------------------------------------- API */

export function createHelmet(container, { gsap, reduced }) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.opacity = "0";
    canvas.style.transition = "opacity 0.8s ease";
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.85;

    const sun = new THREE.DirectionalLight(0xfff1dd, 1.7);
    sun.position.set(-2.5, 5, 2.5);
    scene.add(sun);

    const camera = new THREE.PerspectiveCamera(26, 1.2, 0.1, 50);
    camera.position.set(0, 5.65, 4.55);
    camera.lookAt(0, 0.28, 0.12);

    // tilt (outer) -> yaw (inner) -> model
    const tilt = new THREE.Group();
    const yaw = new THREE.Group();
    tilt.add(yaw);
    yaw.add(buildHelmet());
    scene.add(tilt);

    const st = { spin: 0, hop: 0, lookX: 0, lookY: 0, tiltX: 0, tiltZ: 0 };
    const look = { x: 0, y: 0 };
    const dragEl = container.closest(".object__drag");
    let lastX = 0;
    let lastY = 0;

    function resize() {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe(container);
    resize();

    let visible = true;
    new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(container);

    let shown = false;
    function render(time) {
        if (!visible || document.hidden) return;

        // Dragging the object around rolls/spins the model with the movement.
        const x = dragEl ? gsap.getProperty(dragEl, "x") : 0;
        const y = dragEl ? gsap.getProperty(dragEl, "y") : 0;
        const dx = x - lastX;
        const dy = y - lastY;
        lastX = x;
        lastY = y;
        st.spin += dx * 0.012;

        const k = 0.1;
        st.tiltZ += (gsap.utils.clamp(-0.5, 0.5, -dx * 0.03) + look.x * -0.22 - st.tiltZ) * k;
        st.tiltX += (gsap.utils.clamp(-0.5, 0.5, dy * 0.03) + look.y * 0.3 - st.tiltX) * k;
        st.lookY += (look.x * 0.5 - st.lookY) * k;

        const idle = reduced ? 0 : Math.sin(time * 0.55) * 0.14;
        const bob = reduced ? 0 : Math.sin(time * 1.2) * 0.025;

        tilt.rotation.set(st.tiltX, 0, st.tiltZ);
        tilt.position.y = bob + st.hop;
        yaw.rotation.y = BASE_YAW + st.spin + idle + st.lookY;

        renderer.render(scene, camera);

        if (!shown) {
            shown = true;
            canvas.style.opacity = "1";
        }
    }
    gsap.ticker.add(render);

    return {
        // px, py in -0.5..0.5 relative to the object; (0, 0) resets
        look(px, py) {
            look.x = px;
            look.y = py;
        },
        spin() {
            gsap.to(st, { spin: st.spin + Math.PI * 2, duration: reduced ? 0.01 : 1.3, ease: "power3.inOut" });
            if (!reduced) gsap.to(st, { hop: 0.35, duration: 0.42, yoyo: true, repeat: 1, ease: "power2.out" });
        },
    };
}
