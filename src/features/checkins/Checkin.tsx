import { useState, useEffect, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Calendar,
  Tag,
  RefreshCw,
  Camera,
  CheckCircle,
  MessageCircle,
  Zap,
  Timer,
  Clock,
  Clapperboard,
  Sofa,
  Film,
  User,
  Sparkles,
  MapPin,
  Search,
  Download,
  Receipt,
  SlidersHorizontal,
  Smartphone,
  BellOff,
  BellPlus,
  Home,
  Users,
  Image,
  Layers,
  X,
  Star,
  Angry,
  Frown,
  Meh,
  Smile,
  Laugh,
} from "lucide-react";
import { getImpersonatedUserId } from "@/services/api";
import { useAuth } from "@/components/auth/AuthProvider";
import { checkin, type Offer, type Question } from "./api";
import { StudioEarlyAccess } from "./StudioEarlyAccess";
import "./checkin.css";

const icons = {
  Calendar,
  Tag,
  RefreshCw,
  Camera,
  CheckCircle,
  MessageCircle,
  Zap,
  Timer,
  Clock,
  Clapperboard,
  Sofa,
  Film,
  User,
  Sparkles,
  MapPin,
  Search,
  Download,
  Receipt,
  SlidersHorizontal,
  Smartphone,
  BellOff,
  BellPlus,
  Home,
  Users,
  Image,
  Layers,
};
const styles = [
  "Bright and airy",
  "Natural and realistic",
  "Vibrant and colorful",
  "Warm and inviting",
];
const faces = [Angry, Frown, Meh, Smile, Laugh];
const labels = ["Poor", "Fair", "Okay", "Good", "Excellent"];

export function Prompt({
  phone,
  q,
  close,
  submit,
}: {
  q: Question;
  phone?: boolean;
  close: () => void;
  submit?: (answer: string, comment: string) => Promise<unknown>;
}) {
  const [answer, pick] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [saving, busy] = useState(false);
  const [done, finish] = useState(false);
  useEffect(() => {
    if (done) {
      const t = setTimeout(close, 2000);
      return () => clearTimeout(t);
    }
  }, [done, close]);
  const photos = q.type === "photos",
    score = q.type === "score",
    text = q.type === "text",
    recap = q.type === "recap";
  const choices = photos ? styles : q.options;
  async function send() {
    if ((!recap && !answer.trim()) || saving) return;
    busy(true);
    setError("");
    try {
      await submit?.(recap ? "acknowledged" : answer.trim(), comment.trim());
      if (recap) return close();
      finish(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy(false);
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !saving) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="ci-backdrop" />
        <Dialog.Content
          aria-describedby={undefined}
          className={phone ? "ci-card ci-phone" : "ci-card"}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            document.querySelector<HTMLElement>(".ci-card h2")?.focus();
          }}
        >
          <header>
            <div>
              <b>
                {recap
                  ? "Product update"
                  : submit
                    ? "Question of the week · " +
                      (text ? "15" : score || photos ? "8" : "5") +
                      " sec"
                    : "Preview"}
              </b>
              <Dialog.Title tabIndex={-1}>
                {done ? "Thank you for sharing!" : q.prompt}
              </Dialog.Title>
            </div>
            <img
              alt=""
              src={
                "/checkins/" +
                String(done ? 13 : q.art).padStart(2, "0") +
                ".webp"
              }
            />
          </header>
          <Dialog.Close
            disabled={saving}
            aria-label="Close"
            className="ci-close"
          >
            <X />
          </Dialog.Close>
          <section>
            {done ? (
              <p role="status">You’re helping us make every shoot better.</p>
            ) : recap ? (
              <p className="whitespace-pre-line">{q.message}</p>
            ) : (
              <>
                {choices.length > 0 ? (
                  <div className={photos ? "ci-photos" : "grid gap-2"}>
                    {choices.map((s, i) => {
                      const Icon =
                        icons[q.icons[i] as keyof typeof icons] ||
                        MessageCircle;
                      return (
                        <button
                          disabled={saving}
                          key={s}
                          aria-pressed={answer === s}
                          onClick={() => pick(s)}
                        >
                          {photos ? (
                            <img
                              src="/images/lightbox-edits/golden-hour-interior.webp"
                              alt=""
                            />
                          ) : (
                            <Icon size={21} />
                          )}
                          <span>{s}</span>
                          <i />
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  !text && (
                    <>
                      <div className={"ci-scale " + q.type}>
                        {Array.from({ length: score ? 11 : 5 }, (_, i) => {
                          const value = String(score ? i : i + 1),
                            Icon = faces[i];
                          return (
                            <button
                              disabled={saving}
                              key={i}
                              aria-label={
                                score ? value : labels[i] + " (" + value + "/5)"
                              }
                              aria-pressed={answer === value}
                              onClick={() => pick(value)}
                            >
                              {score ? (
                                value
                              ) : q.type === "stars" ? (
                                <Star
                                  fill={
                                    Number(answer) >= i + 1
                                      ? "currentColor"
                                      : "none"
                                  }
                                />
                              ) : (
                                <Icon />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex justify-between text-xs mt-2">
                        <span>{score ? "Not at all likely" : "Poor"}</span>
                        {score ? "Extremely likely" : "Excellent"}
                      </div>
                    </>
                  )
                )}
                {(text || answer) && (
                  <textarea
                    maxLength={300}
                    rows={text ? 5 : 2}
                    aria-label={text ? "Your answer" : "Optional comment"}
                    placeholder={
                      text ? "Share your idea…" : "Add a comment (optional)"
                    }
                    disabled={saving}
                    value={text ? answer : comment}
                    onChange={(e) => (text ? pick : setComment)(e.target.value)}
                  />
                )}
              </>
            )}
            {error && (
              <p role="alert" className="text-red-600">
                {error}
              </p>
            )}
          </section>
          {!done && (
            <footer>
              {!recap && (
                <Dialog.Close disabled={saving}>Skip this week</Dialog.Close>
              )}
              <button
                className="ci-send"
                disabled={saving || (!recap && !answer.trim())}
                onClick={send}
              >
                {recap ? "Got it" : saving ? "Sending…" : "Send answer"}
              </button>
            </footer>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ClientCheckin() {
  const { user, isImpersonating, role } = useAuth();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [reviewFinished, setReviewFinished] = useState(false);
  const answered = useRef(false);
  const allowed = role === "client" && !isImpersonating && !!user?.id;
  useEffect(() => {
    if (!allowed || getImpersonatedUserId()) return;
    let live = true,
      timer: number,
      pending = false,
      finished = false;
    let failures = 0;
    let last = Date.now(),
      queued: Offer | null | undefined;
    const blocked = () =>
      document.hidden ||
      !document.hasFocus() ||
      !!getImpersonatedUserId() ||
      !!document.querySelector(
        "[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[aria-modal=true],[data-checkin-busy=true]",
      ) ||
      document.activeElement?.matches(
        "input,textarea,select,[contenteditable=true]",
      );
    function reset() {
      last = Date.now();
      clearTimeout(timer);
      if (!finished && !pending && live) timer = window.setTimeout(run, 10000);
    }
    async function run() {
      if (blocked()) return reset();
      if (queued !== undefined) {
        setOffer(queued);
        setReviewFinished(!queued);
        finished = true;
        return;
      }
      pending = true;
      try {
        const result = await checkin<{ offer: Offer | null }>("offer", "POST");
        if (!live) return;
        queued = result.offer;
        if (blocked() || Date.now() - last < 10000) {
          pending = false;
          reset();
          return;
        }
        setOffer(queued);
        setReviewFinished(!queued);
      } catch {
        // Unknown review eligibility must not let a promotion jump the queue.
        if (live && ++failures < 3) {
          pending = false;
          reset();
        }
      } finally {
        if (pending) finished = true;
      }
    }
    const events = [
      "pointerdown",
      "pointermove",
      "keydown",
      "scroll",
      "focus",
      "visibilitychange",
    ];
    // Browser-managed downloads have no reliable completion event. Defer until the next visit.
    const defer = () => {
      live = false;
      clearTimeout(timer);
      setOffer(null);
      setReviewFinished(false);
    };
    window.addEventListener("shoot-media-download-started", defer);
    events.forEach((e) => window.addEventListener(e, reset, true));
    reset();
    return () => {
      window.removeEventListener("shoot-media-download-started", defer);
      live = false;
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset, true));
    };
  }, [allowed, user?.id]);
  if (!allowed) return null;
  if (!offer) return reviewFinished ? <StudioEarlyAccess accountId={String(user?.id)} /> : null;
  const respond = (body: unknown) =>
    checkin(offer.id + "/respond", "POST", body);
  return (
    <Prompt
      q={offer.question}
      close={() => {
        setOffer(null);
        setReviewFinished(true);
        if (!answered.current) void respond({ skip: true }).catch(() => {});
      }}
      submit={async (answer, comment) => {
        await respond({ answer, comment });
        answered.current = true;
      }}
    />
  );
}
