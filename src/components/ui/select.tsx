import * as React from "react";
import { Select as SelectPrimitive } from "@base-ui/react/select";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Select (Base UI), restyled to the modal's themed dropdown (.sel-btn
 * / .sel-list in assets/css/styles.css): 52px trigger with the same resting
 * border/ground as the text fields, chevron that rotates when open
 * ([data-popup-open] on the trigger — Base UI's name for Radix's
 * data-state="open"), frosted list (rgb(32 35 41/.96), blur, 1px line,
 * 6px padding), rows told apart by highlighted ground ([data-highlighted],
 * same attribute name as Radix) and by weight + the accent check on the
 * selected row ([data-selected] — Base UI's name for Radix's
 * [data-state="checked"]) — never an edge bar. All of that lives in
 * styles/estimate.css (.sel-btn/.sel-list/.sel-item); the classes below
 * mirror it so the primitive also reads correctly alone.
 * Base UI portals the popup (Positioner + Popup + List), flips it when it
 * does not fit below (the old script's .up behaviour) and handles
 * type-ahead, arrows and Escape closing only the list. Exit motion is
 * estimate.css's estMenuOut keyframes on the popup's [data-ending-style]
 * (the old .sel.closing rules, .14s cubic-bezier(.4,0,1,1), mirrored
 * translateY for [data-side="top"]); Base UI keeps the popup mounted
 * until that animation finishes.
 *
 * Base UI API notes vs Radix:
 *  - `items` (array of {value, label} or a value->label record) is the
 *    label registry: Select.Value renders the selected item's label from
 *    it, and the hidden form input takes its value from the same registry.
 *    Consumers must pass it (both current consumers do). ItemText inside
 *    each item remains load-bearing for type-ahead text matching — the
 *    Base UI analogue of the old Radix ItemText trap, where a missing
 *    ItemText broke value registration entirely (D1/D5).
 *  - value is string | null (null = no selection, placeholder shows);
 *    onValueChange receives string | null, so consumers map null to "".
 *  - Content is Portal > Positioner > Popup > List. alignItemWithTrigger
 *    is off so the popup edges align with the trigger like Radix's popper
 *    did, instead of Base UI's native-select item alignment.
 */
type SelectItems =
  | Record<string, React.ReactNode>
  | ReadonlyArray<{ label: React.ReactNode; value: string }>;

interface SelectProps {
  children?: React.ReactNode;
  items?: SelectItems;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: ((value: string | null) => void) | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  name?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  readOnly?: boolean | undefined;
  form?: string | undefined;
  id?: string | undefined;
}

function Select({ items, value, defaultValue, onValueChange, onOpenChange, ...props }: SelectProps) {
  return (
    <SelectPrimitive.Root
      data-slot="select"
      items={items}
      value={value}
      defaultValue={defaultValue}
      onValueChange={
        onValueChange
          ? (v) => onValueChange(v as string | null)
          : undefined
      }
      onOpenChange={onOpenChange ? (open) => onOpenChange(open) : undefined}
      {...props}
    />
  );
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
      <SelectPrimitive.Icon>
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
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Popup>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        alignItemWithTrigger={false}
        className="z-[210] outline-none"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            "sel-list relative z-[210] max-h-[260px] min-w-[var(--anchor-width)] overflow-y-auto rounded-[var(--box-radius)] border border-[var(--line)] bg-[rgb(32_35_41/0.96)] p-1.5 text-[var(--fg)] shadow-[0_18px_40px_rgb(0_0_0/0.45)] backdrop-blur-[18px] outline-none",
            className,
          )}
          {...props}
        >
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

function SelectItem({
  className,
  children,
  label,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      label={label ?? (typeof children === "string" ? children : undefined)}
      className={cn(
        "sel-item relative cursor-pointer px-[14px] py-3 pr-[42px] text-[length:var(--fs)] text-[var(--fg)] outline-none select-none data-highlighted:bg-[var(--card-h)] data-selected:font-semibold",
        className,
      )}
      {...props}
    >
      {/* ItemText is load-bearing, not decorative: Base UI reads the item's
          text from it for type-ahead matching, and (together with the
          Root's items registry) it is how the selected label reaches the
          trigger. Omitting it was the Radix D1/D5 trap — the trigger could
          never show the selected label and the value never registered. */}
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectTrigger, SelectValue, SelectContent, SelectItem };
