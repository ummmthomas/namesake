"use client";
import { useLayoutEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Bunny, Cloud, Duck, FELT, Heart, Moon, NameTag, Star } from "./Felt";
import { haptic } from "@/lib/haptics";
import { HOOP, lean, motion, place, project, spin, stillness, tick } from "@/lib/mobile-motion";

const initialOf = (name: string | null | undefined) => (name ?? "").trim().charAt(0).toUpperCase();

interface Piece {
  is: string; // changes when the art does
  len: number; // cord length, in em
  tie: number; // how far down the shape the cord meets it
  art: ReactNode;
}

const angleOf = (i: number) => i * 60 - 60;
const CORDS = [0, 2, 4]; // the pieces whose spots on the rim also hold the hoop up

// What hung in each spot last, so a change of art can flip from the old to the new, even across screens.
const hung: { is: string; art: Element }[] = [];

/**
 * A cot mobile that never stops turning. Felt pieces hang from a wooden hoop. You are the star; your partner
 * is the cloud, an empty outline until they're chosen. With `names`, up to three name tags hang in place of
 * the star, cloud and duck. Drag, flick or tap to turn it. Decorative.
 */
export default function CotMobile({ me, partner, names = [] }: { me: string; partner?: string | null; names?: string[] }) {
  const cot = useRef<HTMLDivElement>(null);
  const rig = useRef<HTMLDivElement>(null);
  const drag = useRef({ x: 0, t: 0, v: 0, moved: 0 });

  const mine = initialOf(me);
  const theirs = initialOf(partner);
  const pieces: Piece[] = [
    { is: `star${mine}`, len: 10, tie: 1.5, art: <Star initial={mine} /> },
    { is: "heart", len: 5, tie: 3.4, art: <Heart /> },
    { is: `cloud${theirs}`, len: 19, tie: 2.2, art: <Cloud initial={theirs || null} /> },
    { is: "moon", len: 9, tie: 2, art: <Moon /> },
    { is: "duck", len: 15, tie: 2, art: <Duck /> },
    { is: "bunny", len: 7.5, tie: 4.2, art: <Bunny /> },
  ];
  names.slice(0, 3).forEach((name, i) => {
    pieces[i * 2] = { ...pieces[i * 2], is: name, tie: 2, art: <NameTag name={name} felt={FELT[i]} /> };
  });

  // Turn it.
  useLayoutEffect(() => {
    const el = rig.current!;
    const hangs = [...el.querySelectorAll<HTMLElement>(".hang")];
    const cords = [...el.querySelectorAll(".cords line")];
    let zoom = 1; // eases the rig between sizes when the sky grows or shrinks

    const draw = () => {
      const out = lean();
      hangs.forEach((h, i) => {
        const { transform, zIndex } = place(angleOf(i) + motion.angle, out);
        h.style.transform = transform;
        if (h.style.zIndex !== `${zIndex}`) h.style.zIndex = `${zIndex}`;
      });
      cords.forEach((c, i) => {
        const { x, y } = project(angleOf(CORDS[i]) + motion.angle);
        c.setAttribute("x2", x.toFixed(3));
        c.setAttribute("y2", y.toFixed(3));
      });
      el.style.transform = zoom === 1 ? "" : `scale(${zoom.toFixed(4)})`;
    };

    const still = stillness();
    const fit = new ResizeObserver(() => {
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (motion.size && !still) zoom *= motion.size / size;
      motion.size = size;
      draw();
    });
    fit.observe(cot.current!);
    draw();

    let frame = 0;
    let last = 0;
    const loop = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      tick(dt);
      zoom += (1 - zoom) * (1 - Math.exp(-dt / 0.13));
      if (Math.abs(1 - zoom) < 0.001) zoom = 1;
      draw();
      frame = requestAnimationFrame(loop);
    };
    if (!still) frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      fit.disconnect();
    };
  }, []);

  // Flip a piece over when what's on it changes.
  const arts = pieces.map((p) => p.is).join();
  useLayoutEffect(() => {
    rig.current!.querySelectorAll(".sway").forEach((sway, i) => {
      const art = sway.querySelector(".art")!;
      const is = art.getAttribute("data-is")!;
      const old = hung[i];
      hung[i] = { is, art };
      if (!old || old.is === is || old.art === art || stillness()) return;
      const wait = 180 + i * 50;
      sway.append(old.art);
      old.art.classList.add("was");
      old.art.animate([{ transform: "none" }, { transform: "scaleX(0)" }], { delay: wait, duration: 200, easing: "ease-in", fill: "both" }).onfinish = () => old.art.remove();
      art.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { delay: wait + 200, duration: 420, easing: "cubic-bezier(.2,.9,.3,1.4)", fill: "backwards" });
    });
  }, [arts]);

  const release = (e: PointerEvent) => {
    if (!motion.held) return;
    motion.held = false;
    const d = drag.current;
    if (d.moved < 6) {
      haptic(6);
      spin(200);
    } else if (e.timeStamp - d.t < 80) {
      motion.speed = Math.max(-520, Math.min(520, d.v));
      spin(motion.speed);
    }
  };

  return (
    <div
      className="cot"
      aria-hidden
      ref={cot}
      onPointerDown={(e) => {
        if (stillness()) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        motion.held = true;
        motion.push = 0;
        drag.current = { x: e.clientX, t: e.timeStamp, v: 0, moved: 0 };
      }}
      onPointerMove={(e) => {
        if (!motion.held) return;
        const d = drag.current;
        const by = (e.clientX - d.x) * 0.45;
        const dt = Math.max(e.timeStamp - d.t, 1) / 1000;
        motion.angle += by;
        d.v = d.v * 0.6 + (by / dt) * 0.4;
        d.moved += Math.abs(e.clientX - d.x);
        d.x = e.clientX;
        d.t = e.timeStamp;
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div className="rig" ref={rig}>
        <svg className="hoop" viewBox="-20 0 40 10">
          <g className="cords">
            {CORDS.map((i) => {
              const { x, y } = project(angleOf(i));
              return <line key={i} x1="0" y1="0" x2={x.toFixed(3)} y2={y.toFixed(3)} />;
            })}
          </g>
          <path className="wood" d={HOOP} />
          <path className="grain" d={HOOP} />
        </svg>
        {pieces.map((p, i) => (
          <div className="hang" key={i} style={place(angleOf(i))}>
            <div className="sway" style={{ "--len": `${p.len}em`, "--tie": `${p.tie}em`, animationDelay: `${i * -1.3}s`, animationDuration: `${3.4 + (i % 3) * 0.5}s` } as CSSProperties}>
              <svg className="art" key={p.is} data-is={p.is} viewBox="-40 0 160 80">
                {p.art}
              </svg>
            </div>
            <i className="knot" />
          </div>
        ))}
      </div>
    </div>
  );
}
