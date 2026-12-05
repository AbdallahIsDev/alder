import * as React from "react";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Input, restyled to the estimate modal's field look (.f inputs in
 * assets/css/styles.css): 52px tall, 1px var(--ctl-line) resting border that
 * turns var(--sel) on focus, var(--field) ground, var(--fg) text, placeholder
 * white/55, error border var(--ctl-err) via aria-invalid, 4px radius token.
 * The matching rules also live in styles/estimate.css (.f input …) because the
 * old stylesheet styles fields by context; values here mirror them so the
 * primitive stands alone outside a .f wrapper too.
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-[52px] w-full min-w-0 max-w-full rounded-[var(--box-radius)] border border-[var(--ctl-line)] bg-[var(--field)] px-[14px] text-[var(--fg)] [font:400_var(--fs)_var(--f)] placeholder:text-white/55 focus:border-[var(--sel)] focus-visible:outline-none aria-[invalid=true]:border-[var(--ctl-err)] disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
