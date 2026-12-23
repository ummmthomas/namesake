import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Namesake",
    short_name: "Namesake",
    description: "Swipe baby names with your partner. When you both love one, it's a match.",
    start_url: "/app",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F2F0F7",
    theme_color: "#F2F0F7",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
