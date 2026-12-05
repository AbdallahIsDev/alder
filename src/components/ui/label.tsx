import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Label (Radix), restyled to the modal field labels (.f>label in
 * assets/css/styles.css): 500 weight at the fluid --fs size, modal --fg on
 * the dark dialog. estimate.css carries the same rule in context; this keeps
 * the primitive correct on its own.
 */
function Label({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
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
