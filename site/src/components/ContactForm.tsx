import * as React from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  estimateDeliver,
  type EstimateCollected,
} from "@/lib/estimateDeliver";

/*
 * ContactForm — port of lib/components.js contactForm() + contactFormScript()
 * (the old builder's plain contact form on /contact/). Behaviour map
 * (old -> here):
 *  - same fields in the same DOM order (name, phone, zip, service, home,
 *    timing, age, email, notes, claim, website honeypot) with the template's
 *    ids (cf-*), names, option values and copy;
 *  - validation identical to the old script: every value trimmed, checks in
 *    the old order (name length>=2, phone >=10 digits, ZIP ^\d{5}$,
 *    service/home/age/timing chosen, email empty-or-regex, notes <=2000),
 *    only the FIRST bad field shows its formErr* message and takes focus;
 *    errors clear at the start of each submit (no per-input re-check — that
 *    is the modal's behaviour, not this form's);
 *  - honeypot filled -> fake sent, no request (the old script's only
 *    fake-sent rule for this form; unlike the modal there is no elapsed<2s
 *    rule — elapsed is still collected from mount so the payload keys match
 *    the modal's exactly);
 *  - send via estimateDeliver(data, slug) from lib/estimateDeliver.ts (the
 *    old window.estimateDeliver); held (200 held:true) -> held block,
 *    body.unavailable -> unavailable block, success -> sent block, each
 *    hiding the form, focusing its heading and scrolling to it;
 *  - a server errors object maps every entry under its field and focuses
 *    the first key the server sent (old script order = object key order);
 *    anything else shows the generic alert (formErrorTitle / Before /
 *    phone-link / After) and focuses it; the button reads formSendingLabel
 *    and is disabled while sending, restored on failure.
 *
 * SSR / no-JS: the first render (server + hydration) is the old form
 * verbatim — native inputs/selects/checkbox with the template's names,
 * values and required/maxlength attrs, posting urlencoded to /api/lead.
 * After mount the selects and claim box swap to the shadcn Radix
 * primitives (EstimateModal's pattern), restyled to the light
 * contact-form look by the .contact-form rules in styles/subpages.css;
 * the swap is behaviour-neutral (same names/values, controlled by the
 * same state) and keeps a JS-disabled submission working exactly like
 * the old builder's form. The age option VALUES stay the template's
 * fixed English strings ('Under 10 years', …), as in contactForm(),
 * even though their labels come from copy.
 */

interface ContactFormProps {
  copy: Record<string, string>;
  slug: string;
  phone: string;
  tel: string;
}

type FieldKey =
  | "name"
  | "phone"
  | "zip"
  | "service"
  | "home"
  | "age"
  | "timing"
  | "email"
  | "notes";

type Phase = "edit" | "sent" | "held" | "unavailable";

interface LeadErrorShape {
  status?: number;
  body?: { errors?: Record<string, string>; unavailable?: boolean };
}

/* validation / message order in the old script */
const FIELD_ORDER: FieldKey[] = [
  "name",
  "phone",
  "zip",
  "service",
  "home",
  "age",
  "timing",
  "email",
  "notes",
];
const cap = (k: FieldKey) => k.charAt(0).toUpperCase() + k.slice(1);
/* template age values (lib/components.js contactForm select('age', …)) */
const AGE_VALUES = ["Under 10 years", "10 to 20 years", "Over 20 years", "Not sure"];

export default function ContactForm({ copy, slug, phone, tel }: ContactFormProps) {
  const t = (k: string) => copy[k] ?? "";

  const SERVICE_OPTIONS = [
    { value: "replacement", label: t("service1Title") },
    { value: "storm", label: t("service2Title") },
    { value: "repair", label: t("service3Title") },
    { value: "unsure", label: t("service4Title") },
  ];
  const HOME_OPTIONS = [
    { value: "house", label: t("formHome1") },
    { value: "multi", label: t("formHome2") },
    { value: "commercial", label: t("formHome3") },
    { value: "other", label: t("formHome4") },
  ];
  const TIMING_OPTIONS = [
    { value: "asap", label: t("formTiming1") },
    { value: "month", label: t("formTiming2") },
    { value: "quarter", label: t("formTiming3") },
    { value: "planning", label: t("formTiming4") },
  ];
  const AGE_OPTIONS = AGE_VALUES.map((value, i) => ({
    value,
    label: t(`formAge${i + 1}`),
  }));

  interface Values {
    name: string;
    phone: string;
    zip: string;
    service: string;
    home: string;
    timing: string;
    age: string;
    email: string;
    notes: string;
    claim: boolean;
    website: string;
  }
  const INITIAL: Values = {
    name: "",
    phone: "",
    zip: "",
    service: "",
    home: "",
    timing: "",
    age: "",
    email: "",
    notes: "",
    claim: false,
    website: "",
  };

  const [values, setValues] = React.useState<Values>(INITIAL);
  const [errors, setErrors] = React.useState<Partial<Record<FieldKey, string>>>({});
  const [sending, setSending] = React.useState(false);
  const [showAlert, setShowAlert] = React.useState(false);
  const [phase, setPhase] = React.useState<Phase>("edit");
  /* native controls until mounted (see header), then shadcn Radix */
  const [mounted, setMounted] = React.useState(false);

  const formRef = React.useRef<HTMLFormElement | null>(null);
  const alertRef = React.useRef<HTMLDivElement | null>(null);
  const headingRefs = React.useRef<Partial<Record<Phase, HTMLHeadingElement | null>>>({});
  const blockRefs = React.useRef<Partial<Record<Phase, HTMLDivElement | null>>>({});
  const openedAtRef = React.useRef(Date.now());
  const valuesRef = React.useRef(values);
  valuesRef.current = values;
  const sendingRef = React.useRef(sending);
  sendingRef.current = sending;

  React.useEffect(() => {
    setMounted(true);
  }, []);

  /* the generic alert takes focus when it appears (old box.focus()) */
  React.useEffect(() => {
    if (showAlert) alertRef.current?.focus({ preventScroll: true });
  }, [showAlert]);

  /* finish(): heading focus, then scroll the answer block to the top */
  React.useEffect(() => {
    if (phase === "edit") return;
    headingRefs.current[phase]?.focus({ preventScroll: true });
    blockRefs.current[phase]?.scrollIntoView({ block: "start" });
  }, [phase]);

  const setField = (k: keyof Values, v: string) => {
    setValues((prev) => ({ ...prev, [k]: v }));
  };

  const focusField = (k: string) => {
    document.getElementById(`cf-${k}`)?.focus({ preventScroll: true });
  };

  const errProps = (k: FieldKey) => ({
    "aria-describedby": `cf-err-${k}`,
    "aria-invalid": errors[k] ? true : undefined,
  });

  /* old collect: FormData values trimmed, claim from the checkbox */
  const collect = (): EstimateCollected => {
    const v = valuesRef.current;
    const trim = (s: string) => s.trim();
    return {
      service: trim(v.service),
      zip: trim(v.zip),
      home: trim(v.home),
      age: trim(v.age),
      timing: trim(v.timing),
      name: trim(v.name),
      phone: trim(v.phone),
      email: trim(v.email),
      notes: trim(v.notes),
      claim: !!v.claim,
      website: trim(v.website),
      elapsed: Date.now() - openedAtRef.current,
    };
  };

  const finish = (kind: Exclude<Phase, "edit">) => {
    setSending(false);
    setPhase(kind);
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sendingRef.current) return;
    setErrors({});
    setShowAlert(false);
    const d = collect();
    let bad: FieldKey | null = null;
    const need = (n: FieldKey, ok: boolean) => {
      if (!ok && !bad) bad = n;
    };
    need("name", d.name.length >= 2);
    need("phone", d.phone.replace(/\D/g, "").length >= 10);
    need("zip", /^\d{5}$/.test(d.zip));
    need("service", !!d.service);
    need("home", !!d.home);
    need("age", !!d.age);
    need("timing", !!d.timing);
    need("email", !d.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email));
    need("notes", d.notes.length <= 2000);
    if (bad) {
      const b: FieldKey = bad;
      setErrors({ [b]: t(`formErr${cap(b)}`) });
      focusField(b);
      return;
    }
    if (d.website) {
      finish("sent");
      return;
    }
    if (typeof estimateDeliver !== "function") {
      setShowAlert(true);
      return;
    }
    setSending(true);
    estimateDeliver(d, slug).then(
      (out) => {
        finish(out && out.held === true ? "held" : "sent");
      },
      (err: LeadErrorShape) => {
        setSending(false);
        if (err && err.body && err.body.unavailable === true) {
          finish("unavailable");
          return;
        }
        const fe =
          err && err.body && typeof err.body.errors === "object" && err.body.errors !== null
            ? err.body.errors
            : null;
        if (fe) {
          const first = Object.keys(fe)[0] ?? null;
          setErrors((prev) => {
            const merged = { ...prev };
            for (const k of Object.keys(fe)) {
              if (typeof fe[k] === "string") merged[k as FieldKey] = fe[k];
            }
            return merged;
          });
          if (first) focusField(first);
          return;
        }
        setShowAlert(true);
      },
    );
  };

  /* one select field: native <select> pre-mount, shadcn Radix after */
  const selectField = (
    k: "service" | "home" | "timing" | "age",
    labelKey: string,
    options: { value: string; label: string }[],
  ) => (
    <div className="f">
      <Label htmlFor={`cf-${k}`}>{t(labelKey)}</Label>
      {mounted ? (
        <Select
          name={k}
          required
          value={values[k] || undefined}
          onValueChange={(v) => setField(k, v)}
        >
          <SelectTrigger
            id={`cf-${k}`}
            className={
              (values[k] ? "" : "empty ") +
              "border-[var(--cream)] bg-[var(--white)] text-[var(--ink)] [font:400_var(--fs)_var(--f2)] hover:bg-[var(--white)] focus:border-[var(--accent)]"
            }
            {...errProps(k)}
          >
            <SelectValue className="sel-val" placeholder={t("formChooseOne")} />
          </SelectTrigger>
          <SelectContent className="contact-sel-list">
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <select
          id={`cf-${k}`}
          name={k}
          required
          defaultValue={values[k] || undefined}
          onChange={(e) => setField(k, e.target.value)}
          {...errProps(k)}
        >
          <option value="">{t("formChooseOne")}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      <p className="err" id={`cf-err-${k}`} data-err={k}>
        {errors[k] ?? ""}
      </p>
    </div>
  );

  const textField = (
    k: "name" | "phone" | "zip" | "email",
    labelKey: string,
    inputProps: React.ComponentProps<typeof Input>,
  ) => (
    <div className="f">
      <Label htmlFor={`cf-${k}`}>{t(labelKey)}</Label>
      <Input
        id={`cf-${k}`}
        name={k}
        className="border-[var(--cream)] bg-[var(--white)] text-[var(--ink)] [font:400_var(--fs)_var(--f2)] placeholder:text-[var(--color-muted)] focus:border-[var(--accent)]"
        defaultValue={values[k] || undefined}
        onChange={(e) => setField(k, e.target.value)}
        {...errProps(k)}
        {...inputProps}
      />
      <p className="err" id={`cf-err-${k}`} data-err={k}>
        {errors[k] ?? ""}
      </p>
    </div>
  );

  const sentBlock = (
    kind: Exclude<Phase, "edit">,
    cls: string,
    attr: string,
    title: string,
    body: string[],
  ) => (
    <div
      className={cls}
      {...{ [attr]: "" }}
      hidden={phase !== kind}
      ref={(el) => {
        blockRefs.current[kind] = el;
      }}
    >
      <h2
        tabIndex={-1}
        ref={(el) => {
          headingRefs.current[kind] = el;
        }}
      >
        {title}
      </h2>
      {body.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );

  return (
    <>
      <form
        ref={formRef}
        className="contact-form"
        data-contact-form=""
        method="post"
        action="/api/lead"
        noValidate
        hidden={phase !== "edit"}
        aria-busy={sending || undefined}
        onSubmit={onSubmit}
      >
        <input type="hidden" name="slug" value={slug} />
        <div className="hp" aria-hidden="true">
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            defaultValue={values.website || undefined}
            onChange={(e) => setField("website", e.target.value)}
          />
        </div>
        <div
          className="contact-alert"
          role="alert"
          tabIndex={-1}
          hidden={!showAlert}
          ref={alertRef}
        >
          <b>{t("formErrorTitle")}</b>
          <span>
            {t("formErrorBefore")}{" "}
            <a href={`tel:${tel}`}>{phone}</a>
            {t("formErrorAfter")}
          </span>
        </div>
        <div className="cf-grid">
          {textField("name", "formNameLabel", {
            type: "text",
            autoComplete: "name",
            maxLength: 80,
            required: true,
          })}
          {textField("phone", "formPhoneLabel", {
            type: "tel",
            autoComplete: "tel",
            maxLength: 32,
            required: true,
          })}
          {textField("zip", "formZipLabel", {
            type: "text",
            inputMode: "numeric",
            autoComplete: "postal-code",
            maxLength: 5,
            placeholder: t("formZipPlaceholder"),
            required: true,
          })}
          {selectField("service", "formServiceLabel", SERVICE_OPTIONS)}
          {selectField("home", "formHomeLabel", HOME_OPTIONS)}
          {selectField("timing", "formTimingLabel", TIMING_OPTIONS)}
          {selectField("age", "formAgeLabel", AGE_OPTIONS)}
          {textField("email", "formEmailLabel", {
            type: "email",
            autoComplete: "email",
            maxLength: 254,
          })}
          <div className="f cf-full">
            <Label htmlFor="cf-notes">{t("formNotesLabel")}</Label>
            <textarea
              id="cf-notes"
              name="notes"
              maxLength={2000}
              rows={4}
              className="min-h-[120px] w-full resize-y rounded-[var(--box-radius)] border border-[var(--cream)] bg-[var(--white)] p-[12px_14px] text-[var(--ink)] [font:400_var(--fs)_var(--f2)] focus:border-[var(--accent)] focus-visible:outline-none aria-[invalid=true]:border-[var(--accent)]"
              value={values.notes}
              onChange={(e) => setField("notes", e.target.value)}
              {...errProps("notes")}
            />
            <p className="err" id="cf-err-notes" data-err="notes">
              {errors.notes ?? ""}
            </p>
          </div>
        </div>
        {mounted ? (
          <label className="chk" htmlFor="cf-claim">
            <Checkbox
              id="cf-claim"
              name="claim"
              className="border-[var(--color-muted)]"
              checked={values.claim}
              onCheckedChange={(checked) =>
                setValues((prev) => ({ ...prev, claim: checked === true }))
              }
            />
            <span>{t("formClaimLabel")}</span>
          </label>
        ) : (
          <label className="chk">
            <input
              id="cf-claim"
              type="checkbox"
              name="claim"
              checked={values.claim}
              onChange={(e) =>
                setValues((prev) => ({ ...prev, claim: e.target.checked }))
              }
            />
            <span>{t("formClaimLabel")}</span>
          </label>
        )}
        <p className="fine">{t("formConsentLine")}</p>
        <button
          className="btn dark"
          type="submit"
          data-contact-submit=""
          data-sending={t("formSendingLabel")}
          disabled={sending}
        >
          <span className="bl">
            {sending ? t("formSendingLabel") : t("btnSend")}
          </span>
        </button>
        <ul className="cf-msgs" hidden>
          {FIELD_ORDER.map((k) => (
            <li key={k} data-msg={k}>
              {t(`formErr${cap(k)}`)}
            </li>
          ))}
        </ul>
      </form>
      {sentBlock("sent", "contact-sent", "data-contact-sent", t("formThanksTitle"), [
        t("formThanksLead"),
      ])}
      {sentBlock(
        "held",
        "contact-sent contact-held",
        "data-contact-held",
        t("formHeldTitle"),
        [t("formHeldLead"), t("formHeldText")],
      )}
      {sentBlock(
        "unavailable",
        "contact-sent contact-unavail",
        "data-contact-unavail",
        t("formUnavailableTitle"),
        [t("formUnavailableLead"), t("formUnavailableText2")],
      )}
    </>
  );
}
