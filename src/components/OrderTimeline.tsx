import React from "react";

export interface OrderTimelineTimestamps {
  placed?: string | null;
  assigned?: string | null;
  pickedUp?: string | null;
  delivered?: string | null;
}

interface OrderTimelineProps {
  jobStatus: string | null | undefined;
  partnerAssigned?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  timestamps?: OrderTimelineTimestamps;
}

function deriveCompletedStep(
  jobStatus: string | null | undefined,
  partnerAssigned?: boolean
): number {
  const status = (jobStatus ?? "").toUpperCase();

  // Rental order statuses
  if (
    status === "RENTAL_ACTIVE" ||
    status === "RETURN_REQUESTED" ||
    status === "RETURN_DELIVERY" ||
    status === "RETURNED" ||
    status === "COMPLETED" ||
    status === "DELIVERED"
  ) {
    return 3;
  }

  if (
    status === "PICKED_UP" ||
    status === "IN_TRANSIT" ||
    status === "ARRIVED_AT_DROP" ||
    status === "ITEM_PICKED_UP"
  ) {
    return 2;
  }

  if (
    partnerAssigned ||
    status === "ACCEPTED" ||
    status === "AT_SHOP" ||
    status === "PRINTING" ||
    status === "PAYMENT_PENDING" ||
    status === "CONFIRMED" ||
    status === "PICKUP_DELIVERY_PENDING"
  ) {
    return 1;
  }

  return 0;
}

function formatStepTimestamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function OrderTimeline({
  jobStatus,
  partnerAssigned,
  createdAt,
  updatedAt,
  timestamps,
}: OrderTimelineProps) {
  const currentStep = deriveCompletedStep(jobStatus, partnerAssigned);

  const steps: Array<{
    key: keyof OrderTimelineTimestamps;
    label: string;
    timestamp: string | null;
  }> = [
    {
      key: "placed",
      label: "Placed",
      timestamp: formatStepTimestamp(timestamps?.placed ?? createdAt),
    },
    {
      key: "assigned",
      label: "Partner assigned",
      timestamp: formatStepTimestamp(
        timestamps?.assigned ?? (currentStep === 1 ? updatedAt : null)
      ),
    },
    {
      key: "pickedUp",
      label: "Picked up",
      timestamp: formatStepTimestamp(
        timestamps?.pickedUp ?? (currentStep === 2 ? updatedAt : null)
      ),
    },
    {
      key: "delivered",
      label: "Delivered",
      timestamp: formatStepTimestamp(
        timestamps?.delivered ?? (currentStep === 3 ? updatedAt : null)
      ),
    },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
        Order Progress
      </p>
      <ol className="flex flex-col">
        {steps.map((step, index) => {
          const isCompleted = index <= currentStep;
          const isLast = index === steps.length - 1;
          const nextCompleted = index + 1 <= currentStep;

          return (
            <li key={step.key} className="relative flex items-start gap-3">
              <div className="flex flex-col items-center">
                <span
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 mt-0.5 ${
                    isCompleted
                      ? "bg-emerald-500 border-emerald-200"
                      : "bg-slate-300 border-slate-100"
                  }`}
                />
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`w-0.5 h-6 my-1 ${
                      nextCompleted ? "bg-emerald-400" : "bg-slate-200"
                    }`}
                  />
                )}
              </div>

              <div className="flex-1 flex items-center justify-between gap-2 pb-3 min-h-[24px]">
                <span
                  className={`text-sm ${
                    isCompleted
                      ? "font-semibold text-slate-800"
                      : "font-medium text-slate-400"
                  }`}
                >
                  {step.label}
                </span>
                {step.timestamp && isCompleted && (
                  <span className="text-xs text-slate-500 shrink-0">
                    {step.timestamp}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
