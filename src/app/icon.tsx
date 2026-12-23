import { ImageResponse } from "next/og";
import AppMark from "@/components/AppMark";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(<AppMark px={512} />, size);
}
