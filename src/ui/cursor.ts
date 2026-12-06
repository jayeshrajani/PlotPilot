// Cursor follower + magnetic buttons (Shery.js-style), built on gsap because sheryjs does not bundle with Vite.
export async function initCursorFx(): Promise<() => void> {
  const { gsap } = await import("gsap");
  const dot = document.createElement("div");
  const ring = document.createElement("div");
  dot.className = "pp-cursor-dot";
  ring.className = "pp-cursor-ring";
  document.body.append(ring, dot);
  gsap.set([dot, ring], { xPercent: -50, yPercent: -50, opacity: 0 });

  const dx = gsap.quickTo(dot, "x", { duration: 0.12, ease: "power3" });
  const dy = gsap.quickTo(dot, "y", { duration: 0.12, ease: "power3" });
  const rx = gsap.quickTo(ring, "x", { duration: 0.55, ease: "expo" });
  const ry = gsap.quickTo(ring, "y", { duration: 0.55, ease: "expo" });

  let shown = false;
  let magnet: HTMLElement | null = null;

  const show = (v: boolean) => {
    if (v === shown) return;
    shown = v;
    gsap.to([dot, ring], { opacity: v ? 1 : 0, duration: 0.25, overwrite: "auto" });
  };

  const release = () => {
    if (!magnet) return;
    gsap.to(magnet, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1, 0.45)" });
    gsap.to(ring, { scale: 1, duration: 0.4, ease: "power3" });
    magnet = null;
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    dx(e.clientX);
    dy(e.clientY);
    rx(e.clientX);
    ry(e.clientY);
    const t = e.target instanceof Element ? e.target : null;
    // Hidden over the map so it never competes with map interaction.
    show(!!t?.closest("[data-cursor]"));
    const m = t?.closest<HTMLElement>("[data-magnet]") ?? null;
    if (m !== magnet) {
      release();
      if (m && !(m as HTMLButtonElement).disabled) {
        magnet = m;
        gsap.to(ring, { scale: 1.9, duration: 0.4, ease: "power3" });
      }
    }
    if (magnet) {
      const b = magnet.getBoundingClientRect();
      const s = Math.min(10, Math.max(4, b.width * 0.08));
      gsap.to(magnet, {
        x: ((e.clientX - b.left) / b.width - 0.5) * 2 * s,
        y: ((e.clientY - b.top) / b.height - 0.5) * 2 * s * 0.6,
        duration: 0.6,
        ease: "expo.out",
      });
    }
  };
  const onDown = () => gsap.to(dot, { scale: 0.5, duration: 0.15 });
  const onUp = () => gsap.to(dot, { scale: 1, duration: 0.3, ease: "back.out(3)" });
  const onLeave = () => {
    show(false);
    release();
  };

  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  return () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerup", onUp);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    release();
    dot.remove();
    ring.remove();
  };
}

export const cursorFxAllowed = () =>
  window.matchMedia("(pointer: fine) and (hover: hover)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
