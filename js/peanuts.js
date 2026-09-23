import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/*
   A peanut in its shell, modelled procedurally: a lathe with two bulbs and a
   pinched waist, then the shell's texture pressed in — raised lengthwise veins
   linked by broken cross-veins into a net, pitted hollows between them, fine
   grit, and a fibrous bump map. Veins are paler, pits darker.
*/

const VEINS = 10;

function hash3(x, y, z) {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return s - Math.floor(s);
}

// smooth 3D value noise (continuous across the lathe seam)
function noise3(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const fx = x - xi;
    const fy = y - yi;
    const fz = z - zi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const w = fz * fz * (3 - 2 * fz);
    const h = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
    const l = (a, b, t) => a + (b - a) * t;
    return l(
        l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v),
        l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v),
        w
    );
}

function shellRadius(y) {
    const s = Math.abs(y);
    if (s >= 0.62) return 0.5 * Math.sqrt(Math.max(0, 1 - ((s - 0.62) / 0.68) ** 2));
    return 0.37 + 0.13 * THREE.MathUtils.smoothstep(s, 0.04, 0.62);
}

function peanutGeometry(seed) {
    const pts = [];
    const steps = 180;
    for (let i = 0; i <= steps; i++) {
        const y = -1.3 + (2.6 * i) / steps;
        pts.push(new THREE.Vector2(Math.max(shellRadius(y), 0.001), y));
    }
    const geo = new THREE.LatheGeometry(pts, 160);

    const pos = geo.attributes.position;
    const colors = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const r = Math.hypot(v.x, v.z);
        if (r < 0.02) {
            colors.push(0.85, 0.84, 0.82);
            continue;
        }
        const phi = Math.atan2(v.z, v.x);
        const detail = Math.min(1, r / 0.3); // fade out toward the tips

        // lengthwise veins that wander a little
        const a = (phi / (Math.PI * 2)) * VEINS + 0.18 * Math.sin(v.y * 2.7 + seed);
        const along = Math.pow(1 - Math.abs(Math.sin(Math.PI * a)), 5);
        // broken cross-veins linking them into a net
        const b = v.y * 5.2 + 0.4 * Math.sin(phi * 3 + seed) + noise3(v.x * 3, v.y * 3, v.z * 3) * 0.8;
        const across =
            Math.pow(1 - Math.abs(Math.sin(Math.PI * b)), 6) *
            THREE.MathUtils.smoothstep(noise3(v.x * 2.2 + 7, v.y * 2.2, v.z * 2.2), 0.35, 0.65);
        const net = Math.max(along, across);
        // pitted hollows between the veins + fine grit
        const pits = noise3(v.x * 14 + seed, v.y * 14, v.z * 14);
        const grit = noise3(v.x * 40, v.y * 40 + seed, v.z * 40);

        const d = (0.03 * net - 0.024 * (1 - net) * pits + 0.006 * (grit - 0.5)) * detail;
        const k = (r + d) / r;
        pos.setXYZ(i, v.x * k, v.y, v.z * k);

        const c = 0.8 + 0.22 * net - 0.16 * (1 - net) * pits + 0.06 * (grit - 0.5);
        colors.push(c, c * 0.985, c * 0.955);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // lay it down with the lathe seam facing the table
    geo.rotateY(Math.PI);
    geo.rotateZ(Math.PI / 2);
    return geo;
}

// Short lengthwise fibres for a fine, papery shell grain.
function fibreTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#808080";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        const tone = Math.random() < 0.5 ? 60 : 200;
        g.strokeStyle = `rgba(${tone},${tone},${tone},0.35)`;
        g.lineWidth = 0.6 + Math.random();
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (Math.random() - 0.5) * 2, y + 3 + Math.random() * 10);
        g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
}

export function createPeanuts(container, { gsap, reduced, lite }) {
    const still = reduced || lite; // no idle bob on weak devices
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.25 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.opacity = "0";
    canvas.style.transition = "opacity 0.8s ease";
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.7;
    // low raking light so the net pattern casts little shadows
    const sun = new THREE.DirectionalLight(0xfff1dd, 2.1);
    sun.position.set(-3.5, 3.2, 2);
    scene.add(sun);

    const camera = new THREE.PerspectiveCamera(26, 1.2, 0.1, 50);
    camera.position.set(0, 5.2, 4.2);
    camera.lookAt(0, 0.1, 0);

    const shell = new THREE.MeshStandardMaterial({
        color: new THREE.Color("#c99d63"),
        roughness: 0.95,
        vertexColors: true,
        bumpMap: fibreTexture(),
        bumpScale: 1.5,
    });

    const tilt = new THREE.Group();
    const yaw = new THREE.Group();
    tilt.add(yaw);
    scene.add(tilt);

    const nut = new THREE.Mesh(peanutGeometry(0), shell);
    nut.scale.setScalar(1.12);
    nut.position.y = 0.56;
    nut.rotation.y = 0.55;
    yaw.add(nut);

    const st = { spin: 0, hop: 0 };
    const look = { x: 0, y: 0 };
    const dragEl = container.closest(".object__drag");
    let lastX = 0;
    let tiltZ = 0;
    let tiltX = 0;

    let lastKey = "";
    function resize() {
        lastKey = ""; // resizing clears the canvas, so draw again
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
    new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(container);

    gsap.ticker.add((time) => {
        if (!visible || document.hidden) return;
        const x = dragEl ? gsap.getProperty(dragEl, "x") : 0;
        const dx = x - lastX;
        lastX = x;
        st.spin += dx * 0.012;
        tiltZ += (gsap.utils.clamp(-0.5, 0.5, -dx * 0.03) - look.x * 0.22 - tiltZ) * 0.1;
        tiltX += (look.y * 0.3 - tiltX) * 0.1;

        tilt.rotation.set(tiltX, 0, tiltZ);
        tilt.position.y = (still ? 0 : Math.sin(time * 1.2) * 0.02) + st.hop;
        yaw.rotation.y = st.spin + (still ? 0 : Math.sin(time * 0.5) * 0.12) + look.x * 0.4;

        // only redraw when it actually moved
        const key = [tilt.rotation.x, tilt.rotation.z, tilt.position.y, yaw.rotation.y].map((n) => n.toFixed(4)).join();
        if (key === lastKey) return;
        lastKey = key;
        renderer.render(scene, camera);
        canvas.style.opacity = "1";
    });

    return {
        look(px, py) {
            look.x = px;
            look.y = py;
        },
        spin() {
            gsap.to(st, { spin: st.spin + Math.PI * 2, duration: reduced ? 0.01 : 1.3, ease: "power3.inOut" });
            if (!reduced) gsap.to(st, { hop: 0.3, duration: 0.42, yoyo: true, repeat: 1, ease: "power2.out" });
        },
    };
}
