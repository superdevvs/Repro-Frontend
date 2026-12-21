import { API_BASE_URL } from "@/config/env";
import { getApiHeaders } from "@/services/api";
export type Question = {
  key: string;
  title: string;
  type: string;
  prompt: string;
  options: string[];
  icons: string[];
  art: number;
  message?: string;
  enabled: boolean;
  start: string | null;
  audience: string;
};
export type Offer = { id: string; question: Question };
export async function checkin<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const res = await fetch(API_BASE_URL + "/api/checkins/" + path, {
    method,
    headers: getApiHeaders(),
    cache: "no-store",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok)
    throw new Error(
      res.status === 409
        ? "This has changed. Reload the page to continue."
        : res.status === 422
          ? "Check your entries and the client’s assigned representative."
          : "Could not complete this request. Try again.",
    );
  return res.json();
}
