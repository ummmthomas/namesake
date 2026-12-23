import { CLOUD, HEART } from "./Felt";
import { MARK, SKY } from "@/lib/brand";

/** The felt heart from the cot mobile, hanging in the sky. For ImageResponse, so no CSS variables. */
export default function AppMark({ px }: { px: number }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: SKY.light }}>
      <svg width={px} height={px} viewBox="0 0 512 512">
        <path d={CLOUD} fill={MARK.white} transform="translate(-92 296) scale(3)" />
        <path d={CLOUD} fill={MARK.white} transform="translate(388 36) scale(2.5)" />
        <path d="M256 0V212" stroke={MARK.cord} strokeWidth="12" />
        <g transform="translate(256 284) rotate(-7) scale(4.9) translate(-40 -41)">
          <path d={HEART} fill={MARK.rose} />
          <path
            d={HEART}
            transform="translate(40 41) scale(.8) translate(-40 -41)"
            fill="none"
            stroke={MARK.white}
            strokeWidth="2.6"
            strokeDasharray="6 5"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
}
