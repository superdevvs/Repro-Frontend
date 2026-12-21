// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { ClientCheckin } from "./Checkin";
import { checkin } from "./api";
import { listingStudioClient, studioCheckoutUrl } from "@/services/listingStudioClientService";
import type { StudioEarlyOffer } from "@/types/listingStudioClient";
const auth = vi.hoisted(() => ({
  role: "client",
  user: { id: 1 },
  isImpersonating: false,
}));
vi.mock("@/components/auth/AuthProvider", () => ({ useAuth: () => auth }));
vi.mock("@/services/api", () => ({ getImpersonatedUserId: () => null }));
vi.mock("./api", () => ({ checkin: vi.fn() }));
vi.mock("@/services/listingStudioClientService", () => ({
  studioCheckoutUrl: vi.fn(),
  listingStudioClient: {
    earlyOffer: vi.fn(), earlyCheckout: vi.fn(), dismissEarlyOffer: vi.fn(),
  },
}));
const starter: StudioEarlyOffer = {
  plan: { code: "starter", name: "Starter", firstMonthCents: 490, monthlyPriceCents: 4900,
    monthlyCreditCents: 6000, revisionDiscountPercent: 0 },
  dismissals: 0, humanRevisions: true, services: ["Virtual staging", "Decluttering", "Grass enhancement", "Virtual twilight"],
  resume: false, expiresAt: "2027-01-01T00:00:00-05:00",
};
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
describe("Client dashboard check-ins", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T00:00:00Z"));
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(null);
    vi.mocked(listingStudioClient.dismissEarlyOffer).mockResolvedValue(undefined);
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    vi.mocked(checkin).mockResolvedValue({
      offer: {
        id: "offer",
        question: {
          type: "faces",
          prompt: "How did it go?",
          options: [],
          art: 1,
        },
      },
    });
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.useRealTimers();
    auth.isImpersonating = false;
  });
  it("does not promote Studio before a failed review lookup recovers", async () => {
    vi.mocked(checkin).mockRejectedValueOnce(new Error("unavailable"));
    render(<ClientCheckin />);
    await advance(10000);
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
    await advance(10000);
    expect(screen.getByText("Send answer")).toBeTruthy();
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
  });
  it("waits for ten idle seconds, submits once and dismisses the thank-you", async () => {
    render(<ClientCheckin />);
    await advance(9500);
    fireEvent.pointerDown(document.body);
    await advance(9900);
    expect(checkin).not.toHaveBeenCalled();
    await advance(100);
    expect(screen.getByText("Send answer")).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByLabelText("Good (4/5)"));
    fireEvent.click(screen.getByText("Send answer"));
    await advance(1);
    expect(checkin).toHaveBeenLastCalledWith("offer/respond", "POST", {
      answer: "4",
      comment: "",
    });
    expect(screen.getByText("Thank you for sharing!")).toBeTruthy();
    await advance(2000);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(checkin).toHaveBeenCalledTimes(2);
  });
  it("defers while another dialog is present and treats close as a skip", async () => {
    const modal = document.createElement("div");
    modal.setAttribute("role", "dialog");
    document.body.appendChild(modal);
    render(<ClientCheckin />);
    await advance(10000);
    expect(checkin).not.toHaveBeenCalled();
    modal.remove();
    await advance(10000);
    fireEvent.click(screen.getByLabelText("Close"));
    expect(checkin).toHaveBeenLastCalledWith("offer/respond", "POST", {
      skip: true,
    });
  });
  it("defers for the rest of a visit after a download starts", async () => {
    render(<ClientCheckin />);
    await advance(9000);
    window.dispatchEvent(new Event("shoot-media-download-started"));
    await advance(30000);
    expect(checkin).not.toHaveBeenCalled();
  });
  it("never requests a prompt when impersonating", async () => {
    auth.isImpersonating = true;
    render(<ClientCheckin />);
    await advance(20000);
    expect(checkin).not.toHaveBeenCalled();
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
  });
  it("queues Studio after a skipped review and only counts the final close", async () => {
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(starter);
    render(<ClientCheckin />);
    await advance(10001);
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Skip this week"));
    await advance(1);
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Close video and see offer"));
    expect(screen.getByText("Subscribe now · $4.90")).toBeTruthy();
    expect(screen.getByText(/Renews at \$49 per month/)).toBeTruthy();
    expect(screen.getByText(/Renews at \$49 per month/).textContent).toContain(
      "Complete checkout by 11:59 PM Eastern on Dec 31, 2026. Unpaid checkouts start expiring at midnight.",
    );
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Replay video"));
    fireEvent.ended(screen.getByLabelText("Listing Studio photo editing walkthrough"));
    fireEvent.click(screen.getByText("Maybe later"));
    expect(listingStudioClient.dismissEarlyOffer).toHaveBeenCalledExactlyOnceWith(0);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("shows just Studio without a review, and sends a single Starter checkout on repeated clicks", async () => {
    vi.mocked(checkin).mockResolvedValue({ offer: null });
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(starter);
    vi.mocked(listingStudioClient.earlyCheckout).mockImplementation(() => new Promise(() => {}));
    render(<ClientCheckin />);
    await advance(10001);
    expect(screen.queryByText("How did it go?")).toBeNull();
    fireEvent.error(screen.getByLabelText("Listing Studio photo editing walkthrough"));
    const button = screen.getByText("Subscribe now · $4.90");
    fireEvent.click(button);
    fireEvent.click(button);
    expect(listingStudioClient.earlyCheckout).toHaveBeenCalledExactlyOnceWith(starter.plan, expect.any(String));
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
  });
  it("blocks a resume click at midnight even when the browser timer has not run", async () => {
    vi.mocked(checkin).mockResolvedValue({ offer: null });
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue({ ...starter, resume: true });
    render(<ClientCheckin />);
    await advance(10001);
    vi.setSystemTime(new Date(starter.expiresAt));
    fireEvent.click(screen.getByText("Resume checkout · $4.90"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
  });
  it("does not navigate to an open Stripe checkout if its response crosses midnight", async () => {
    vi.mocked(checkin).mockResolvedValue({ offer: null });
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue({ ...starter, resume: true });
    vi.mocked(listingStudioClient.earlyCheckout).mockImplementationOnce(async () => {
      vi.setSystemTime(new Date(starter.expiresAt));
      return { status: "open", url: "https://checkout.stripe.com/c/pay/cs_test_offer" };
    });
    render(<ClientCheckin />);
    await advance(10001);
    vi.setSystemTime(new Date(Date.parse(starter.expiresAt) - 1));
    fireEvent.click(screen.getByText("Resume checkout · $4.90"));
    await advance(1);
    expect(listingStudioClient.earlyCheckout).toHaveBeenCalledTimes(1);
    expect(studioCheckoutUrl).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
  });
  it("waits for review thanks and hides the offer if it expires during playback", async () => {
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue({ ...starter, expiresAt: new Date(Date.now() + 12500).toISOString() });
    render(<ClientCheckin />);
    await advance(10001);
    fireEvent.click(screen.getByLabelText("Good (4/5)"));
    fireEvent.click(screen.getByText("Send answer"));
    await advance(100);
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
    await advance(2000);
    expect(screen.getByLabelText("Close video and see offer")).toBeTruthy();
    await advance(1000);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
  });
  it("suppresses another visit to Studio after the third dismissal", async () => {
    vi.mocked(checkin).mockResolvedValue({ offer: null });
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue({ ...starter, dismissals: 3 });
    render(<ClientCheckin />);
    await advance(10001);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("retries an offline final dismissal without replaying the campaign", async () => {
    vi.mocked(checkin).mockResolvedValue({ offer: null });
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue({ ...starter, dismissals: 2 });
    vi.mocked(listingStudioClient.dismissEarlyOffer).mockRejectedValueOnce(new Error("offline"));
    const visit = render(<ClientCheckin />);
    await advance(10001);
    fireEvent.click(screen.getByLabelText("Close video and see offer"));
    fireEvent.click(screen.getByText("Maybe later"));
    await advance(1);
    visit.unmount();
    await advance(86400001);
    render(<ClientCheckin />);
    await advance(10001);
    expect(listingStudioClient.dismissEarlyOffer).toHaveBeenCalledTimes(2);
    expect(listingStudioClient.dismissEarlyOffer).toHaveBeenLastCalledWith(2);
    expect(listingStudioClient.earlyOffer).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
