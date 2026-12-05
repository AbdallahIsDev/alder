import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion";

/*
 * The FAQ accordion proper (shadcn/Radix, see ui/accordion.tsx), rendered as
 * its own React island inside FaqHome.astro — Astro-rendered children do not
 * share React context with a client:load parent, so the items are mapped
 * here from props instead. Behaviour: one item open at a time, first open
 * initially, clicking the open item closes it; aria-expanded on each .q.
 */
export interface FaqItem {
  value: string;
  question: string;
  answer: string;
}

export default function FaqAccordion({ items }: { items: FaqItem[] }) {
  return (
    <Accordion type="single" collapsible defaultValue="faq-1" className="faq-list">
      {items.map((it) => (
        <AccordionItem key={it.value} value={it.value}>
          <AccordionTrigger>{it.question}</AccordionTrigger>
          {/* forceMount: every answer ships in the server HTML (closed ones
              hidden), as baseline — Radix Presence would otherwise mount a
              panel only once opened. */}
          <AccordionContent forceMount>
            <p>{it.answer}</p>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
