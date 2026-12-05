import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Dialog (Radix), restyled to the estimate modal's dark look
 * (.est-scrim / .est-dialog / .est-x in assets/css/styles.css; see
 * styles/estimate.css for the ported rules):
 *  - overlay: fixed inset, rgb(28 31 36/.5) with 14px backdrop blur;
 *  - content: frosted dark panel (var(--bg) rgb(28 31 36/.74) + 26px blur,
 *    1px var(--line) edge, the old sheet's 0 30px 90px shadow), centred,
 *    width min(680px, 100% - 32px), max-height 100dvh - 32px;
 *  - close: the project rule — a 32px box (size-8) with a 16px icon
 *    (size-4) on every screen, pressed area grown by the .est-x::after
 *    rule in estimate.css (44px desktop, the box itself on phones).
 * Entrance motion is the ported CSS keyframes in estimate.css
 * (estFadeIn on the overlay, estDialogIn on the content), so no
 * animation library is needed.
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
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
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
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean;
  closeLabel?: string;
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn("est-dialog", className)}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close-button"
            aria-label={closeLabel}
            className="est-x absolute top-[22px] right-6 grid size-8 shrink-0 cursor-pointer place-items-center rounded-[var(--box-radius)] border-0 bg-transparent text-white opacity-55 transition-[background,opacity,transform] duration-200 outline-none hover:bg-white/5 hover:opacity-100 active:scale-[0.94] [&_svg]:size-4"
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
      </DialogPrimitive.Content>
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
