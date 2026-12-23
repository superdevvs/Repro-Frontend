import { useState, useEffect, useRef, useContext } from "react";
import { ClientVisitContext } from "./clientVisit";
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
        onClick={() => close(Boolean(deck))}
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
  const visit = useContext(ClientVisitContext);
  const [batch, setBatch] = useState<PromptBatch | null>(null);
  const [reviewFinished, setReviewFinished] = useState(false);
  const allowed = role === "client" && !isImpersonating && !!user?.id;
  useEffect(() => {
    if (!allowed || getImpersonatedUserId() || visit?.presented || visit?.downloaded) return;
    const delay = phone ? 1200 : 10000;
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
      (!phone && !document.hasFocus()) ||
      !!getImpersonatedUserId() ||
      !!document.querySelector(
        ':is([role=dialog],[role=alertdialog],[role=menu],[role=listbox],[aria-modal=true]):not([hidden]):not([data-state=closed]),[data-checkin-busy=true]',
      ) ||
      document.activeElement?.matches(
        "input,textarea,select,[contenteditable=true]",
      );
    function reset() {
      last = Date.now();
      clearTimeout(timer);
      if (!finished && !pending && live) timer = window.setTimeout(run, delay);
    }
    function present(batch: PromptBatch) {
      if (visit) visit.presented = true;
      setBatch(batch);
    }
    async function run() {
      if (blocked()) return reset();
      if (queued !== undefined) {
        present(queued);
        finished = true;
        return;
      }
      pending = true;
      try {
        // The POST reserves this week's question. Navigation during a slow
        // response must not consume the question or ask for it twice.
        const feedback = visit?.feedback ?? checkin<{ offer: Offer | null }>("offer", "POST");
        if (visit) visit.feedback = feedback;
        const result = await feedback;
        if (!live) return;
        // Only build a phone stack once feedback eligibility is known.
        const studio = phone ? await loadStudioOffer(accountId, controller.signal) : null;
        if (!live) return;
        queued = { offer: result.offer, studio };
        if (blocked() || Date.now() - last < delay) {
          pending = false;
          reset();
          return;
        }
        present(queued);
      } catch {
        if (visit && live) visit.feedback = undefined;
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
    const events = phone ? ["pointerdown", "keydown", "pageshow", "visibilitychange"] : [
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
  }, [accountId, allowed, phone, visit]);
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
  studio: "Listing Studio",
  booking: "Book a shoot",
};
type CardId = keyof typeof cardTitles;

function MobilePrompts({ accountId, batch, bookingEligible, onBook, onFinished }: PhoneOptions & {
  accountId: string;
  batch: PromptBatch;
}) {
  const { offer, studio } = batch;
  const visit = useContext(ClientVisitContext);
  const [cards, setCards] = useState<CardId[]>(() => {
    const items: CardId[] = [];
    if (offer) items.push("question");
    if (studio && Date.parse(studio.expiresAt) > Date.now()) {
      items.push("studio");
    }
    if (bookingEligible && (visit?.accountId === accountId || hasClientBookingLogin(accountId))) items.push("booking");
    return items;
  });
  const [index, setIndex] = useState(0);
  // Walkthrough, pricing and replay are views of one Studio invitation.
  const [video, setVideo] = useState(!studio?.resume);
  const [showHint, setShowHint] = useState(true);
  const changeStudioView = (next: boolean) => {
    setShowHint(false);
    setVideo(next);
  };
  // Closing the group also consumes a booking lower in the stack.
  useEffect(() => {
    try { takeClientBookingLogin(accountId); } catch { /* The visit also prevents duplicate prompts. */ }
  }, [accountId]);

  // Do not advertise a pending visit or stale price if the account refreshes.
  const visible = bookingEligible ? cards : cards.filter(id => id !== "booking");
  const current = visible[index];
  useEffect(() => {
    if (!current) onFinished?.();
  }, [current, onFinished]);
  const deck = { labels: visible.map(id => cardTitles[id]), position: index + 1, showHint };
  const advance = (all = false) => {
    // An ended video and an active swipe may finish on the same frame.
    // Use the source index so they cannot consume the next card as well.
    if (all) { setCards([]); return; }
    if (studio && Date.parse(studio.expiresAt) <= Date.now()) {
      setCards(items => items.filter((id, i) => i <= index || id !== "studio"));
    }
    setIndex(previous => previous === index ? index + 1 : previous);
  };
  if (current === "question" && offer) {
    return <QuestionCard offer={offer} deck={deck} advance={advance} />;
  }
  if (current === "studio" && studio) {
    return <StudioCard key={video ? "video" : "starter"} accountId={accountId} offer={studio}
      video={video} setVideo={changeStudioView} finish={advance} deck={deck} />;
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
