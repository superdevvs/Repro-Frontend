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
const auth = vi.hoisted(() => ({
  role: "client",
  user: { id: 1 },
  isImpersonating: false,
}));
vi.mock("@/components/auth/AuthProvider", () => ({ useAuth: () => auth }));
vi.mock("@/services/api", () => ({ getImpersonatedUserId: () => null }));
vi.mock("./api", () => ({ checkin: vi.fn() }));
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
describe("Client dashboard check-ins", () => {
  beforeEach(() => {
    vi.useFakeTimers();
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
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.useRealTimers();
    auth.isImpersonating = false;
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
  });
});
