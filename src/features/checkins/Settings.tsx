import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { checkin, type Question } from "./api";
import { Prompt } from "./Checkin";
type Campaign = {
  automatic_summary: boolean;
  enabled: boolean;
  days: number;
  recap: string | null;
  questions: Question[];
  version: number;
};
type Feedback = {
  name: string;
  id: string;
  question: Question;
  answer: string;
  comment: string;
  flagged: boolean;
  assigned_to: number | null;
  resolved_at: string | null;
  answered_at: string;
  shoot_id: number | null;
};
type Report = {
  campaign: Campaign;
  responses: { data: Feedback[]; last_page: number; total: number };
  reps: { id: number; name: string }[];
  weeks: { week: string; offers: number; answers: number; flags: number }[];
};
const field = "rounded-lg border p-2 bg-background text-foreground max-w-full";
function Editor({
  initial,
  reload,
}: {
  initial: Campaign;
  reload: () => void;
}) {
  const [cfg, set] = useState(initial),
    [index, select] = useState(0),
    [preview, show] = useState<"desktop" | "phone" | null>(null),
    [message, status] = useState("");
  const q = cfg.questions[index];
  const update = (patch: Partial<Question>) =>
    set({
      ...cfg,
      questions: cfg.questions.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    });
  return (
    <details>
      <summary className="cursor-pointer font-semibold">
        Campaign settings · {initial.enabled ? "Active" : "Paused"}
      </summary>
      <form
        className="grid gap-3 py-4"
        onChange={() => status("")}
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            set(await checkin<Campaign>("campaign", "PUT", cfg));
            reload();
            status("Saved");
          } catch (err) {
            status((err as Error).message);
          }
        }}
      >
        <label>
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => set({ ...cfg, enabled: e.target.checked })}
          />{" "}
          Enable client check-ins
        </label>
        <label>
          <input
            type="checkbox"
            checked={cfg.automatic_summary}
            onChange={(e) =>
              set({ ...cfg, automatic_summary: e.target.checked })
            }
          />{" "}
          Prepare Robbie summaries on Mondays at 8 AM Eastern using answer
          counts only
        </label>
        <label>
          Minimum days between prompts{" "}
          <input
            className={field}
            required
            type="number"
            min={7}
            max={90}
            value={cfg.days}
            onChange={(e) => set({ ...cfg, days: Number(e.target.value) })}
          />
        </label>
        <p>
          Clients with 4+ bookings in 30 days qualify weekly, 2–3 every two
          weeks and fewer monthly. The longer interval applies.
        </p>
        <select
          aria-label="Question"
          className={field}
          value={index}
          onChange={(e) => select(+e.target.value)}
        >
          {cfg.questions.map((item, i) => (
            <option key={item.key} value={i}>
              {item.key} · {item.title}
            </option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={q.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
          />{" "}
          Enable this question
        </label>
        <input
          className={field}
          required
          aria-label="Question text"
          value={q.prompt}
          maxLength={130}
          onChange={(e) => update({ prompt: e.target.value })}
        />
        <div className="flex flex-wrap gap-3">
          <label>
            Start (Eastern){" "}
            <input
              type="date"
              className={field}
              value={q.start || ""}
              onChange={(e) => update({ start: e.target.value || null })}
            />
          </label>
          <label>
            Clients{" "}
            <select
              className={field}
              value={q.audience}
              onChange={(e) => update({ audience: e.target.value })}
            >
              {["all", "frequent", "regular", "occasional"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Artwork{" "}
            <select
              className={field}
              value={q.art}
              onChange={(e) => update({ art: +e.target.value })}
            >
              {cfg.questions.slice(0, 14).map((item, i) => (
                <option value={i + 1} key={i}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        {q.type === "recap" && (
          <textarea
            className={field}
            maxLength={400}
            placeholder="Only list shipped improvements. Leave blank to omit the recap."
            value={cfg.recap || ""}
            onChange={(e) => set({ ...cfg, recap: e.target.value || null })}
          />
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => show("desktop")}
          >
            Preview
          </Button>
          <Button type="button" variant="outline" onClick={() => show("phone")}>
            Phone preview
          </Button>
          <Button type="submit">Save campaign</Button>
        </div>
        <p role="status">{message}</p>
      </form>
      {preview && (
        <Prompt
          phone={preview === "phone"}
          q={{
            ...q,
            message: cfg.recap || "",
            prompt: q.prompt.replace("{photographer}", "Jamie"),
          }}
          close={() => show(null)}
        />
      )}
    </details>
  );
}
function Answer({ row }: { row: Feedback }) {
  return (
    <div className="break-words space-y-1">
      <strong>{row.name}</strong> · {row.answered_at.slice(0, 10)}{" "}
      {row.shoot_id && " · Shoot #" + row.shoot_id}
      {row.flagged && !row.resolved_at && (
        <b className="text-red-600"> · Needs attention</b>
      )}
      <p>{row.question.prompt}</p>
      <b>{row.answer}</b>
      <p>{row.comment}</p>
    </div>
  );
}
function Manage() {
  const [page, go] = useState(1),
    [open, filter] = useState(false),
    [message, status] = useState(""),
    [summary, display] = useState("");
  const { data, error, refetch } = useQuery({
    queryKey: ["checkin-report", page, open],
    queryFn: () =>
      checkin<Report>("report?page=" + page + "&open=" + Number(open)),
    gcTime: 0,
  });
  if (!data) return <p>{error?.message || "Loading feedback…"}</p>;
  const follow = async (
    row: Feedback,
    assigned_to: number | null,
    resolved: boolean,
  ) => {
    try {
      await checkin(row.id + "/followup", "PUT", { assigned_to, resolved });
      status("");
      await refetch();
    } catch (e) {
      status((e as Error).message);
    }
  };
  return (
    <>
      <Editor initial={data.campaign} reload={() => void refetch()} />
      <h4 className="font-semibold">Weekly trends · Eastern time</h4>
      {data.weeks.map((w) => (
        <div
          key={w.week}
          className="flex items-center flex-wrap justify-between gap-2"
        >
          {w.week} · {w.answers}/{w.offers} answered · {w.flags} flagged
          {!!Number(w.answers) && (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                display("Summarizing response counts…");
                try {
                  const r = await checkin<{ summary: string }>(
                    "summary",
                    "POST",
                    { week: w.week },
                  );
                  display(w.week + " · " + r.summary);
                } catch {
                  display("Robbie is unavailable. Try again later.");
                }
              }}
            >
              Robbie summary
            </Button>
          )}
        </div>
      ))}
      {summary && <p role="status">{summary}</p>}
      <label>
        <input
          type="checkbox"
          checked={open}
          onChange={(e) => {
            filter(e.target.checked);
            go(1);
          }}
        />{" "}
        Only unresolved flags
      </label>
      <p>{data.responses.total} responses</p>
      <p role="alert">{message}</p>
      {data.responses.data.map((row) => (
        <div key={row.id} className="space-y-2 border-t pt-3">
          <Answer row={row} />
          <select
            aria-label="Assign follow-up"
            className={field}
            value={row.assigned_to || ""}
            onChange={(e) =>
              void follow(
                row,
                Number(e.target.value) || null,
                !!row.resolved_at,
              )
            }
          >
            <option value="">Unassigned</option>
            {data.reps.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            onClick={() => void follow(row, row.assigned_to, !row.resolved_at)}
          >
            {row.resolved_at ? "Reopen" : "Resolve"}
          </Button>
        </div>
      ))}
      <div>
        <Button disabled={page === 1} onClick={() => go(page - 1)}>
          Previous
        </Button>{" "}
        <Button
          disabled={page >= data.responses.last_page}
          onClick={() => go(page + 1)}
        >
          Next
        </Button>
      </div>
    </>
  );
}
function Preference() {
  const [enabled, set] = useState<boolean>(),
    [error, fail] = useState(""),
    [saving, busy] = useState(false);
  useEffect(() => {
    checkin<{ enabled: boolean }>("preference")
      .then((r) => set(r.enabled))
      .catch((e) => fail(e.message));
  }, []);
  return (
    <label>
      <input
        type="checkbox"
        disabled={saving || enabled === undefined}
        checked={!!enabled}
        onChange={async (e) => {
          busy(true);
          fail("");
          try {
            set(
              (
                await checkin<{ enabled: boolean }>("preference", "PUT", {
                  enabled: e.target.checked,
                })
              ).enabled,
            );
          } catch (err) {
            fail((err as Error).message);
          } finally {
            busy(false);
          }
        }}
      />{" "}
      Show occasional feedback questions on my dashboard. {error}
    </label>
  );
}
function Assigned() {
  const { data, error } = useQuery({
    queryKey: ["checkin-assigned"],
    queryFn: () => checkin<Feedback[]>("mine"),
    gcTime: 0,
  });
  return (
    <>
      {error?.message ||
        (!data
          ? "Loading…"
          : !data.length
            ? "No assigned follow-ups."
            : data.map((row) => <Answer key={row.id} row={row} />))}
    </>
  );
}
export function CheckinSettings({ role }: { role: string }) {
  if (!["client", "admin", "superadmin", "salesRep"].includes(role))
    return null;
  return (
    <div className="rounded-xl border bg-card p-5 space-y-4 text-sm">
      <h3 className="font-semibold text-lg">Client check-ins</h3>
      {role === "client" ? (
        <Preference />
      ) : role === "salesRep" ? (
        <Assigned />
      ) : (
        <Manage />
      )}
    </div>
  );
}
