export const DAY_MS = 1000 * 60 * 60 * 24;

export function daysBetween(start, end) {
  return Math.ceil((new Date(end) - new Date(start)) / DAY_MS);
}
