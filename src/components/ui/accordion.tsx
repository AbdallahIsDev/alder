import * as React from "react";
import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";

import { cn } from "@/lib/utils";

/*
 * shadcn/ui Accordion (Base UI), restyled onto today's FAQ look — no shadcn
 * default colours, shadows or radius. The project FAQ keeps its own classes:
 * the item is `.fi`, the trigger is `.q` (its "+" indicator and rotation come
 * from home.css, so no chevron icon is rendered) and the panel is `.a`.
 * Base UI exposes the open state as `data-open` on the item, header, trigger
 * and panel (home.css keys on `.fi[data-open]`); the trigger keeps
 * `aria-expanded` / `aria-controls` wiring. One-open-at-a-time is Base UI's
 * default (`multiple={false}`); `defaultValue` is now an array of values.
 * `keepMounted` on the root (or the panel) renders every panel in the server
 * HTML, closed ones hidden — the Base UI equivalent of Radix's forceMount.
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
}: React.ComponentProps<typeof AccordionPrimitive.Panel>) {
  return (
    <AccordionPrimitive.Panel
      data-slot="accordion-content"
      className={cn("a", className)}
      {...props}
    >
      <div>{children}</div>
    </AccordionPrimitive.Panel>
  );
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };
