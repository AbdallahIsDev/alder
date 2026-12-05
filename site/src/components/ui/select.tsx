import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Select (Radix), restyled to the modal's themed dropdown (.sel-btn
 * / .sel-list in assets/css/styles.css): 52px trigger with the same resting
 * border/ground as the text fields, chevron that rotates when open
 * ([data-state="open"]), frosted list (rgb(32 35 41/.96), blur, 1px line,
 * 6px padding), rows told apart by highlighted ground and by weight + the
 * accent check on the selected row ([data-state="checked"]) — never an edge
 * bar. All of that lives in styles/estimate.css (.sel-btn/.sel-list/.sel-item);
 * the classes below mirror it so the primitive also reads correctly alone.
 * Radix portals the content to <body>, flips it upward when it does not fit
 * below (the old script's .up behaviour) and handles type-ahead, arrows and
 * Escape closing only the list.
 */
function Select({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}

function SelectTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(
        "sel-btn flex h-[52px] w-full items-center justify-between gap-3 rounded-[var(--box-radius)] border border-[var(--ctl-line)] bg-[var(--field)] px-[14px] text-left text-[var(--fg)] [font:400_var(--fs)_var(--f)] cursor-pointer transition-colors hover:bg-[var(--card-h)] focus:border-[var(--sel)] focus-visible:outline-none aria-[invalid=true]:border-[var(--ctl-err)] disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M3 6l5 5 5-5" />
        </svg>
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

function SelectContent({
  className,
  children,
  position = "popper",
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        position={position}
        className={cn(
          "sel-list relative z-[210] max-h-[260px] min-w-[var(--radix-select-trigger-width)] overflow-y-auto rounded-[var(--box-radius)] border border-[var(--line)] bg-[rgb(32_35_41/0.96)] p-1.5 text-[var(--fg)] shadow-[0_18px_40px_rgb(0_0_0/0.45)] backdrop-blur-[18px]",
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport
          className={cn(
            position === "popper" &&
              "h-[var(--radix-select-content-available-height)] w-full min-w-[var(--radix-select-trigger-width)]",
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "sel-item relative cursor-pointer px-[14px] py-3 pr-[42px] text-[length:var(--fs)] text-[var(--fg)] outline-none select-none data-[highlighted]:bg-[var(--card-h)] data-[state=checked]:font-semibold",
        className,
      )}
      {...props}
    >
      {/* ItemText is load-bearing, not decorative: Radix registers the
          item's native <option> (for the bubble input) and portals the
          selected item's text into the trigger's value node ONLY through
          ItemText. Without it the bubble select has no real options, so
          setting its value reads back "" and its change handler calls
          onValueChange("") — resetting the controlled value — and the
          trigger can never show the selected label (this was D1/D5). */}
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectTrigger, SelectValue, SelectContent, SelectItem };
