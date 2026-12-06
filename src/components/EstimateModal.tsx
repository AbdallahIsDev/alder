import * as React from "react";

import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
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
  resetEstimateDeliverKey,
  type EstimateCollected,
} from "@/lib/estimateDeliver";
import {
  ascii as asciiDigits,
  normalizePhone,
  sanitizePhone,
} from "@/lib/phone";

/*
 * EstimateModal — port of the ESTIMATE MODAL behaviour script in index.html
 * (lines 2404-3106) plus the delivery semantics in lib/estimateDeliver.ts.
 * Behaviour map (old -> here):
 *  - 4 steps, option cards for service/home/timing, ZIP, themed age select
 *    (Base UI Select), claim checkbox, name/phone/email/notes, honeypot;
 *  - validation messages from the same copy keys (formErr*), per-field
 *    aria-invalid/aria-describedby, re-check on input once an error shows,
 *    Enter = Continue (not in textarea/select/button/link), focus moves to
 *    the first bad field, Back/Continue/Send labels from copy;
 *  - phone: entry-time filter (digits and + ( ) - . space, one leading +,
 *    15 digits / 20 chars caps), blur tidy, shared normalizePhone rule from
 *    lib/phone (port of lib/phone.js: NANP shapes byte-identical, non-NANP
 *    validity by the generated calling-code table in lib/phoneTable —
 *    the server stays the final authority and its 400 lands under the field);
 *  - draft in sessionStorage `${prefix}-est-draft-v1` {step,touched,at,values}
 *    (never the honeypot), restored on open only when <24h, holding a chosen
 *    answer and not contradicting the live form; Start over while a restored
 *    draft exists; cleared on any definite server answer;
 *  - send: honeypot or elapsed<2000 fake-sent after 1s, second send within
 *    30s fake "already" after 400ms, else estimateDeliver (one network
 *    retry, same idempotency key); held (200 held:true) / unavailable
 *    (410 body.unavailable) / sent / duplicate panels with recap; 400 field
 *    errors shown under their fields on the step that holds the first one;
 *    other failures show the generic alert ("Try again", offline title when
 *    navigator reports no connection);
 *  - open/close: every [data-open-estimate] click anywhere opens it via
 *    capture-phase delegation (before the lenis anchor handler; clicks
 *    inside the mobile menu keep travelling so the menu closes first);
 *    Escape and the 32px X close, outside clicks never do; focus returns
 *    to the trigger (the menu button when opened from the menu); a visitor
 *    open focuses the first field, the automatic invitation focuses the
 *    dialog itself, a restored draft goes to its first field;
 *  - invitation: once per tab session, 10s desktop / 8s phone (<=760px),
 *    only when not clicked before, visibly tabbed, still on the first
 *    section, no open dialog/menu, not within 30 days of a manual close
 *    (`${prefix}-est-closed-until-v1`) and never after a definite answer
 *    (`${prefix}-est-sent-v1`); session flag `${prefix}-est-invited-v1`;
 *  - site-state: one GET /api/site-state; only "terminated" changes the
 *    page (the one-sentence unavailable pane, no progress, no X).
 * Step changes replay the old script's WAAPI swap (index.html reflow/swap/
 * goTo): the outgoing pane scales+blurs out over 180ms, the incoming pane
 * scales+blurs in over 460ms (direction-aware scales) while the form height
 * tweens between the measured before/after heights over 460ms, then focus
 * moves to the first field. Reduced motion (or no WAAPI) swaps instantly.
 * Colours, spacing, cards, fields and panels are the ported .est CSS in
 * styles/estimate.css.
 */

interface EstimateModalProps {
  copy: Record<string, string>;
  slug: string;
  phone: string;
  tel: string;
  storageKeyPrefix?: string;
  countryCode?: string;
}

interface EstimateValues {
  service: string;
  zip: string;
  home: string;
  age: string;
  timing: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  claim: boolean;
  website: string;
}

interface DraftShape {
  step?: unknown;
  touched?: unknown;
  at?: unknown;
  values?: Record<string, unknown>;
}

type Phase = "edit" | "sending" | "sent";
type SentKind = "" | "held" | "unavailable";
type FieldKey =
  | "service"
  | "zip"
  | "home"
  | "age"
  | "timing"
  | "name"
  | "phone"
  | "email"
  | "notes";

const STEPS: FieldKey[][] = [
  ["service"],
  ["zip", "home", "age"],
  ["timing"],
  ["name", "phone", "email"],
];
const DRAFT_FIELDS: Exclude<keyof EstimateValues, "claim" | "website">[] = [
  "service",
  "zip",
  "home",
  "age",
  "timing",
  "name",
  "phone",
  "email",
  "notes",
];
const DRAFT_MAX_MS = 24 * 60 * 60 * 1000;
const AUTO_SUPPRESS_MS = 30 * 24 * 60 * 60 * 1000;
const AUTO_DELAY = { desktop: 10000, mobile: 8000 };
const AUTO_MOBILE_MAX_WIDTH = 760;

/* ---------- guarded storage (old ssGet/ssSet/ssRemove/lsGet/lsSet) ---------- */
function ssGet(k: string): string | null {
  try {
    return window.sessionStorage ? window.sessionStorage.getItem(k) : null;
  } catch {
    return null;
  }
}
function ssSet(k: string, v: string): boolean {
  try {
    if (window.sessionStorage) window.sessionStorage.setItem(k, String(v));
    return true;
  } catch {
    return false;
  }
}
function ssRemove(k: string): boolean {
  try {
    if (window.sessionStorage) window.sessionStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}
function lsGet(k: string): string | null {
  try {
    return window.localStorage ? window.localStorage.getItem(k) : null;
  } catch {
    return null;
  }
}
function lsSet(k: string, v: string): boolean {
  try {
    if (window.localStorage) window.localStorage.setItem(k, String(v));
    return true;
  } catch {
    return false;
  }
}
function lenisOf(): { stop?: () => void; start?: () => void } | undefined {
  return (
    window as unknown as {
      __lenis?: { stop?: () => void; start?: () => void };
    }
  ).__lenis;
}

/* ---------- phone rule: lib/phone (port of lib/phone.js) ----------
 * normalizePhone/sanitizePhone/ascii are imported above; the generated
 * calling-code table (lib/phoneTable) covers non-NANP numbers, NANP shapes
 * byte-identical to the old build. The entry-time filter below stays local
 * (old PHONE_ENTRY block, unchanged). */
/* Entry-time filter (old PHONE_ENTRY block): digits and + ( ) - . space only,
 * one +, caps of 15 digits / 20 raw chars; an over-cap value is refused whole. */
function filterPhoneInput(raw: string, previous: string | null): string {
  const v = asciiDigits(raw ?? "").replace(/[^0-9+()\-. ]/g, "");
  let out = "";
  let plus = false;
  for (let i = 0; i < v.length; i++) {
    const ch = v.charAt(i);
    if (ch === "+") {
      if (plus) continue;
      plus = true;
    }
    out += ch;
  }
  if (out.length > 20 || out.replace(/\D/g, "").length > 15) return previous ?? "";
  return out;
}

export default function EstimateModal({
  copy,
  slug,
  phone,
  tel,
  storageKeyPrefix,
  countryCode,
}: EstimateModalProps) {
  const t = (k: string) => copy[k] ?? "";
  const prefix = (storageKeyPrefix ?? "").trim() || "alder";
  const defaultCc = (countryCode ?? "").replace(/\D/g, "") || "1";

  const DRAFT_KEY = prefix + "-est-draft-v1";
  const CLOSED_KEY = prefix + "-est-closed-until-v1";
  const SENT_KEY = prefix + "-est-sent-v1";
  const INVITED_KEY = prefix + "-est-invited-v1";

  const SERVICE_OPTIONS = [
    { value: "replacement", label: t("service1Title"), hint: t("service1Hint") },
    { value: "storm", label: t("service2Title"), hint: t("service2Hint") },
    { value: "repair", label: t("service3Title"), hint: t("service3Hint") },
    { value: "unsure", label: t("service4Title"), hint: t("service4Hint") },
  ];
  const HOME_OPTIONS = [
    { value: "house", label: t("formHome1") },
    { value: "multi", label: t("formHome2") },
    { value: "commercial", label: t("formHome3") },
    { value: "other", label: t("formHome4") },
  ];
  const TIMING_OPTIONS = [
    { value: "asap", label: t("formTiming1"), hint: t("formTimingNote") },
    { value: "month", label: t("formTiming2"), hint: "" },
    { value: "quarter", label: t("formTiming3"), hint: "" },
    { value: "planning", label: t("formTiming4"), hint: "" },
  ];
  const AGE_OPTIONS = [t("formAge1"), t("formAge2"), t("formAge3"), t("formAge4")];

  /* Age preselects formAge4 ("Not sure", the old template's selected option,
   * template line 809): it is a real answered value for validation
   * (validateField "age" passes any non-empty age, so step 2 advances by
   * default) but it is NOT a draft answer — isDefault() below compares
   * against this INITIAL, so draftHasAnswers/formHasAnswers treat the
   * preselected "Not sure" as untouched and a draft with only that value
   * is discarded. Keep the two meanings tied to this one default. */
  const INITIAL: EstimateValues = {
    service: "",
    zip: "",
    home: "",
    age: t("formAge4"),
    timing: "",
    name: "",
    phone: "",
    email: "",
    notes: "",
    claim: false,
    website: "",
  };

  const [open, setOpen] = React.useState(false);
  const [step, setStep] = React.useState(0);
  /* the pane actually rendered: lags `step` only during a step-change
     animation (the old script kept the outgoing pane mounted while it
     faded out, then cut to the incoming one) */
  const [displayStep, setDisplayStep] = React.useState(0);
  const [values, setValues] = React.useState<EstimateValues>(INITIAL);
  const [errors, setErrors] = React.useState<Partial<Record<FieldKey, string>>>({});
  const [phase, setPhase] = React.useState<Phase>("edit");
  const [sentKind, setSentKind] = React.useState<SentKind>("");
  const [sentAlready, setSentAlready] = React.useState(false);
  const [sentData, setSentData] = React.useState<EstimateCollected | null>(null);
  const [sentTitle, setSentTitle] = React.useState("");
  const [sentStatusLabel, setSentStatusLabel] = React.useState("");
  const [showAlert, setShowAlert] = React.useState(false);
  const [alertOffline, setAlertOffline] = React.useState(false);
  const [showRestart, setShowRestart] = React.useState(false);
  const [terminated, setTerminated] = React.useState(false);
  const [shakeField, setShakeField] = React.useState<FieldKey | null>(null);

  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const formRef = React.useRef<HTMLFormElement | null>(null);
  const movingRef = React.useRef(false);
  const hAnimRef = React.useRef<Animation | null>(null);
  const sentHeadingRef = React.useRef<HTMLHeadingElement | null>(null);
  const alertRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const openedAtRef = React.useRef(Date.now());
  const lastSentRef = React.useRef(0);
  const draftedRef = React.useRef(false);
  const ctaClickedRef = React.useRef(false);
  const autoDueRef = React.useRef(false);
  const phoneLastRef = React.useRef("");
  const focusModeRef = React.useRef({ auto: false, restored: false });
  const focusPendingRef = React.useRef(false);
  const openDialogRef = React.useRef<
    (auto: boolean, trigger?: HTMLElement | null) => void
  >(() => {});

  /* mirrors for stable handlers (delegation / invitation effects) */
  const openRef = React.useRef(open);
  const phaseRef = React.useRef(phase);
  const stepRef = React.useRef(step);
  const valuesRef = React.useRef(values);
  openRef.current = open;
  phaseRef.current = phase;
  stepRef.current = step;
  valuesRef.current = values;

  /* ---------- validation ---------- */
  const phoneOk = (raw: string) => normalizePhone(raw, defaultCc).ok;
  const validateField = (k: FieldKey, v: EstimateValues): string => {
    switch (k) {
      case "service":
        return v.service ? "" : t("formErrService");
      case "zip":
        return /^\d{5}$/.test(v.zip.trim()) ? "" : t("formErrZip");
      case "home":
        return v.home ? "" : t("formErrHome");
      case "age":
        return v.age ? "" : t("formErrAge");
      case "timing":
        return v.timing ? "" : t("formErrTiming");
      case "name":
        return v.name.trim().length > 1 ? "" : t("formErrName");
      case "phone":
        return phoneOk(v.phone) ? "" : t("formErrPhone");
      case "email": {
        const email = v.email.trim();
        return !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          ? ""
          : t("formErrEmail");
      }
      case "notes":
        return v.notes.length > 2000 ? t("formErrNotes") : "";
    }
  };

  /* ---------- draft ---------- */
  const isDefault = (k: keyof EstimateValues, v: unknown) => INITIAL[k] === v;
  const draftHasAnswers = (vals: EstimateValues) => {
    if (vals.claim === true) return true;
    return DRAFT_FIELDS.some(
      (k) => typeof vals[k] === "string" && vals[k] !== "" && !isDefault(k, vals[k]),
    );
  };
  const formHasAnswers = (vals: EstimateValues) => {
    if (vals.claim) return true;
    return DRAFT_FIELDS.some(
      (k) => !!vals[k] && !isDefault(k, vals[k]),
    );
  };
  const readDraft = (): DraftShape | null => {
    try {
      const raw = ssGet(DRAFT_KEY);
      return raw ? (JSON.parse(raw) as DraftShape) : null;
    } catch {
      return null;
    }
  };
  const clearDraft = () => {
    ssRemove(DRAFT_KEY);
    draftedRef.current = false;
    setShowRestart(false);
  };
  /* saved on every input/step change while open and editing (old saveDraft) */
  const saveDraft = React.useCallback(() => {
    if (phaseRef.current !== "edit" || !openRef.current) return;
    if (!draftedRef.current) return;
    const vals = valuesRef.current;
    const draftValues: Record<string, string | boolean> = {};
    for (const k of DRAFT_FIELDS) draftValues[k] = vals[k] || "";
    draftValues.claim = !!vals.claim;
    ssSet(
      DRAFT_KEY,
      JSON.stringify({
        step: stepRef.current,
        touched: true,
        at: Date.now(),
        values: draftValues,
      }),
    );
  }, [DRAFT_KEY]);
  React.useEffect(() => {
    saveDraft();
  }, [values, step, phase, open, saveDraft]);

  const allowedValue = (k: (typeof DRAFT_FIELDS)[number], v: string) => {
    if (k === "service") return SERVICE_OPTIONS.some((o) => o.value === v);
    if (k === "home") return HOME_OPTIONS.some((o) => o.value === v);
    if (k === "timing") return TIMING_OPTIONS.some((o) => o.value === v);
    if (k === "age") return AGE_OPTIONS.includes(v);
    return true;
  };
  const restoreDraft = (): boolean => {
    const d = readDraft();
    if (!d || d.touched !== true || !d.values || typeof d.values !== "object")
      return false;
    const v = d.values;
    const asValues = (src: Record<string, unknown>): EstimateValues => ({
      ...INITIAL,
      service: typeof src.service === "string" ? src.service : "",
      zip: typeof src.zip === "string" ? src.zip : "",
      home: typeof src.home === "string" ? src.home : "",
      age: typeof src.age === "string" ? src.age : INITIAL.age,
      timing: typeof src.timing === "string" ? src.timing : "",
      name: typeof src.name === "string" ? src.name : "",
      phone: typeof src.phone === "string" ? src.phone : "",
      email: typeof src.email === "string" ? src.email : "",
      notes: typeof src.notes === "string" ? src.notes : "",
      claim: src.claim === true,
      website: "",
    });
    const draftVals = asValues(v);
    if (!draftHasAnswers(draftVals)) {
      ssRemove(DRAFT_KEY);
      draftedRef.current = false;
      return false;
    }
    if (d.at && Date.now() - Number(d.at) > DRAFT_MAX_MS) {
      ssRemove(DRAFT_KEY);
      draftedRef.current = false;
      return false;
    }
    const current = valuesRef.current;
    if (formHasAnswers(current)) {
      const differs =
        DRAFT_FIELDS.some(
          (k) => typeof v[k] === "string" && (current[k] || "") !== v[k],
        ) || current.claim !== (v.claim === true);
      if (differs) {
        ssRemove(DRAFT_KEY);
        draftedRef.current = false;
        return false;
      }
    }
    const next: EstimateValues = { ...INITIAL };
    for (const k of DRAFT_FIELDS) {
      const raw = v[k];
      if (typeof raw === "string" && allowedValue(k, raw)) next[k] = raw;
    }
    next.claim = v.claim === true;
    draftedRef.current = true;
    phoneLastRef.current = next.phone;
    setValues(next);
    const n = Math.max(0, Math.min(3, Math.floor(Number(d.step)) || 0));
    setStep(n);
    setShowRestart(true);
    return true;
  };

  /* ---------- focus helpers ---------- */
  const focusFirst = () => {
    if (phaseRef.current !== "edit") return;
    const rootEl = contentRef.current;
    if (!rootEl) return;
    const c =
      rootEl.querySelector<HTMLElement>("[data-est-first]") ||
      rootEl.querySelector<HTMLElement>(
        'input:not([type="radio"]):not([type="checkbox"]), textarea, button[data-est-select]',
      ) ||
      rootEl.querySelector<HTMLElement>('input[type="radio"]');
    c?.focus({ preventScroll: true });
  };
  const focusField = (k: string) => {
    const rootEl = contentRef.current;
    if (!rootEl) return;
    let c: HTMLElement | null = null;
    if (k === "claim") c = rootEl.querySelector<HTMLElement>("#e-claim");
    else if (k === "age") c = rootEl.querySelector<HTMLElement>("#e-age");
    else if (k === "service" || k === "home" || k === "timing")
      c = rootEl.querySelector<HTMLElement>(`input[name="${k}"]`);
    else c = rootEl.querySelector<HTMLElement>(`[name="${k}"]`);
    c?.focus({ preventScroll: true });
  };
  const focusSentHeading = () => {
    sentHeadingRef.current?.focus({ preventScroll: true });
  };

  /* kept in sync outside animations (draft restore, reset); during a
     step swap goToStep drives displayStep itself at the cut point */
  React.useEffect(() => {
    if (!movingRef.current) setDisplayStep(step);
  }, [step]);

  /* focus the first field after a step change completes (old goTo().then) */
  const prevStepRef = React.useRef(step);
  React.useEffect(() => {
    if (step === prevStepRef.current) return;
    prevStepRef.current = step;
    const scroller = contentRef.current?.querySelector(".est-body");
    if (scroller) scroller.scrollTop = 0;
    /* mid-swap the old chrome() ran at the cut but focus waited for the
       entrance animation; goToStep focuses when it finishes */
    if (movingRef.current) return;
    if (focusPendingRef.current && phaseRef.current === "edit" && openRef.current) {
      focusPendingRef.current = false;
      focusFirst();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  /* old swap()/reflow()/goTo(): direction-aware WAAPI scale+blur swap
     (180ms out, 460ms in) with the form height tweened 440-460ms between
     the measured before/after heights; instant when reduced motion, no
     WAAPI, or no pane/form to measure. One swap at a time (old `moving`). */
  const goToStep = async (n: number): Promise<void> => {
    setShowAlert(false);
    focusPendingRef.current = true;
    const from = stepRef.current;
    if (n === from || movingRef.current) return;
    const rootEl = contentRef.current;
    const formEl = formRef.current;
    const fromPane =
      rootEl?.querySelector<HTMLElement>("[data-est-pane]") ?? null;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canAnimateStep =
      !reduced &&
      !!rootEl &&
      !!formEl &&
      !!fromPane &&
      typeof fromPane.animate === "function" &&
      typeof formEl.animate === "function" &&
      openRef.current;
    if (!canAnimateStep) {
      setStep(n);
      setDisplayStep(n);
      return;
    }
    movingRef.current = true;
    const dir = n > from ? 1 : -1;
    const s = dir > 0 ? [0.96, 0.94] : [1.04, 1.06];
    rootEl.classList.add("est-anim");
    let heightAnim: Animation | null = null;
    try {
      const out = fromPane.animate(
        [
          { opacity: 1, transform: "scale(1)", filter: "blur(0px)" },
          {
            opacity: 0,
            transform: `scale(${s[0]})`,
            filter: "blur(8px)",
          },
        ],
        {
          duration: 180,
          easing: "cubic-bezier(.4,0,1,1)",
          fill: "forwards",
        },
      );
      try {
        await out.finished;
      } catch {
        /* a cancelled exit still cuts to the new pane, as the old code did */
      }
      const fromH = formEl.offsetHeight;
      if (hAnimRef.current) {
        hAnimRef.current.cancel();
        hAnimRef.current = null;
      }
      setStep(n);
      setDisplayStep(n);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => resolve()),
        ),
      );
      const toH = formEl.offsetHeight;
      const toPane =
        rootEl.querySelector<HTMLElement>("[data-est-pane]") ?? null;
      const inn = toPane
        ? toPane.animate(
            [
              {
                opacity: 0,
                transform: `scale(${s[1]})`,
                filter: "blur(10px)",
              },
              { opacity: 1, transform: "scale(1)", filter: "blur(0px)" },
            ],
            {
              duration: 460,
              easing: "cubic-bezier(.2,.7,.2,1)",
              fill: "backwards",
            },
          )
        : null;
      if (Math.abs(toH - fromH) >= 2) {
        heightAnim = formEl.animate(
          [{ height: `${fromH}px` }, { height: `${toH}px` }],
          { duration: 460, easing: "cubic-bezier(.2,.7,.2,1)" },
        );
        hAnimRef.current = heightAnim;
      }
      await Promise.all([
        inn ? inn.finished.catch(() => undefined) : Promise.resolve(),
        heightAnim
          ? heightAnim.finished.catch(() => undefined)
          : Promise.resolve(),
      ]);
    } finally {
      if (hAnimRef.current === heightAnim) hAnimRef.current = null;
      movingRef.current = false;
      rootEl.classList.remove("est-anim");
      if (
        focusPendingRef.current &&
        phaseRef.current === "edit" &&
        openRef.current
      ) {
        focusPendingRef.current = false;
        focusFirst();
      }
    }
  };

  /* ---------- open / close ---------- */
  const resetFormState = () => {
    phoneLastRef.current = "";
    setValues({ ...INITIAL });
    setErrors({});
    setShowAlert(false);
    setSentKind("");
    setSentAlready(false);
    setSentData(null);
    setSentTitle("");
    setSentStatusLabel("");
    setPhase("edit");
    setStep(0);
    setShowRestart(false);
    draftedRef.current = false;
  };

  const openDialog = (auto: boolean, trigger?: HTMLElement | null) => {
    if (openRef.current) return;
    const resuming = phaseRef.current === "sending";
    let restored = false;
    if (!resuming) {
      resetEstimateDeliverKey();
      openedAtRef.current = Date.now();
    }
    triggerRef.current =
      trigger || (document.activeElement as HTMLElement | null) || null;
    try {
      lenisOf()?.stop?.();
    } catch {
      /* lenis is an enhancement */
    }
    if (!resuming) restored = restoreDraft();
    focusModeRef.current = { auto: !!auto, restored };
    setOpen(true);
  };
  openDialogRef.current = openDialog;

  const closeDialog = () => {
    setOpen(false);
    lsSet(CLOSED_KEY, String(Date.now() + AUTO_SUPPRESS_MS));
    try {
      lenisOf()?.start?.();
    } catch {
      /* lenis is an enhancement */
    }
    if (phaseRef.current === "sent") resetFormState();
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) closeDialog();
  };

  /* delegation: intercept every [data-open-estimate] click, capture phase so
     it runs before the lenis anchor handler (which is bound per-anchor at the
     target phase). Inside the mobile menu, let the event keep travelling so
     the menu's own capture handler closes the menu first, as before. */
  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const a = target?.closest?.("[data-open-estimate]") as HTMLElement | null;
      if (!a) return;
      e.preventDefault();
      ctaClickedRef.current = true;
      if (a.closest("#menu")) {
        /* The menu's capture handler (further down the capture path) closes
           the menu and restarts lenis; deferring to a microtask lets it run
           first, so opening the dialog stops lenis last — the old order. */
        queueMicrotask(() => openDialogRef.current(false, a));
      } else {
        e.stopPropagation();
        openDialogRef.current(false, a);
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  /* ---------- invitation ---------- */
  React.useEffect(() => {
    const invite = () => {
      if (!autoDueRef.current) return;
      if (ctaClickedRef.current) return;
      if (openRef.current) return;
      const menu = document.getElementById("menu");
      if (menu && menu.classList.contains("open")) return;
      if (document.visibilityState !== "visible") return;
      if (ssGet(INVITED_KEY) || lsGet(SENT_KEY)) return;
      const first =
        document.querySelector("main > .masthead") ||
        document.querySelector("main > section");
      if (first && first.getBoundingClientRect().bottom <= 0) return;
      if (Number(lsGet(CLOSED_KEY)) > Date.now()) return;
      ssSet(INVITED_KEY, "1");
      const trigger = document.querySelector<HTMLElement>(
        "[data-open-estimate]",
      );
      openDialogRef.current(true, trigger);
    };
    const timer = window.setTimeout(
      () => {
        autoDueRef.current = true;
        invite();
      },
      window.innerWidth <= AUTO_MOBILE_MAX_WIDTH
        ? AUTO_DELAY.mobile
        : AUTO_DELAY.desktop,
    );
    document.addEventListener("visibilitychange", invite);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", invite);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- site-state (terminated hosts only change anything) ---------- */
  React.useEffect(() => {
    let alive = true;
    try {
      fetch("/api/site-state", { headers: { accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : null))
        .then((b) => {
          if (
            alive &&
            b &&
            typeof b.state === "string" &&
            b.state === "terminated"
          )
            setTerminated(true);
        })
        .catch(() => {
          /* a failed check hides nothing */
        });
    } catch {
      /* no fetch: the page keeps working */
    }
    return () => {
      alive = false;
    };
  }, []);

  /* body inert while sending (old setBusy) */
  React.useEffect(() => {
    const body = contentRef.current?.querySelector(".est-body");
    if (!body) return;
    if (phase === "sending") body.setAttribute("inert", "");
    else body.removeAttribute("inert");
  }, [phase, open, step]);

  /* ---------- field edits ---------- */
  const setField = (k: keyof EstimateValues, v: string) => {
    draftedRef.current = true;
    let val = v;
    if (k === "zip") val = v.replace(/\D/g, "");
    if (k === "phone") {
      val = filterPhoneInput(v, phoneLastRef.current);
      phoneLastRef.current = val;
    }
    const next = { ...valuesRef.current, [k]: val };
    setValues(next);
    if (k in errors) {
      const fk = k as FieldKey;
      const m = validateField(fk, next);
      setErrors((prev) => {
        const copyErr = { ...prev };
        if (m) copyErr[fk] = m;
        else delete copyErr[fk];
        return copyErr;
      });
    }
  };

  const onPhoneBeforeInput = (e: React.FormEvent<HTMLInputElement>) => {
    const ev = e.nativeEvent as InputEvent;
    if (!/^insert/.test(ev.inputType || "")) return;
    const data =
      ev.data ||
      (ev as unknown as { dataTransfer?: DataTransfer }).dataTransfer?.getData(
        "text",
      ) ||
      "";
    if (!data) return;
    const el = e.currentTarget;
    const from = el.selectionStart == null ? el.value.length : el.selectionStart;
    const to = el.selectionEnd == null ? from : el.selectionEnd;
    const next = el.value.slice(0, from) + data + el.value.slice(to);
    if (filterPhoneInput(next, null) !== next) e.preventDefault();
  };

  const onPhoneBlur = () => {
    const tidied = asciiDigits(valuesRef.current.phone).trim().replace(/\s+/g, " ");
    if (tidied !== valuesRef.current.phone) {
      phoneLastRef.current = tidied;
      setValues((prev) => ({ ...prev, phone: tidied }));
    }
  };

  /* ---------- collect / send ---------- */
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
      phone: (() => {
        const n = normalizePhone(v.phone, defaultCc);
        return n.ok && n.value ? n.value : sanitizePhone(v.phone).trim();
      })(),
      email: trim(v.email),
      notes: trim(v.notes),
      claim: !!v.claim,
      website: trim(v.website),
      elapsed: Date.now() - openedAtRef.current,
    };
  };

  const labelOfService = (val: string) =>
    SERVICE_OPTIONS.find((o) => o.value === val)?.label ?? "";
  const labelOfHome = (val: string) =>
    HOME_OPTIONS.find((o) => o.value === val)?.label ?? "";
  const labelOfTiming = (val: string) =>
    TIMING_OPTIONS.find((o) => o.value === val)?.label ?? "";

  const NOTICE = {
    held: {
      label: t("formHeldLabel"),
      title: t("formHeldTitle"),
      lead: t("formHeldLead"),
      text: t("formHeldText"),
    },
    unavailable: {
      label: t("formUnavailableLabel"),
      title: t("formUnavailableTitle"),
      lead: t("formUnavailableLead"),
      text: t("formUnavailableText2"),
    },
  } as const;

  const showSent = (data: EstimateCollected, already: boolean, kind: SentKind) => {
    const notice = kind ? NOTICE[kind] : null;
    setPhase("sent");
    setSentData(data);
    setSentAlready(already);
    setSentKind(kind);
    const first = (data.name || "").split(/\s+/)[0];
    let title: string;
    if (notice && notice.lead)
      title = first
        ? t("formThanksTemplate").replace("%name%", first)
        : t("formThanksDefault");
    else if (notice) title = notice.title;
    else if (already) title = t("formDuplicateText");
    else
      title = first
        ? t("formThanksTemplate").replace("%name%", first)
        : t("formThanksDefault");
    setSentTitle(title);
    setShowAlert(false);
    clearDraft();
    lsSet(SENT_KEY, "1");
    setSentStatusLabel(
      notice ? notice.label : already ? t("formStatusDuplicate") : t("formStatusSent"),
    );
  };

  /* focus the answer heading once the sent panel renders (old focusSent) */
  React.useEffect(() => {
    if (phase === "sent" && openRef.current) {
      const scroller = contentRef.current?.querySelector(".est-body");
      if (scroller) scroller.scrollTop = 0;
      const id = window.setTimeout(focusSentHeading, 0);
      return () => window.clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, sentData]);

  type LeadErrorShape = {
    status?: number;
    offline?: boolean;
    body?: { errors?: Record<string, string>; unavailable?: boolean };
  };
  const firstErrorStep = (errs: Record<string, string>) => {
    for (let i = 0; i < STEPS.length; i++) {
      for (let j = 0; j < STEPS[i].length; j++) {
        if (errs[STEPS[i][j]]) return { step: i, field: STEPS[i][j] as string };
      }
    }
    const keys = Object.keys(errs);
    return keys.length
      ? { step: STEPS.length - 1, field: keys[0] }
      : null;
  };

  const showError = (err: LeadErrorShape) => {
    setPhase("edit");
    setAlertOffline(!!err?.offline);
    const errs =
      err?.status === 400 &&
      err.body &&
      typeof err.body.errors === "object" &&
      err.body.errors !== null
        ? err.body.errors
        : null;
    if (errs) {
      setErrors((prev) => {
        const merged = { ...prev };
        for (const k of Object.keys(errs)) {
          if (typeof errs[k] === "string") merged[k as FieldKey] = errs[k];
        }
        return merged;
      });
      setShowAlert(false);
      const loc = firstErrorStep(errs);
      if (loc) {
        const changed = loc.step !== stepRef.current;
        /* old goTo(loc.step).then(focusField): after a step swap the
           target field exists only once the swap cuts to it */
        if (changed) void goToStep(loc.step).then(() => focusField(loc.field));
        else window.setTimeout(() => focusField(loc.field), 0);
      }
    } else {
      setShowAlert(true);
      window.setTimeout(() => {
        alertRef.current?.scrollIntoView({ block: "nearest" });
        alertRef.current?.focus({ preventScroll: true });
      }, 0);
    }
  };

  const send = () => {
    if (phaseRef.current === "sending") return;
    const data = collect();
    setShowAlert(false);
    setPhase("sending");
    contentRef.current?.focus({ preventScroll: true });
    if (data.website || data.elapsed < 2000) {
      window.setTimeout(() => showSent(data, false, ""), 1000);
      return;
    }
    if (Date.now() - lastSentRef.current < 30000) {
      window.setTimeout(() => showSent(data, true, ""), 400);
      return;
    }
    estimateDeliver(data, slug).then(
      (out) => {
        lastSentRef.current = Date.now();
        openedAtRef.current = lastSentRef.current;
        showSent(data, false, out && out.held === true ? "held" : "");
      },
      (err: LeadErrorShape) => {
        if (err && err.body && err.body.unavailable === true) {
          showSent(data, false, "unavailable");
          return;
        }
        showError(err);
      },
    );
  };

  const advance = () => {
    if (phaseRef.current !== "edit") return;
    const fields = STEPS[stepRef.current];
    const bad = fields.filter((k) => validateField(k, valuesRef.current));
    if (bad.length) {
      setErrors((prev) => {
        const merged = { ...prev };
        for (const k of fields) {
          const m = validateField(k, valuesRef.current);
          if (m) merged[k] = m;
          else delete merged[k];
        }
        return merged;
      });
      setShakeField(null);
      window.setTimeout(() => setShakeField(bad[0]), 0);
      focusField(bad[0]);
      return;
    }
    if (stepRef.current < STEPS.length - 1) goToStep(stepRef.current + 1);
    else send();
  };

  const onRestart = () => {
    if (phaseRef.current !== "edit") return;
    clearDraft();
    draftedRef.current = false;
    phoneLastRef.current = "";
    setValues({ ...INITIAL });
    setErrors({});
    setShowAlert(false);
    if (stepRef.current === 0) focusFirst();
    else goToStep(0);
  };

  /* ---------- labels / derived ---------- */
  const notice = sentKind ? NOTICE[sentKind] : null;
  const nextLabel =
    phase === "sending"
      ? t("formSendingLabel")
      : showAlert
        ? t("formRetryLabel")
        : step === STEPS.length - 1
          ? t("btnSend")
          : t("btnContinue");
  const stepLabel =
    phase === "sent"
      ? sentStatusLabel
      : `${t("formStepWord")} ${step + 1} ${t("formStepOf")} ${STEPS.length}`;
  const dotClass = (i: number) => {
    if (phase === "sent") return sentKind === "unavailable" ? "" : "done";
    const cls: string[] = [];
    if (i === step) cls.push("on");
    if (i < step) cls.push("done");
    if (phase === "sending" && i === STEPS.length - 1) cls.push("busy");
    return cls.join(" ");
  };
  const recapRows: [string, string][] = sentData
    ? [
        [t("formRecapService"), labelOfService(sentData.service)],
        [
          t("formRecapProperty"),
          labelOfHome(sentData.home) + t("formRecapZip") + sentData.zip,
        ],
        [t("formRecapAge"), sentData.age],
        [
          t("formRecapStart"),
          labelOfTiming(sentData.timing) +
            (sentData.claim ? t("formRecapClaim") : ""),
        ],
        [t("formRecapPhone"), sentData.phone],
      ]
    : [];
  const currentHeading =
    phase === "sent"
      ? sentTitle
      : [
          t("formStep1Heading"),
          t("formStep2Heading"),
          t("formStep3Heading"),
          t("formStep4Heading"),
        ][step] ?? "";

  const errProps = (k: FieldKey) => ({
    "aria-describedby": `err-${k}`,
    "aria-invalid": errors[k] ? true : undefined,
  });

  const fieldWrapClass = (k: FieldKey) =>
    `f${errors[k] ? " bad" : ""}${shakeField === k ? " est-shake" : ""}`;

  const optGroup = (
    k: "service" | "home" | "timing",
    label: string,
    labelledBy: string | undefined,
    options: { value: string; label: string; hint?: string }[],
  ) => (
    <div className={fieldWrapClass(k)} data-f={k}>
      <div
        className="opts"
        role="radiogroup"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        aria-describedby={`err-${k}`}
        aria-invalid={errors[k] ? true : undefined}
      >
        {options.map((o, i) => (
          <label className="opt" key={o.value}>
            <input
              type="radio"
              name={k}
              value={o.value}
              checked={values[k] === o.value}
              data-est-first={i === 0 ? true : undefined}
              aria-describedby={`err-${k}`}
              onChange={() => setField(k, o.value)}
            />
            <b>{o.label}</b>
            {o.hint ? <small>{o.hint}</small> : null}
          </label>
        ))}
      </div>
      <p className="err" id={`err-${k}`}>
        {errors[k] ?? ""}
      </p>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
      <DialogContent
        ref={contentRef}
        tabIndex={-1}
        className="est-dialog"
        showCloseButton={!terminated}
        data-site-state={terminated ? "terminated" : undefined}
        /* Base UI initialFocus/finalFocus replace Radix's
           onOpenAutoFocus/onCloseAutoFocus: returning false means "already
           focused manually", as preventDefault did before. Outside presses
           never dismiss (disablePointerDismissal on the Root above, the
           Base UI form of the old onPointerDownOutside guard — which also
           keeps clicks on the portalled select list from closing us). */
        initialFocus={() => {
          if (terminated || phaseRef.current === "sending") {
            contentRef.current?.focus({ preventScroll: true });
            return false;
          }
          if (phaseRef.current === "sent") {
            focusSentHeading();
            return false;
          }
          const { auto, restored } = focusModeRef.current;
          if (auto && !restored) contentRef.current?.focus({ preventScroll: true });
          else focusFirst();
          return false;
        }}
        finalFocus={() => {
          const tr = triggerRef.current;
          const target =
            tr && tr.closest && tr.closest(".menu")
              ? document.querySelector<HTMLElement>(".menu-btn")
              : tr;
          target?.focus?.({ preventScroll: true });
          return false;
        }}
      >
        <DialogTitle className="sr-only">{t("formDialogLabel")}</DialogTitle>
        <DialogDescription className="sr-only">
          {terminated ? t("formUnavailableText") : currentHeading}
        </DialogDescription>
        <div className="est-top">
          {!terminated && (
            <div className="est-prog">
              <p className="est-step" aria-live="polite">
                {stepLabel}
              </p>
              <ol className="est-dots" aria-hidden="true">
                {STEPS.map((_, i) => (
                  <li key={i} className={dotClass(i) || undefined} />
                ))}
              </ol>
            </div>
          )}
        </div>
        <form
          ref={formRef}
          className="est-form"
          noValidate
          data-slug={slug}
          aria-busy={phase === "sending" || undefined}
          onSubmit={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            const tag = (e.target as HTMLElement).tagName;
            if (tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || tag === "A")
              return;
            e.preventDefault();
            advance();
          }}
        >
          <div className="est-body" data-lenis-prevent>
            {terminated ? (
              <section className="est-pane est-off" tabIndex={-1}>
                <div className="est-head">
                  <h3>{t("formUnavailableText")}</h3>
                </div>
              </section>
            ) : phase === "sent" ? (
              <section
                className="est-pane est-done"
                data-kind={notice ? sentKind : undefined}
                tabIndex={-1}
              >
                <div className="est-done-top">
                  <span className="est-ok" aria-hidden="true">
                    <svg
                      className="est-check"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    >
                      <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
                    </svg>
                    <svg
                      className="est-warn-icon"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    >
                      <path d="M12 3.5 22 20H2L12 3.5Z" />
                      <path d="M12 9.5v5" />
                      <circle cx="12" cy="17.6" r="1" fill="currentColor" stroke="none" />
                    </svg>
                  </span>
                  <div className="est-head">
                    <h3 id="est-thanks" tabIndex={-1} ref={sentHeadingRef}>
                      {sentTitle}
                    </h3>
                    <p className="lead">{notice ? notice.lead : t("formThanksLead")}</p>
                  </div>
                </div>
                {notice ? <div className="est-warn">{notice.text}</div> : null}
                {!sentAlready && (
                  <dl className="est-recap">
                    {recapRows.map(([kLabel, vLabel]) => (
                      <div key={kLabel}>
                        <dt>{kLabel}</dt>
                        <dd>{vLabel}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <div className="est-next-group">
                  {!notice && (
                    <div className="est-after">
                      <p className="label">{t("formNextLabel")}</p>
                      <ol className="est-steps">
                        <li>{t("formNextStep1")}</li>
                        <li>{t("formNextStep2")}</li>
                        <li>{t("formNextStep3")}</li>
                      </ol>
                    </div>
                  )}
                  <div className="est-actions">
                    <button
                      type="button"
                      className="btn ghost"
                      data-icon-slot="close"
                      onClick={closeDialog}
                    >
                      {t("btnClose")}
                    </button>
                    <a
                      className="btn phone"
                      data-icon-slot="call"
                      href={`tel:${tel}`}
                      aria-label={`${t("btnCallPrefix")}${phone}`}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <use href="#i-phone" />
                      </svg>
                      <span>
                        {t("btnCallPrefix")}
                        {phone}
                      </span>
                    </a>
                  </div>
                </div>
              </section>
            ) : displayStep === 0 ? (
              <section className="est-pane" data-est-pane key="step-1">
                <div className="est-head">
                  <h3>{t("formStep1Heading")}</h3>
                </div>
                {optGroup("service", t("formServiceAria"), undefined, SERVICE_OPTIONS)}
              </section>
            ) : displayStep === 1 ? (
              <section className="est-pane" data-est-pane key="step-2">
                <div className="est-head">
                  <h3>{t("formStep2Heading")}</h3>
                </div>
                <div className={fieldWrapClass("zip")} data-f="zip">
                  <Label htmlFor="e-zip">{t("formZipLabel")}</Label>
                  <Input
                    id="e-zip"
                    name="zip"
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    enterKeyHint="next"
                    maxLength={5}
                    placeholder={t("formZipPlaceholder")}
                    value={values.zip}
                    data-est-first={true}
                    onChange={(e) => setField("zip", e.target.value)}
                    {...errProps("zip")}
                  />
                  <p className="err" id="err-zip">
                    {errors.zip ?? ""}
                  </p>
                </div>
                <div className="f grp" data-f="home">
                  <span className="lab" id="e-home-l">
                    {t("formHomeLabel")}
                  </span>
                  {optGroup("home", "", "e-home-l", HOME_OPTIONS)}
                </div>
                <div className={fieldWrapClass("age")} data-f="age">
                  <Label htmlFor="e-age" id="e-age-lab">
                    {t("formAgeLabel")}
                  </Label>
                  <Select
                    items={AGE_OPTIONS.map((a) => ({ value: a, label: a }))}
                    value={values.age || null}
                    onValueChange={(v) => setField("age", v ?? "")}
                  >
                    <SelectTrigger
                      id="e-age"
                      data-est-select={true}
                      className={values.age ? undefined : "empty"}
                      aria-labelledby="e-age-lab e-age"
                      {...errProps("age")}
                    >
                      <SelectValue
                        className="sel-val"
                        placeholder={t("formChooseOne")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {AGE_OPTIONS.map((a) => (
                        <SelectItem key={a} value={a}>
                          {a}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="err" id="err-age">
                    {errors.age ?? ""}
                  </p>
                </div>
              </section>
            ) : displayStep === 2 ? (
              <section className="est-pane" data-est-pane key="step-3">
                <div className="est-head">
                  <h3>{t("formStep3Heading")}</h3>
                </div>
                {optGroup("timing", t("formTimingAria"), undefined, TIMING_OPTIONS)}
                <label className="chk" htmlFor="e-claim">
                  <Checkbox
                    id="e-claim"
                    checked={values.claim}
                    onCheckedChange={(checked) => {
                      draftedRef.current = true;
                      setValues((prev) => ({ ...prev, claim: checked === true }));
                    }}
                  />
                  <span>{t("formClaimLabel")}</span>
                </label>
              </section>
            ) : (
              <section className="est-pane" data-est-pane key="step-4">
                <div className="est-head">
                  <h3>{t("formStep4Heading")}</h3>
                </div>
                <div className={fieldWrapClass("name")} data-f="name">
                  <Label htmlFor="e-name">{t("formNameLabel")}</Label>
                  <Input
                    id="e-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    enterKeyHint="next"
                    maxLength={80}
                    value={values.name}
                    data-est-first={true}
                    onChange={(e) => setField("name", e.target.value)}
                    {...errProps("name")}
                  />
                  <p className="err" id="err-name">
                    {errors.name ?? ""}
                  </p>
                </div>
                <div className="row2">
                  <div className={fieldWrapClass("phone")} data-f="phone">
                    <Label htmlFor="e-phone">{t("formPhoneLabel")}</Label>
                    <Input
                      id="e-phone"
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      enterKeyHint="next"
                      maxLength={20}
                      value={values.phone}
                      onChange={(e) => setField("phone", e.target.value)}
                      onBeforeInput={onPhoneBeforeInput}
                      onBlur={onPhoneBlur}
                      {...errProps("phone")}
                    />
                    <p className="err" id="err-phone">
                      {errors.phone ?? ""}
                    </p>
                  </div>
                  <div className={fieldWrapClass("email")} data-f="email">
                    <Label htmlFor="e-mail">{t("formEmailLabel")}</Label>
                    <Input
                      id="e-mail"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      enterKeyHint="done"
                      maxLength={254}
                      value={values.email}
                      onChange={(e) => setField("email", e.target.value)}
                      {...errProps("email")}
                    />
                    <p className="err" id="err-email">
                      {errors.email ?? ""}
                    </p>
                  </div>
                </div>
                <div className={fieldWrapClass("notes")} data-f="notes">
                  <Label htmlFor="e-notes">{t("formNotesLabel")}</Label>
                  <textarea
                    id="e-notes"
                    name="notes"
                    maxLength={2000}
                    value={values.notes}
                    className="min-h-24 w-full resize-y rounded-[var(--box-radius)] border border-[var(--ctl-line)] bg-[var(--field)] p-[12px_14px] text-[var(--fg)] [font:400_var(--fs)_var(--f)] focus:border-[var(--sel)] focus-visible:outline-none aria-[invalid=true]:border-[var(--ctl-err)]"
                    onChange={(e) => setField("notes", e.target.value)}
                    {...errProps("notes")}
                  />
                  <p className="err" id="err-notes">
                    {errors.notes ?? ""}
                  </p>
                </div>
                <div className="hp" aria-hidden="true">
                  <input
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    value={values.website}
                    onChange={(e) => setField("website", e.target.value)}
                  />
                </div>
                <p className="fine">{t("formConsentLine")}</p>
              </section>
            )}

            {phase === "edit" && showAlert && (
              <div className="est-alert" role="alert" tabIndex={-1} ref={alertRef}>
                <b>{alertOffline ? t("formOfflineTitle") : t("formErrorTitle")}</b>
                <span>
                  {t("formErrorBefore")}{" "}
                  <a href={`tel:${tel}`}>{phone}</a>
                  {t("formErrorAfter")}
                </span>
              </div>
            )}
          </div>
          <div className="est-nav" hidden={phase === "sent" || terminated}>
            <button
              type="button"
              className="est-back"
              data-icon-slot="back"
              hidden={step === 0}
              disabled={phase === "sending"}
              onClick={() => {
                if (phaseRef.current === "edit" && stepRef.current > 0)
                  goToStep(stepRef.current - 1);
              }}
            >
              {t("btnBack")}
            </button>
            <button
              type="button"
              className="est-restart"
              data-icon-slot="restart"
              hidden={!showRestart}
              disabled={phase === "sending"}
              onClick={onRestart}
            >
              {t("btnStartOver")}
            </button>
            <button
              type="button"
              className={`btn est-next${phase === "sending" ? " busy" : ""}`}
              data-icon-slot="next"
              disabled={phase === "sending"}
              onClick={advance}
            >
              <span>{nextLabel}</span>
              <svg
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

