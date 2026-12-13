import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Shimmer placeholder. Animates opacity only; stilled by prefers-reduced-motion (globals.css). */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div aria-hidden="true" className={cn("animate-dash-pulse rounded-md bg-tint/[0.06] light:bg-tint/[0.08]", className)} {...props} />;
}
