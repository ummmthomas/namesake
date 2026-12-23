/** Two tilted name cards with a heart: the swipe deck, at icon size. For ImageResponse. */
export default function AppMark({ px }: { px: number }) {
  const u = px / 512;
  const card = { position: "absolute" as const, width: 230 * u, height: 300 * u, borderRadius: 34 * u };
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#221D33" }}>
      <div style={{ ...card, background: "#4B4366", transform: `translate(${-40 * u}px, ${6 * u}px) rotate(-12deg)` }} />
      <div style={{ ...card, background: "#F2F0F7", transform: `translate(${24 * u}px, 0px) rotate(8deg)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width={120 * u} height={120 * u} viewBox="0 0 24 24">
          <path fill="#EC4466" d="M12 21s-7.5-4.6-9.5-9.3C1.1 8.4 3.2 4.5 7 4.5c2.1 0 3.6 1.1 5 2.9 1.4-1.8 2.9-2.9 5-2.9 3.8 0 5.9 3.9 4.5 7.2C19.5 16.4 12 21 12 21z" />
        </svg>
      </div>
    </div>
  );
}
