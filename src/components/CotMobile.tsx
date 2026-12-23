"use client";
import { useLayoutEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { haptic } from "@/lib/haptics";
import { HOOP, lean, motion, place, project, spin, stillness, tick } from "@/lib/mobile-motion";

const HEART = "M40 69s-25-15.3-31.7-31C3.7 27 10.7 14 23.3 14c7 0 12 3.7 16.7 9.7C44.7 17.7 49.7 14 56.7 14c12.6 0 19.6 13 15 24C65 53.7 40 69 40 69z";
const STAR = "M40 12 50.6 27.4 68.5 32.7 57.1 47.6 57.6 66.3 40 60 22.4 66.3 22.9 47.6 11.5 32.7 29.4 27.4z";
const CLOUD = "M22 60a15 15 0 0 1-1-30 20 20 0 0 1 38-3 16.5 16.5 0 0 1 1 33z";
const MOON = "M52 12a30 30 0 1 0 16 44A25 25 0 0 1 52 12z";

/** Running stitch just inside a felt shape's edge. */
const Stitch = ({ d, k = 0.82 }: { d: string; k?: number }) => (
  <path className="stitch" d={d} transform={`translate(40 41) scale(${k}) translate(-40 -41)`} />
);
const Letter = ({ children, y = 52 }: { children: ReactNode; y?: number }) => (
  <text className="letter" x="40" y={y} textAnchor="middle">
    {children}
  </text>
);
/** Two closed, sleepy eyes. */
const Eyes = ({ x, y, gap }: { x: number; y: number; gap: number }) => (
  <path className="eyes" d={`M${x - gap - 3} ${y}q3 3.5 6 0M${x + gap - 3} ${y}q3 3.5 6 0`} />
);

const Star = ({ initial }: { initial: string }) => (
  <>
    <path d={STAR} fill="#FFB48F" stroke="#FFB48F" strokeWidth="11" strokeLinejoin="round" />
    <Stitch d={STAR} k={0.98} />
    <Letter y={51}>{initial}</Letter>
  </>
);
const Cloud = ({ initial }: { initial: string | null }) =>
  initial ? (
    <g className="cloud">
      <path d={CLOUD} fill="#fff" />
      <Stitch d={CLOUD} />
      <Letter>{initial}</Letter>
    </g>
  ) : (
    <path className="vacant" d={CLOUD} />
  );
const Heart = () => (
  <>
    <path d={HEART} fill="#F58AA5" />
    <Stitch d={HEART} />
  </>
);
const Moon = () => (
  <>
    <path d={MOON} fill="#C3B1F2" stroke="#C3B1F2" strokeWidth="4" strokeLinejoin="round" />
    <Eyes x={27} y={42} gap={7} />
    <circle cx="17" cy="49" r="3.5" fill="#F58AA5" opacity=".7" />
    <circle cx="36" cy="49" r="3.5" fill="#F58AA5" opacity=".7" />
  </>
);
const Duck = () => (
  <g transform="translate(-10)">
    <ellipse cx="68" cy="31" rx="9" ry="4.5" fill="#F2893D" />
    <path d="M8 40c6 5 12 5 20 3 6-2 11-4 13-9a16 16 0 1 1 25 5c5 17-6 31-26 31C20 70 8 58 8 40z" fill="#FFD766" />
    <path className="stitch" d="M24 53c5 8 18 8 23-2" />
    <path className="eyes" d="M54 27q3 3.5 6 0" />
    <circle cx="52" cy="34" r="3.5" fill="#F2893D" opacity=".45" />
  </g>
);
const Bunny = () => (
  <>
    <g fill="#FFF6F2">
      <ellipse cx="29" cy="21" rx="8" ry="19" transform="rotate(-9 29 21)" />
      <ellipse cx="51" cy="21" rx="8" ry="19" transform="rotate(9 51 21)" />
      <ellipse cx="40" cy="53" rx="25" ry="22" />
    </g>
    <ellipse cx="29" cy="22" rx="3.5" ry="12" fill="#FBC3CF" transform="rotate(-9 29 22)" />
    <ellipse cx="51" cy="22" rx="3.5" ry="12" fill="#FBC3CF" transform="rotate(9 51 22)" />
    <Eyes x={40} y={50} gap={10} />
    <ellipse cx="40" cy="57" rx="3" ry="2.2" fill="#E8718E" />
    <circle cx="23" cy="59" r="4" fill="#FBC3CF" />
    <circle cx="57" cy="59" r="4" fill="#FBC3CF" />
  </>
);

const FELT = ["#FFB48F", "#A9DCC0", "#FFD766"];
/** A felt label with a whole name on it. */
const NameTag = ({ name, felt }: { name: string; felt: string }) => {
  const w = name.length * 12 + 28;
  return (
    <>
      <rect x={40 - w / 2} y="12" width={w} height="46" rx="20" fill={felt} />
      <rect className="stitch" x={45 - w / 2} y="17" width={w - 10} height="36" rx="15" />
      <text className="letter tag" x="40" y="43" textAnchor="middle">
        {name}
      </text>
    </>
  );
};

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
