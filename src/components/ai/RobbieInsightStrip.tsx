import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/components/auth/AuthProvider";
import { ReproAiIcon } from "@/components/icons/ReproAiIcon";
import { cn } from "@/lib/utils";
import { fetchRobbieInsights, INSIGHTS_REFRESH_MS, type InsightPriority, type RobbieInsight } from "@/services/robbieInsightsService";
import type { UserRole } from "@/types/auth";
import type { AiChatRequest } from "@/types/ai";
import { useReducedMotion } from "@/hooks/useReducedMotion";

interface RobbieInsightStripProps {
  role?: UserRole;
  className?: string;
}

const ROTATION_INTERVAL_MS = 5000;

const priorityMeta: Record<InsightPriority, { label: string; badgeClass: string; dotClass: string }> = {
  blocking: {
    label: "Blocking",
    badgeClass:
      "border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200",
    dotClass: "bg-rose-500",
  },
  attention: {
    label: "Needs attention",
    badgeClass:
      "border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200",
    dotClass: "bg-amber-500",
  },
  insight: {
    label: "Insight",
    badgeClass:
      "border-sky-200 bg-sky-100 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200",
    dotClass: "bg-sky-500",
  },
  assistive: {
    label: "Assist",
    badgeClass:
      "border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200",
    dotClass: "bg-emerald-500",
  },
};

const allowedRoles: UserRole[] = ["admin", "superadmin", "editing_manager", "salesRep", "client", "photographer", "editor"];


export const RobbieInsightStrip: React.FC<RobbieInsightStripProps> = ({ role, className }) => {
  const { role: authRole, session } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const activeRole = role ?? authRole;
  const isAllowedRole = Boolean(activeRole && allowedRoles.includes(activeRole));
  const roleKey = (activeRole === "superadmin" ? "admin" : activeRole) ?? "admin";
  const currentRoute = location.pathname;
  const currentPage = useMemo(() => {
    if (currentRoute.startsWith("/dashboard")) return "dashboard";
    if (currentRoute.startsWith("/shoot-history")) return "shoot_history";
    if (currentRoute.startsWith("/shoots/")) return "shoot_details";
    if (currentRoute.startsWith("/book-shoot")) return "book_shoot";
    if (currentRoute.startsWith("/availability")) return "availability";
    if (currentRoute.startsWith("/accounting")) return "accounting";
    if (currentRoute.startsWith("/invoices")) return "invoices";
    if (currentRoute.startsWith("/marketing-studio/listing")) return "ai_editing";
    if (currentRoute.startsWith("/reports")) return "reports";
    if (currentRoute.startsWith("/settings")) return "settings";
    return undefined;
  }, [currentRoute]);

  const [apiInsights, setApiInsights] = useState<RobbieInsight[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isInputMode, setIsInputMode] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
  const prefersReducedMotion = useReducedMotion();
  const active = isAllowedRole && pageVisible && inView;

  useEffect(() => {
    const updateVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', updateVisibility);
    updateVisibility();
    const node = rootRef.current;
    const observer = node && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
      : null;
    if (node) observer?.observe(node);
    return () => {
      document.removeEventListener('visibilitychange', updateVisibility);
      observer?.disconnect();
    };
  }, [isAllowedRole]);

  const refreshSequence = useRef(0);
  const refreshController = useRef<AbortController | null>(null);
  const fetchInsights = useCallback(async (signal: AbortSignal) => {
    if (!active || document.hidden) return;
    const sequence = ++refreshSequence.current;
    const result = await fetchRobbieInsights();
    // A shared request can finish after this strip unmounts or changes identity.
    if (signal.aborted || sequence !== refreshSequence.current) return;
    setApiInsights(result.insights);
    setError(result.error);
    setIsLoading(false);
  }, [active]);

  useEffect(() => {
    setApiInsights([]);
    setError(null);
    setIsLoading(true);
  }, [roleKey, session?.accessToken, session?.user?.id]);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    refreshController.current = controller;
    const refresh = () => { void fetchInsights(controller.signal); };
    refresh();
    const interval = window.setInterval(refresh, INSIGHTS_REFRESH_MS);
    window.addEventListener('storage', refresh);
    return () => {
      controller.abort();
      refreshController.current = null;
      window.clearInterval(interval);
      window.removeEventListener('storage', refresh);
    };
  }, [active, fetchInsights, roleKey, session?.accessToken, session?.user?.id]);

  // Use API insights - prioritize blocking and rotate through the top insights
  const insights = useMemo(() => {
    if (!isAllowedRole) return [];
    // Sort by priority: blocking first, then attention, then insight, then assistive
    const priorityOrder: Record<InsightPriority, number> = {
      blocking: 0,
      attention: 1,
      insight: 2,
      assistive: 3,
    };
    const sorted = [...apiInsights].sort(
      (a, b) => (priorityOrder[a.priority] ?? 99) - (priorityOrder[b.priority] ?? 99)
    );
    return sorted.slice(0, 5);
  }, [isAllowedRole, apiInsights]);

  useEffect(() => {
    setActiveIndex(0);
  }, [roleKey, apiInsights]);

  const activeInsight = insights[activeIndex];
  
  const placeholderMessage = isLoading
    ? "Thinking"
    : error
    ? error
    : "No insights yet — ask me anything.";

  const displayInsight: RobbieInsight = activeInsight ?? {
    id: "robbie-placeholder",
    priority: "assistive",
    message: placeholderMessage,
    prompt: "",
    action: "",
  };

  const isThinking = isLoading && !activeInsight;
  const showingRequest = active && isThinking && !isInputMode;

  // Display complete messages once; character-by-character updates kept the
  // dashboard rendering dozens of times a second even when nobody used it.
  useEffect(() => {
    if (!active || isPaused || prefersReducedMotion || insights.length <= 1) return;

    const timeout = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % insights.length);
    }, ROTATION_INTERVAL_MS);

    return () => window.clearTimeout(timeout);
  }, [active, activeIndex, insights, isPaused, prefersReducedMotion]);

  if (!isAllowedRole) return null;

  const meta = priorityMeta[displayInsight.priority];
  const isInteractive = Boolean(activeInsight && activeInsight.prompt);

  const handleOpenChat = () => {
    if (!activeInsight || !activeInsight.prompt) {
      if (error && refreshController.current) {
        void fetchInsights(refreshController.current.signal);
      }
      return;
    }
    const context: AiChatRequest["context"] = {
      mode: "insight",
      intent: activeInsight.intent,
      source: "robbie_insight_strip",
      page: currentPage,
      route: currentRoute,
      insightId: activeInsight.id,
      insightType: activeInsight.insightType,
      entity: activeInsight.entity,
      filters: activeInsight.filters,
      insightPriority: activeInsight.priority,
      insightSummary: activeInsight.message,
      insightAction: activeInsight.action,
      role: roleKey,
    };

    if (currentRoute === "/chat-with-reproai") {
      window.dispatchEvent(
        new CustomEvent("robbie-insight-send", {
          detail: {
            message: activeInsight.prompt,
            context,
            source: "robbie_insight_strip",
          },
        }),
      );
      return;
    }

    navigate("/chat-with-reproai", {
      state: {
        initialMessage: activeInsight.prompt,
        context,
        source: "robbie_insight_strip",
      },
    });
  };

  const enterInputMode = () => {
    setIsInputMode(true);
    setIsPaused(true);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const exitInputMode = () => {
    setIsInputMode(false);
    setInputValue("");
    setIsPaused(false);
  };

  const submitInputMessage = () => {
    const message = inputValue.trim();
    if (!message) {
      exitInputMode();
      return;
    }
    const context: AiChatRequest["context"] = {
      mode: "general",
      source: "robbie_insight_strip",
      page: currentPage,
      route: currentRoute,
      role: roleKey,
    };
    navigate("/chat-with-reproai", {
      state: {
        initialMessage: message,
        context,
        source: "robbie_insight_strip",
      },
    });
    exitInputMode();
  };

  return (
    <div
      ref={rootRef}
      onClick={() => {
        if (isInputMode) return;
        if (currentRoute === "/chat-with-reproai" && activeInsight?.prompt) {
          handleOpenChat();
          return;
        }
        enterInputMode();
      }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => {
        if (!isInputMode) setIsPaused(false);
      }}
      className={cn(
        "group relative flex w-full cursor-text items-center gap-3 overflow-hidden rounded-2xl bg-transparent px-4 py-2 transition",
        className,
      )}
    >
      <div
        className="flex items-center gap-2.5"
        onClick={(event) => {
          event.stopPropagation();
          if (isInputMode) {
            exitInputMode();
          }
        }}
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10">
          <ReproAiIcon
            state={showingRequest ? "thinking" : error && !isInputMode && !activeInsight ? "worried" : "ready"}
            motion={showingRequest && !prefersReducedMotion ? "loop" : "off"}
            className="h-4 w-4"
          />
        </div>
        <div className="flex flex-col">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Robbie
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 flex items-center gap-2">
        {isInputMode ? (
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitInputMessage();
              } else if (event.key === "Escape") {
                event.preventDefault();
                exitInputMode();
              }
            }}
            onBlur={() => {
              if (!inputValue.trim()) {
                exitInputMode();
              }
            }}
            placeholder="Ask Robbie anything…"
            aria-label="Ask Robbie anything"
            className="min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground/70 outline-none"
          />
        ) : (
          <>
            {!isThinking && (
              <span
                className={cn("shrink-0 inline-block h-2 w-2 rounded-full", meta.dotClass)}
                title={meta.label}
                aria-label={meta.label}
              />
            )}
            <AnimatePresence mode="wait">
              <motion.div
                key={displayInsight.id}
                role={showingRequest ? "status" : undefined}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.35 }}
                className={cn(
                  "min-w-0 text-sm font-medium text-foreground/90 truncate",
                  isThinking && "text-primary drop-shadow-[0_0_10px_rgba(59,130,246,0.65)]"
                )}
                title={displayInsight.message}
              >
                {displayInsight.message}
              </motion.div>
            </AnimatePresence>
          </>
        )}
      </div>

      {!isInputMode && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            handleOpenChat();
          }}
          onKeyDown={(event) => {
            if (!isInteractive && !error) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              handleOpenChat();
            }
          }}
          aria-label={`Robbie insight: ${displayInsight.message}`}
          className="hidden items-center gap-1 text-xs font-semibold text-muted-foreground opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 sm:flex"
        >
          <span>View details</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      )}
    </div>
  );
};
