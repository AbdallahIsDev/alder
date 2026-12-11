import * as React from "react";

import { cn } from "@/lib/utils";

/*
 * Label (native <label> — Base UI has no label primitive), restyled to the
 * modal field labels (.f>label in assets/css/styles.css): 500 weight at the
 * fluid --fs size, modal --fg on the dark dialog. estimate.css carries the
 * same rule in context; this keeps the primitive correct on its own.
 * Same public API as the former Radix wrapper: htmlFor, id, className and
 * every native label attribute pass through.
 */
function Label({
  className,
  ...props
}: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "text-[length:var(--fs)] font-medium text-[var(--fg)] select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
