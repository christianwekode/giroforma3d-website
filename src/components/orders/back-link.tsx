import Link from "next/link";
import { textLink } from "@/components/ui/button";
import { ChevronLeftIcon } from "@/components/ui/icons";

export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="flex items-center gap-1 self-start">
      <ChevronLeftIcon width={20} height={20} />
      <span className={textLink}>{children}</span>
    </Link>
  );
}
