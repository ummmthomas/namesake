import Brand from "./Brand";

export default function Loading() {
  return (
    <div className="page" aria-busy="true">
      <Brand />
      <div className="hero" style={{ alignItems: "center" }}>
        <p className="muted">Loading…</p>
      </div>
    </div>
  );
}
