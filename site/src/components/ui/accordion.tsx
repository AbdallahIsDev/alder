"use client";

import * as React from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Accordion (Radix), restyled onto today's FAQ look — no shadcn
 * default colours, shadows or radius. The project FAQ keeps its own classes:
 * the item is `.fi`, the trigger is `.q` (its "+" indicator and rotation come
 * from home.css, so no chevron icon is rendered) and the panel is `.a`.
 * Radix state is exposed as `data-state` ("open" / "closed") on the item and
 * panel instead of the old script's `.open` class; home.css carries both
 * selectors so the look and the grid-rows animation are unchanged. Radix
 * keeps `aria-expanded` / `aria-controls` wiring on the trigger (callers may
 * pass `type="single" collapsible` for the one-open-at-a-time behaviour, as
 * the old FAQ script had), and adds its keyboard arrow/Home/End navigation.
 */
function Accordion({
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Root>) {
  return <AccordionPrimitive.Root data-slot="accordion" {...props} />;
}

function AccordionItem({
  className,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Item>) {
  return (
    <AccordionPrimitive.Item
      data-slot="accordion-item"
      className={cn("fi", className)}
      {...props}
    />
  );
}

function AccordionTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Trigger>) {
  return (
    <AccordionPrimitive.Header className="contents">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn("q", className)}
        {...props}
      >
        {children}
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

function AccordionContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Content>) {
  return (
    <AccordionPrimitive.Content
      data-slot="accordion-content"
      className={cn("a", className)}
      {...props}
    >
      <div>{children}</div>
    </AccordionPrimitive.Content>
  );
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };
