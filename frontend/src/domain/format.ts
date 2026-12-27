export const rupees = (value: number) => `₹${value.toFixed(2)}`;

export const percent = (part: number, whole: number) =>
  `${whole ? Math.round((part / whole) * 100) : 0}%`;

function span(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${Math.floor(minutes / 1440)} days`;
}

const minutesSince = (since: string, now: number) => Math.max(0, (now - Date.parse(since)) / 60000);

export const ago = (since: string, now = Date.now()) =>
  span(Math.round(minutesSince(since, now)));

const LIMIT_MINUTES = 120;

export function deadline(openedAt: string, now = Date.now()) {
  const spent = minutesSince(openedAt, now);
  const left = Math.round(LIMIT_MINUTES - spent);
  return {
    late: left < 0,
    label: left < 0 ? `Over by ${span(-left)}` : `${span(left)} left`,
  };
}

export const clock = (at: string) =>
  new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");

export function greeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  return hour < 17 ? "Good afternoon" : "Good evening";
}
