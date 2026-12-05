import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Checkbox (Radix), restyled to the modal's claim box (.chk input
 * in assets/css/styles.css): 22px square, 1.5px white/40 border, transparent
 * ground, accent fill + white check when checked ([data-state="checked"],
 * mirrored in styles/estimate.css). The check is the old stylesheet's inline
 * SVG path, drawn as an element instead of a background image.
 */
function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "est-chk-box peer size-[22px] shrink-0 cursor-pointer rounded-[var(--box-radius)] border-[1.5px] border-white/40 bg-transparent outline-none focus-visible:outline-2 focus-visible:outline-[var(--sel)] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-[var(--accent)] data-[state=checked]:bg-[var(--accent)]",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-items-center text-white"
      >
        <svg
          viewBox="0 0 18 18"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M4.5 9.5l3 3 6-7" />
        </svg>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
