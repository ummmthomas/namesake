import Link from "next/link";
import { HeartIcon } from "./icons";

export default function Brand({ href }: { href?: string }) {
  const inner = (
    <>
      <HeartIcon size={20} />
      Namesake
    </>
  );
  return href ? (
    <Link className="brand" href={href}>
      {inner}
    </Link>
  ) : (
    <div className="brand">{inner}</div>
  );
}
