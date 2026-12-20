const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const clock = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});
export function formatDate(value?: string | null) {
  if (!value || Number.isNaN(Date.parse(value))) return "—";
  return day.format(new Date(value));
}
export function formatDateTime(value?: string | null) {
  const date = formatDate(value);
  return !value || date === "—"
    ? date
    : date + " · " + clock.format(new Date(value));
}
export function statusLabel(status: string) {
  return (
    status.charAt(0).toUpperCase() +
    status.slice(1).toLowerCase().replaceAll("_", " ")
  );
}
