import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Scrolls horizontally inside its card, never the page. Focusable so keyboard users can scroll it. */
export function TableScroll({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "max-w-full overflow-x-auto rounded-lg border border-line focus-visible:outline-2 focus-visible:outline-cyan",
        className,
      )}
      {...props}
    />
  );
}

export function Table({ className, ...props }: ComponentProps<"table">) {
  return <table className={cn("w-full border-collapse text-left text-[13px]", className)} {...props} />;
}

export function THead({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn("bg-white/[0.03] text-xs text-muted", className)} {...props} />;
}

export function TH({ className, ...props }: ComponentProps<"th">) {
  return <th scope="col" className={cn("whitespace-nowrap px-2.5 py-2.5 font-medium", className)} {...props} />;
}

export function TR({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("border-t border-line", className)} {...props} />;
}

export function TD({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("whitespace-nowrap px-2.5 py-2 align-middle", className)} {...props} />;
}
