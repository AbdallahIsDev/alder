import { useEffect, useRef, useState } from "react";

/*
 * Home Before/After (template <section class="wrap ba" id="projects"
 * data-tone="dark">) as a React island. The server-rendered markup is the
 * template's exactly (copy values arrive as props from index.astro, and the
 * pairs are its mapping of getSite().projects — one pair per project with
 * both baBefore and baAfter set, in config order; no pairs, no section):
 * sec-head with the .hl title segment, the prev/next .ba-nav buttons, and
 * one .pair per project pair — before/after pictures with HELD-BACK
 * data-src/data-srcset (the Hero loader's __imgOrder releases them, first
 * pair first; this island never loads images itself), .tag labels, the
 * drag .handle and the caption.
 *
 * Behaviour is the template's BA script ported into the mount effect:
 * critically-damped spring drag on each .frame (pointer capture/move, arrow
 * keys ±8, role="slider" aria wiring, _reset to 50 on pair switch) and nav
 * buttons that wait for window.__imgOrder.pairReady(target) before switching,
 * with a ticket so a stale click never wins. The effect also re-asserts the
 * loader's ready step (pairReady(first pair) then .ba-ready on the section):
 * pairReady is idempotent on the DOM node, and doing it after hydration makes
 * the pair visible even if hydration patched the loader's attributes/class.
 */

export interface BaPair {
  before: string;
  after: string;
  beforeAlt: string;
  afterAlt: string;
  caption: string;
}

/* The .webp twin of an .avif asset path (the held-back picture pattern). */
const webpOf = (src: string) => src.replace(/\.avif$/, ".webp");

interface Props {
  ariaLabel: string;
  eyebrow: string;
  titleA: string;
  titleB: string;
  titleC: string;
  prevLabel: string;
  nextLabel: string;
  beforeTag: string;
  afterTag: string;
  pairs: BaPair[];
}

/* The pre-split word wraps the old split script built (SplitWords.astro's
 * rule): one .sw per text-node segment, .w > .wi per word. */
function SplitWords({ text }: { text: string }) {
  const parts = text.split(/(\s+)/).filter(Boolean);
  return (
    <span className="sw" aria-hidden="true">
      {parts.map((p, i) =>
        /^\s+$/.test(p) ? (
          " "
        ) : (
          <span className="w" key={i}>
            <span className="wi">{p}</span>
          </span>
        ),
      )}
    </span>
  );
}

type AnyWindow = Window & {
  __imgOrder?: { pairReady: (pair: Element) => Promise<void> };
};

interface FrameEl extends HTMLElement {
  _reset?: () => void;
}

/* Call the Hero loader's pairReady, but first clear its stuck-ready state
 * when this pair's images still carry data-src. Hydration can patch the
 * loader's stamped src attributes back to data-src in place while the
 * loader's expandos (_ready/_p on the reused node) persist — pairReady then
 * short-circuits on _ready and never re-activates, leaving src-less images
 * hidden by `.ba img:not([src])`. Clearing _ready/_p when an img is held
 * back makes pairReady stamp src/settle again. */
function pairReadyReactivating(pair: Element): Promise<void> | null {
  const order = (window as AnyWindow).__imgOrder;
  if (!order) return null;
  if (pair.querySelector("img[data-src]")) {
    const p = pair as { _ready?: boolean; _p?: Promise<void> };
    delete p._ready;
    delete p._p;
  }
  return order.pairReady(pair);
}

export default function BeforeAfter(props: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const ticketRef = useRef(0);
  const [cur, setCur] = useState(0);

  useEffect(() => {
    const ba = rootRef.current;
    if (!ba) return;
    const clamp = (v: number) => Math.min(100, Math.max(0, v));
    const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pairEls = () =>
      (ba as HTMLElement).querySelectorAll<HTMLElement>(".pair");

    /* Spring slider per frame (template BA script, verbatim mechanics). */
    ba.querySelectorAll<HTMLElement>(".frame").forEach((f) => {
      if ((f as unknown as { _baWired?: boolean })._baWired) return;
      (f as unknown as { _baWired?: boolean })._baWired = true;
      let x = 50,
        t = 50,
        v = 0,
        raf = 0,
        last = 0;
      const STIFFNESS = 200,
        MASS = 1,
        W = Math.sqrt(STIFFNESS / MASS);
      const draw = () => {
        const c = clamp(x);
        f.style.setProperty("--x", c + "%");
        f.setAttribute("aria-valuenow", Math.round(c).toString());
      };
      const tick = (now: number) => {
        const dt = Math.min(0.04, (now - last) / 1000 || 0.016),
          e = Math.exp(-W * dt),
          d0 = x - t;
        const d1 = (d0 + (v + W * d0) * dt) * e;
        v = (v - W * (v + W * d0) * dt) * e;
        last = now;
        if (d0 * d1 < 0) {
          x = t;
          v = 0;
        } else x = t + d1;
        if (Math.abs(x - t) < 0.08 && Math.abs(v) < 0.25) {
          x = t;
          v = 0;
          raf = 0;
        } else raf = requestAnimationFrame(tick);
        draw();
      };
      const go = (n: number) => {
        t = clamp(n);
        if (rm) {
          x = t;
          draw();
        } else if (!raf) {
          last = performance.now();
          raf = requestAnimationFrame(tick);
        }
      };
      const at = (e: PointerEvent) => {
        const r = f.getBoundingClientRect();
        go(((e.clientX - r.left) / r.width) * 100);
      };
      (f as unknown as { _reset: () => void })._reset = () => {
        x = t = 50;
        v = 0;
        draw();
      };
      f.tabIndex = 0;
      f.setAttribute("role", "slider");
      f.setAttribute("aria-label", "Drag to compare before and after");
      f.setAttribute("aria-valuemin", "0");
      f.setAttribute("aria-valuemax", "100");
      f.setAttribute("aria-valuenow", "50");
      f.addEventListener("pointerdown", (e) => {
        f.setPointerCapture(e.pointerId);
        at(e);
        f.onpointermove = at;
      });
      f.addEventListener("pointerup", () => {
        f.onpointermove = null;
      });
      f.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft") {
          go(t - 8);
          e.preventDefault();
        }
        if (e.key === "ArrowRight") {
          go(t + 8);
          e.preventDefault();
        }
      });
    });

    /* Loader coordination: the Hero load-order script exposes pairReady and
     * adds .ba-ready when the first pair is decoded. Re-assert that step here
     * so the frame is never left hidden — via pairReadyReactivating, which
     * clears the loader's stuck _ready/_p if hydration patched the first
     * pair's images back to data-src. */
    const pairs = pairEls();
    if (pairs.length) {
      const ready = pairReadyReactivating(pairs[0]);
      if (ready) {
        ready.then(() => ba.classList.add("ba-ready"));
      } else {
        ba.classList.add("ba-ready");
      }
    }
  }, []);

  const onNav = (d: number) => {
    const ba = rootRef.current;
    if (!ba) return;
    const pairs = ba.querySelectorAll<HTMLElement>(".pair");
    if (!pairs.length) return;
    const to = (cur + d + pairs.length) % pairs.length;
    const ticket = ++ticketRef.current;
    const show = () => {
      if (ticket !== ticketRef.current) return;
      setCur(to);
      /* The spring reset runs as a layout effect would: the newly active
       * frame is the same DOM node React reuses, so reset it directly and
       * again after React commits the class change. */
      pairs[to].querySelector<FrameEl>(".frame")?._reset?.();
      requestAnimationFrame(() =>
        pairs[to].querySelector<FrameEl>(".frame")?._reset?.(),
      );
    };
    /* Same re-activation guard as the mount effect: a nav target patched
     * back to data-src by hydration must not short-circuit on _ready. */
    const ready = pairReadyReactivating(pairs[to]);
    if (ready) ready.then(show);
    else show();
  };

  /* No pairs, no section (index.astro also skips mounting the island). */
  if (!props.pairs.length) return null;

  const h2Text = `${props.titleA}${props.titleB}${props.titleC}`.trim();

  return (
    <section
      ref={rootRef}
      className="wrap ba"
      id="projects"
      data-tone="dark"
      aria-label={props.ariaLabel}
    >
      <div className="sec-head">
        <p className="label">{props.eyebrow}</p>
        <h2>
          <SplitWords text={props.titleA} />
          <span className="hl">
            <SplitWords text={props.titleB} />
          </span>
          <SplitWords text={props.titleC} />
          <span className="sr">{h2Text}</span>
        </h2>
      </div>
      <div className="ba-nav">
        <button
          type="button"
          data-d="-1"
          aria-label="Previous project"
          onClick={() => onNav(-1)}
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            aria-hidden="true"
          >
            <path d="M16 10H4M9 5l-5 5 5 5" />
          </svg>
          <span className="bt">{props.prevLabel}</span>
        </button>
        <button
          type="button"
          data-d="1"
          aria-label="Next project"
          onClick={() => onNav(1)}
        >
          <span className="bt">{props.nextLabel}</span>
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            aria-hidden="true"
          >
            <path d="M4 10h12M11 5l5 5-5 5" />
          </svg>
        </button>
      </div>
      <div className="pairs">
        {props.pairs.map((p, i) => (
          <figure className={i === cur ? "pair active" : "pair"} key={p.before}>
            <div className="frame">
              <div className="pic before">
                <div
                  className="ph"
                  data-src={p.before}
                >
                  <picture>
                    <source
                      data-srcset={p.before}
                      type="image/avif"
                    />
                    <source
                      data-srcset={webpOf(p.before)}
                      type="image/webp"
                    />
                    <img
                      data-src={webpOf(p.before)}
                      alt={p.beforeAlt}
                      width="1000"
                      height="667"
                      decoding="async"
                    />
                  </picture>
                </div>
              </div>
              <div className="pic after">
                <div
                  className="ph l"
                  data-src={p.after}
                >
                  <picture>
                    <source
                      data-srcset={p.after}
                      type="image/avif"
                    />
                    <source
                      data-srcset={webpOf(p.after)}
                      type="image/webp"
                    />
                    <img
                      data-src={webpOf(p.after)}
                      alt={p.afterAlt}
                      width="1000"
                      height="667"
                      decoding="async"
                    />
                  </picture>
                </div>
              </div>
              <span className="tag t-b">{props.beforeTag}</span>
              <span className="tag t-a">{props.afterTag}</span>
              <span className="handle" aria-hidden="true"></span>
            </div>
            <figcaption>{p.caption}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
