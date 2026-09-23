// Little things lying on the table: drag them anywhere, click to play with them.
export function initObjects({ gsap, ScrollTrigger, Draggable, InertiaPlugin, reduced, finePointer, dragBounds, raise }) {
    const objects = gsap.utils.toArray(".object");

    objects.forEach((obj) => {
        const drag = obj.querySelector(".object__drag");
        const body = obj.querySelector(".object__body");
        const isHelmet = !!obj.querySelector("[data-3d]"); // 3D model: it turns itself
        let busy = false;

        gsap.set(body, { transformPerspective: 700 });

        // Hover: the image tilts toward the cursor like a real object catching light.
        // (The helmet is a real 3D model, so it turns itself instead.)
        if (finePointer && !reduced) {
            const rx = gsap.quickTo(body, "rotationX", { duration: 0.6, ease: "power3.out" });
            const ry = gsap.quickTo(body, "rotationY", { duration: 0.6, ease: "power3.out" });

            drag.addEventListener("pointermove", (e) => {
                const r = drag.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width - 0.5;
                const py = (e.clientY - r.top) / r.height - 0.5;
                if (isHelmet) {
                    obj.__helmet?.look(px, py);
                } else if (!busy) {
                    rx(-py * 26);
                    ry(px * 26);
                }
            });
            drag.addEventListener("pointerleave", () => {
                if (isHelmet) {
                    obj.__helmet?.look(0, 0);
                } else if (!busy) {
                    rx(0);
                    ry(0);
                }
            });
        }

        Draggable.create(drag, {
            type: "x,y",
            bounds: dragBounds,
            inertia: true,
            edgeResistance: 0.8,
            minimumMovement: 4,
            zIndexBoost: false,
            onPress() {
                raise(obj);
            },
            onDragStart() {
                obj.classList.add("is-lifted");
                gsap.to(body, { scale: 1.08, duration: 0.3, ease: "power2.out", overwrite: "auto" });
            },
            onDrag() {
                gsap.to(drag, {
                    rotation: gsap.utils.clamp(-14, 14, InertiaPlugin.getVelocity(drag, "x") * 0.008),
                    duration: 0.45,
                    ease: "power2.out",
                    overwrite: "auto",
                });
            },
            onDragEnd() {
                obj.classList.remove("is-lifted");
                gsap.to(body, { scale: 1, duration: 0.6, ease: "back.out(2.2)", overwrite: "auto" });
                gsap.to(drag, { rotation: 0, duration: 1.3, ease: "elastic.out(1, 0.4)", overwrite: "auto" });
            },
            onClick() {
                if (isHelmet) {
                    obj.__helmet?.spin();
                    return;
                }
                if (busy) return;
                // "Inspect": toss it over like the in-game inspect animation.
                busy = true;
                gsap.timeline({ onComplete: () => (busy = false) })
                    .to(body, { rotationX: 0, rotationY: 0, duration: 0.2 })
                    .to(body, { rotationX: 360, duration: reduced ? 0.01 : 1.1, ease: "power3.inOut" })
                    .to(body, { scale: 1.12, duration: 0.5, yoyo: true, repeat: 1, ease: "power2.inOut" }, 0.2)
                    .set(body, { rotationX: 0 });
            },
        });
    });
}
