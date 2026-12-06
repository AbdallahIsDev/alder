import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Dialog (Base UI), restyled to the estimate modal's dark look
 * (.est-scrim / .est-dialog / .est-x in assets/css/styles.css; see
 * styles/estimate.css for the ported rules):
 *  - backdrop: fixed inset, rgb(28 31 36/.5) with 14px backdrop blur;
 *  - popup: frosted dark panel (var(--bg) rgb(28 31 36/.74) + 26px blur,
 *    1px var(--line) edge, the old sheet's 0 30px 90px shadow), centred,
 *    width min(680px, 100% - 32px), max-height 100dvh - 32px;
 *  - close: the project rule — a 32px box (size-8) with a 16px icon
 *    (size-4) on every screen, pressed area grown by the .est-x::after
 *    rule in estimate.css (44px desktop, the box itself on phones).
 * Entrance/exit motion is the ported CSS transition in estimate.css,
 * keyed on Base UI's data-starting-style / data-ending-style attributes
 * (opacity .35s + transform .45s cubic-bezier(.2,.7,.2,1), the old
 * sheet's own values), so closing reverses opening and no animation
 * library is needed. The close button centres with flex, not grid:
 * Tailwind's `grid` utility collides with the home page's `.grid`
 * section class (home.css), which split this 32px box into two 16px
 * columns above 900px and pinned the icon left.
 *
 * Base UI API notes vs Radix: Overlay -> Backdrop, Content -> Popup,
 * onOpenAutoFocus/onCloseAutoFocus -> the popup's initialFocus/finalFocus
 * (pass a function returning false after focusing manually, as
 * EstimateModal does; its onPointerDownOutside/onInteractOutside dismissal
 * guard becomes disablePointerDismissal on the Root, which still leaves
 * Escape, scrim-click-free dismissal off, and the close button working).
 */
function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Backdrop>) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "est-scrim fixed inset-0 z-[200] bg-[rgb(28_31_36/0.5)] backdrop-blur-[14px]",
        className,
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeLabel = "Close",
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Popup> & {
  showCloseButton?: boolean;
  closeLabel?: string;
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn("est-dialog", className)}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close-button"
            aria-label={closeLabel}
            className="est-x absolute top-[22px] right-6 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--box-radius)] border-0 bg-transparent text-white opacity-55 transition-[background,opacity,transform] duration-200 outline-none hover:bg-white/5 hover:opacity-100 active:scale-[0.94] [&_svg]:size-4"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}

function DialogTitle({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title data-slot="dialog-title" {...props} />;
}

function DialogDescription({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description data-slot="dialog-description" {...props} />
  );
}

export {
  Dialog,
  DialogTrigger,
  DialogPortal,
  DialogClose,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
};
