import type { Metadata, Viewport } from "next";
import { Fraunces } from "next/font/google";
import { SKY } from "@/lib/brand";
import "./globals.css";

// Variable Fraunces with the SOFT axis: rounded, pillowy serifs for the names themselves.
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["SOFT", "opsz"] });

export const metadata: Metadata = {
  title: "Namesake — find a baby name together",
  description: "Swipe baby names with your partner. When you both love one, it's a match.",
  applicationName: "Namesake",
  appleWebApp: { title: "Namesake", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: SKY.light },
    { media: "(prefers-color-scheme: dark)", color: SKY.dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={fraunces.variable}>
      <body>{children}</body>
    </html>
  );
}
