/* eslint-disable @next/next/no-img-element */
export default function Avatar({ name, url, size, ghost }: { name?: string | null; url?: string | null; size?: "lg"; ghost?: boolean }) {
  const initial = (name ?? "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <span className={`av${size ? " " + size : ""}${ghost ? " ghost" : ""}`} aria-hidden>
      {url ? <img src={url} alt="" referrerPolicy="no-referrer" /> : ghost ? "+" : initial}
    </span>
  );
}
