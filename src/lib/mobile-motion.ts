/**
 * How the cot mobile moves. It's projected here rather than with CSS 3D, so each cord starts exactly on
 * the rim and nothing slices through anything else. Lengths are in em. The state lives outside React so
 * the mobile carries on, at the same angle and speed, when one screen replaces another.
 */
const R = 13; // hoop radius
const HOOP_Y = 4; // below the knot
const EYE_Y = 22; // eye level: we look up at the hoop, as a baby would
const DEPTH = 70;
const CRUISE = 13; // degrees a second

/** The largest a piece gets. Art is drawn this big and only ever scaled down, which keeps it sharp. */
export const NEAREST = DEPTH / (DEPTH - R);

export function project(degrees: number, radius = R) {
  const a = (degrees * Math.PI) / 180;
  const z = radius * Math.cos(a);
  const s = DEPTH / (DEPTH - z);
  return { x: radius * Math.sin(a) * s, y: EYE_Y + (HOOP_Y - EYE_Y) * s, z, s };
}

/** Transform and stacking for a piece tied to the rim at this angle, leaning outwards by `lean` degrees. */
export function place(degrees: number, lean = 0) {
  const { x, y, z, s } = project(degrees);
  return {
    transform: `translate(${x.toFixed(3)}em, ${y.toFixed(3)}em) rotate(${((-lean * x) / R).toFixed(3)}deg) scale(${(s / NEAREST).toFixed(4)})`,
    zIndex: Math.round(z) + 20,
  };
}

/** The rim as an SVG path. It's a circle turning in its own plane, so it never changes. */
export const HOOP = `M${Array.from({ length: 72 }, (_, i) => {
  const { x, y } = project(i * 5);
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}).join("L")}z`;

export const motion = {
  angle: 0,
  speed: CRUISE,
  push: 0, // extra speed being fed in, which dies away
  held: false, // under a finger
  size: 0, // the last rig's font size in px, so a change of size can be eased
};

/** Send it round: it gathers speed, then settles back to its usual drift. */
export function spin(push: number) {
  motion.push = Math.max(-520, Math.min(520, motion.push + push));
}

/** Advance by `dt` seconds. */
export function tick(dt: number) {
  if (motion.held) return;
  motion.push *= Math.exp(-dt / 0.8);
  motion.speed += (CRUISE + motion.push - motion.speed) * (1 - Math.exp(-dt / 0.28));
  motion.angle = (motion.angle + motion.speed * dt) % 360;
}

/** Speed makes the pieces fly out a little. */
export const lean = () => Math.min(Math.abs(motion.speed - CRUISE) / 260, 1) * 10;

export const stillness = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
