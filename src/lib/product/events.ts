import { signal } from "@/lib/product/telemetry";
import { ProductEventName, Prisma } from "@prisma/client";
import { withWorkspace, workspaceSession } from "@/lib/security/workspace";

const once = new Set<ProductEventName>([
  "REGISTERED",
  "FIRST_RESUME_UPLOADED",
  "FIRST_ANALYSIS_STARTED",
  "FIRST_ANALYSIS_COMPLETED",
]);

export function recordProductEvent(
  tx: Prisma.TransactionClient,
  userId: string,
  event: ProductEventName,
) {
  if (event === "APPLICATION_TRACKED") signal("application_tracked");
  if (event === "FOLLOW_UP_COMPLETED") signal("followup_completed");
  if (event === "FEEDBACK_SUBMITTED") signal("feedback_submitted");
  if (event === "FIRST_RESUME_UPLOADED") signal("resume_uploaded");
  if (event === "OUTREACH_GENERATED") signal("outreach_generated");
  return tx.productEvent.createMany({
    data: {
      userId,
      event,
      bucket: once.has(event) ? "once" : new Date().toISOString().slice(0, 10),
    },
    skipDuplicates: true,
  });
}

export async function workspaceEvent(event: ProductEventName) {
  await withWorkspace((tx) =>
    recordProductEvent(tx, workspaceSession().userId, event),
  );
}
