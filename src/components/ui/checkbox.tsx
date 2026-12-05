import * as React from "react";
import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Checkbox (Base UI), restyled to the modal's claim box (.chk input
 * in assets/css/styles.css): 22px square, 1.5px white/40 border, transparent
 * ground, accent fill + white check when checked. Base UI exposes the state
 * as data-checked / data-unchecked on the root span (estimate.css keys on
 * data-checked); the root also carries a data-state="checked|unchecked"
 * mirror because styles/subpages.css (outside this change's file scope)
 * still keys the contact-form claim row on the old Radix attribute name.
 * The check is the old stylesheet's inline SVG path, drawn as an element
 * instead of a background image (estimate.css also paints it as a
 * background-image on the checked box, as before).
 *
 * Base UI API notes vs Radix: onCheckedChange(checked: boolean, details)
 * (Radix passed boolean | "indeterminate"; consumers comparing === true
 * keep working unchanged), a hidden native <input> beside the span carries
 * id/name/form submission, and the root itself is the focusable
 * role="checkbox" element.
 */
type CheckboxProps = Omit<
  React.ComponentProps<typeof CheckboxPrimitive.Root>,
  "data-state"
>;

function Checkbox({ className, checked, indeterminate, ...props }: CheckboxProps) {
  const state = indeterminate ? "indeterminate" : checked ? "checked" : "unchecked";
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      {...({ "data-state": state } as Record<string, string>)}
      className={cn(
        "est-chk-box peer size-[22px] shrink-0 cursor-pointer rounded-[var(--box-radius)] border-[1.5px] border-white/40 bg-transparent outline-none focus-visible:outline-2 focus-visible:outline-[var(--sel)] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-checked:border-[var(--accent)] data-checked:bg-[var(--accent)]",
        className,
      )}
      checked={checked}
      indeterminate={indeterminate}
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
