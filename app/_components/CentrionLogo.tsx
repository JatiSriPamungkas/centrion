import Image from "next/image";
import { cn } from "@/lib/utils";

interface CentrionLogoProps {
  size?: number;
  className?: string;
  flipped?: boolean;
}

export function CentrionLogo({
  size = 50,
  className,
  flipped = false,
}: CentrionLogoProps) {
  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-[10px] bg-centrion-deep",
        className
      )}
      style={{ width: size, height: size }}
    >
      <Image
        src="/images/centrion-logo.webp"
        alt="Centrion Logo"
        width={size}
        height={size}
        priority
        className={cn(
          "size-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
          flipped && "-scale-x-100"
        )}
      />
    </div>
  );
}
