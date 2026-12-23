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
import { StudioEarlyAccess, StudioCard } from "./StudioEarlyAccess";
import { loadStudioOffer } from "./studioOffer";
import type { StudioEarlyOffer } from "@/types/listingStudioClient";
import { BookingCard } from "../dashboard/components/ClientBookingPrompt";
import { hasClientBookingLogin, takeClientBookingLogin } from "../dashboard/utils/clientBookingLogin";
import { PromptFrame, type CardPosition } from "./PromptFrame";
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
  deck,
  q,
  close,
  submit,
}: {
  q: Question;
  phone?: boolean;
  deck?: CardPosition;
  close: (all?: boolean) => void;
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
    <PromptFrame
      className={phone ? "ci-card ci-phone" : "ci-card"}
      deck={deck}
      question
      close={close}
      seconds={20}
      paused={Boolean(answer || comment || error)}
      locked={saving || done}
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
      <button
        type="button"
        onClick={() => close()}
        disabled={saving}
        aria-label="Close"
        className="ci-close"
      >
        <X />
      </button>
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
            <button type="button" disabled={saving} onClick={() => close()}>Skip this week</button>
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
    </PromptFrame>
  );
}

interface PhoneOptions {
  bookingEligible: boolean;
  onBook: () => void;
  onFinished?: () => void;
}

interface PromptBatch {
  offer: Offer | null;
  studio: StudioEarlyOffer | null;
}

export function ClientCheckin({ mobile }: { mobile?: PhoneOptions } = {}) {
  const { user, isImpersonating, role } = useAuth();
  const accountId = String(user?.id);
  const phone = Boolean(mobile);
  const [batch, setBatch] = useState<PromptBatch | null>(null);
  const [reviewFinished, setReviewFinished] = useState(false);
  const allowed = role === "client" && !isImpersonating && !!user?.id;
  useEffect(() => {
    if (!allowed || getImpersonatedUserId()) return;
    const controller = new AbortController();
    let live = true,
      timer: number,
      pending = false,
      finished = false;
    let failures = 0;
    let last = Date.now(),
      queued: PromptBatch | undefined;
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
        setBatch(queued);
        finished = true;
        return;
      }
      pending = true;
      try {
        const result = await checkin<{ offer: Offer | null }>("offer", "POST");
        if (!live) return;
        // Only build a phone stack once feedback eligibility is known.
        const studio = phone ? await loadStudioOffer(accountId, controller.signal) : null;
        if (!live) return;
        queued = { offer: result.offer, studio };
        if (blocked() || Date.now() - last < 10000) {
          pending = false;
          reset();
          return;
        }
        setBatch(queued);
      } catch {
        // Unknown review eligibility must not let a promotion jump the queue.
        if (live && ++failures < 3) {
          pending = false;
          reset();
        } else if (live && phone) {
          // Unavailable feedback must not block a fresh booking invitation.
          queued = { offer: null, studio: null };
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
      controller.abort();
      setBatch(null);
      setReviewFinished(false);
    };
    window.addEventListener("shoot-media-download-started", defer);
    events.forEach((e) => window.addEventListener(e, reset, true));
    reset();
    return () => {
      controller.abort();
      window.removeEventListener("shoot-media-download-started", defer);
      live = false;
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset, true));
    };
  }, [accountId, allowed, phone]);
  if (!allowed || !batch) return null;
  if (mobile) {
    return <MobilePrompts accountId={accountId} batch={batch} {...mobile} />;
  }
  const { offer } = batch;
  if (!offer || reviewFinished) return <StudioEarlyAccess accountId={accountId} />;
  return <QuestionCard offer={offer} advance={() => setReviewFinished(true)} />;
}

function QuestionCard({ offer, deck, advance }: {
  offer: Offer;
  deck?: CardPosition;
  advance: (all?: boolean) => void;
}) {
  const answered = useRef(false);
  const respond = (body: unknown) => checkin(offer.id + "/respond", "POST", body);
  return (
    <Prompt
      q={offer.question}
      deck={deck}
      close={(all) => {
        if (!answered.current) {
          answered.current = true;
          void respond({ skip: true }).catch(() => {});
        }
        advance(all);
      }}
      submit={async (answer, comment) => {
        await respond({ answer, comment });
        answered.current = true;
      }}
    />
  );
}

const cardTitles = {
  question: "Weekly feedback",
  video: "Listing Studio",
  starter: "Starter offer",
  booking: "Book a shoot",
};
type CardId = keyof typeof cardTitles;

function MobilePrompts({ accountId, batch, bookingEligible, onBook, onFinished }: PhoneOptions & {
  accountId: string;
  batch: PromptBatch;
}) {
  const { offer, studio } = batch;
  const [cards, setCards] = useState<CardId[]>(() => {
    const items: CardId[] = [];
    if (offer) items.push("question");
    if (studio && Date.parse(studio.expiresAt) > Date.now()) {
      if (!studio.resume) items.push("video");
      items.push("starter");
    }
    if (bookingEligible && hasClientBookingLogin(accountId)) items.push("booking");
    return items;
  });
  const [index, setIndex] = useState(0);
  // Consume a login once, even if Close all skips a booking lower in the stack.
  useEffect(() => { takeClientBookingLogin(accountId); }, [accountId]);

  // Do not advertise a pending visit or stale price if the account refreshes.
  const visible = bookingEligible ? cards : cards.filter(id => id !== "booking");
  const current = visible[index];
  useEffect(() => {
    if (!current) onFinished?.();
  }, [current, onFinished]);
  const deck = { labels: visible.map(id => cardTitles[id]), position: index + 1 };
  const advance = (all = false) => {
    // An ended video and an active swipe may finish on the same frame.
    // Use the source index so they cannot consume the next card as well.
    if (all) { setCards([]); return; }
    if (studio && Date.parse(studio.expiresAt) <= Date.now()) {
      setCards(items => items.filter((id, i) => i <= index || (id !== "video" && id !== "starter")));
    }
    setIndex(previous => previous === index ? index + 1 : previous);
  };
  if (current === "question" && offer) {
    return <QuestionCard offer={offer} deck={deck} advance={advance} />;
  }
  if ((current === "video" || current === "starter") && studio) {
    const setVideo = (show: boolean) => {
      if (!show) return advance();
      if (cards[index - 1] === "video") setIndex(index - 1);
      else setCards(items => [...items.slice(0, index), "video", ...items.slice(index)]);
    };
    return <StudioCard key={current} accountId={accountId} offer={studio}
      video={current === "video"} setVideo={setVideo} finish={advance} deck={deck} />;
  }
  if (current === "booking") {
    return (
      <PromptFrame className="client-prompt booking-prompt-dialog" deck={deck}
        seconds={12} close={advance}>
        <BookingCard close={() => advance()} onBook={() => { advance(true); onBook(); }} />
      </PromptFrame>
    );
  }
  return null;
}
