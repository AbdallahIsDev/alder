import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Button (cva variants + Radix Slot `asChild`), restyled onto the
 * project tokens only — no shadcn default colours, shadows or radius.
 *
 * Variant map (today's .btn in assets/css/styles.css):
 *  - default  .btn            cream ground, ink label, 36px accent arrow
 *                             square at the right edge (justify-between,
 *                             padding 0 6px 0 14px). The arrow square is
 *                             caller-supplied via children, as `.btn i`
 *                             is today; the component does not build it.
 *  - dark     .btn.dark       ink ground, white label, same square slot.
 *  - ghost    .btn.ghost      transparent, white label, white/15 hairline,
 *                             0 16px padding, weight 450, white/10 hover.
 *  - phone    .btn.phone      transparent, white label, white/15 hairline,
 *                             0 16px padding, gap 8px, weight 450, nowrap,
 *                             white/10 hover. Icon size is the caller's
 *                             (today .btn.phone svg is 22px, so callers pass
 *                             size-[22px]); the base rule sizes any svg
 *                             without a size-* class to 18px.
 *  - plain    (no arrow square) transparent, ink label, no border.
 *
 * Sizes: default 48px (--btn-h); header 44px (the header-context height,
 * padding per the old --btn-pad formula at 44px: right 4px, left 12px).
 * Font size is the fluid --fs token (header size floors at 16px).
 * Radius is the permanent 4px token. Focus is the 2px accent ring with a
 * 3px offset, as today.
 */
const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-3 rounded-[var(--radius)] border border-transparent font-body text-[length:var(--fs)] font-[550] whitespace-nowrap no-underline transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
  {
    variants: {
      variant: {
        default: "justify-between bg-cream pr-1.5 pl-[14px] text-ink",
        dark: "justify-between bg-ink pr-1.5 pl-[14px] text-white",
        ghost:
          "border-white/15 bg-transparent px-4 font-[450] text-white hover:bg-white/10",
        phone:
          "gap-2 border-white/15 bg-transparent px-4 font-[450] text-white hover:bg-white/10",
        plain: "justify-center bg-transparent px-4 text-ink",
      },
      size: {
        default: "h-12",
        header: "h-11 text-base pr-1 pl-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
