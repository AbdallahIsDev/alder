import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion";

/*
 * The FAQ accordion proper (shadcn/Base UI, see ui/accordion.tsx), rendered as
 * its own React island inside FaqHome.astro — Astro-rendered children do not
 * share React context with a client:load parent, so the items are mapped
 * here from props instead. Behaviour: one item open at a time
 * (multiple={false}), first open initially (defaultValue is an array in
 * Base UI), clicking the open item closes it; aria-expanded on each .q.
 */
export interface FaqItem {
  value: string;
  question: string;
  answer: string;
}

export default function FaqAccordion({ items }: { items: FaqItem[] }) {
  return (
    <Accordion
      multiple={false}
      defaultValue={["faq-1"]}
      keepMounted
      className="faq-list"
    >
      {items.map((it) => (
        <AccordionItem key={it.value} value={it.value}>
          <AccordionTrigger>{it.question}</AccordionTrigger>
          {/* keepMounted: every answer ships in the server HTML (closed ones
              hidden), as baseline — Base UI would otherwise mount a panel
              only once opened. */}
          <AccordionContent keepMounted>
            <p>{it.answer}</p>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
