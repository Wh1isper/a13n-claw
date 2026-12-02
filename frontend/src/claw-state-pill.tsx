import {
  React,
  StatePill,
  StatusPill,
  type StatusPillVariant,
} from "@a13n/console";
import { useStateLabel } from "./state-label";

const clawVariants: Record<string, StatusPillVariant> = {
  accepted: "success",
  cancelled: "warning",
  full: "warning",
  late: "warning",
  missing: "warning",
  outdated: "info",
  unread: "warning",
  updating: "info",
};

export function ClawStatePill({ state }: { state: string }) {
  const label = useStateLabel()(state);
  const variant = clawVariants[state];
  return variant ? (
    <StatusPill variant={variant} data-state={state}>
      {label}
    </StatusPill>
  ) : (
    <StatePill state={state} label={label} />
  );
}
