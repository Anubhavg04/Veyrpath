export default function Loading({
  label = "Opening workspace…",
}: {
  label?: string;
}) {
  return (
    <div className="pulse-v" role="status">
      <i aria-hidden="true" /> <span aria-hidden="true" />
      {label}
    </div>
  );
}
