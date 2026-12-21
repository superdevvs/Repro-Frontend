export const CLIENT_BOOKING_PROMPT_KEY = 'dashboard:client-booking-login';

export function hasClientBookingLogin(userId: string | number) {
  return sessionStorage.getItem(CLIENT_BOOKING_PROMPT_KEY) === String(userId);
}

export function takeClientBookingLogin(userId: string | number) {
  if (!hasClientBookingLogin(userId)) return false;
  sessionStorage.removeItem(CLIENT_BOOKING_PROMPT_KEY);
  return true;
}
