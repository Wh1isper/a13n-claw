// Compatibility with the Service 0.9 Console bridge. Keep public signatures in sync with Console.
import { Link, React, useSearchParams } from "@a13n/console";
import styles from "./app.module.css";
import { useStateLabel } from "./state-label";
import { CopyButton } from "./ui/copy-button";
import { Icon } from "./ui/icons";

export type StatusPillVariant =
  "neutral" | "success" | "warning" | "danger" | "info";

export interface StatusPillProps extends Omit<
  React.ComponentProps<"span">,
  "children"
> {
  variant?: StatusPillVariant;
  children: React.ReactNode;
}

export function StatusPill({
  variant = "neutral",
  children,
  className,
  ...props
}: StatusPillProps) {
  return (
    <span
      className={`${styles.pill} ${className ?? ""}`}
      data-slot="status-pill"
      data-variant={variant}
      {...props}
    >
      <span className={styles.pillDot} aria-hidden="true" />
      <span className={styles.pillLabel}>{children}</span>
    </span>
  );
}

const variants: Record<string, StatusPillVariant> = {
  active: "success",
  completed: "success",
  delivered: "success",
  deploying: "info",
  dead: "danger",
  enabled: "success",
  error: "danger",
  failed: "danger",
  interrupted: "danger",
  online: "success",
  connecting: "info",
  pending: "warning",
  needs_attention: "warning",
  revoked: "danger",
  retiring: "info",
  queued: "warning",
  ready: "success",
  reauthorization_required: "warning",
  running: "info",
  succeeded: "success",
  upgrading: "info",
  waiting: "warning",
};

export function StatePill({ state, label }: { state: string; label?: string }) {
  const stateLabel = useStateLabel();
  return (
    <StatusPill variant={variants[state] ?? "neutral"} data-state={state}>
      {label ?? stateLabel(state)}
    </StatusPill>
  );
}

export function IconTile({
  size = 32,
  tone = "surface",
  className,
  children,
}: {
  size?: 32 | 36 | 44;
  tone?: "surface" | "elevated";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`${styles.iconTile} ${className ?? ""}`}
      data-size={size}
      data-tone={tone}
    >
      {children}
    </span>
  );
}

export function ResourceIdentity({
  name,
  description,
  badge,
  icon,
  to,
  resourceId,
  resourceKey,
}: {
  name: string;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  to?: string;
  resourceId?: string;
  resourceKey?: string;
}) {
  const content = (
    <>
      {icon && <IconTile>{icon}</IconTile>}
      <span className={styles.resourceCopy}>
        <strong title={name}>{name}</strong>
        {(description || badge) && (
          <span>
            {description}
            {badge}
          </span>
        )}
      </span>
    </>
  );
  return (
    <div className={styles.resourceIdentity}>
      {to ? <Link to={to}>{content}</Link> : <span>{content}</span>}
      {(resourceId || resourceKey) && (
        <CopyableId value={resourceKey ?? resourceId!} />
      )}
    </div>
  );
}

export function CopyableId({
  value,
  primary = false,
}: {
  value: string;
  primary?: boolean;
}) {
  return (
    <span className={styles.identifier} data-primary={primary || undefined}>
      <code title={value}>{value}</code>
      <CopyButton key={value} value={value} />
    </span>
  );
}

export function NotFoundPage({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className={styles.notFound}>
      <IconTile tone="elevated" size={44}>
        <Icon name="info" size={22} />
      </IconTile>
      <h1>{title}</h1>
      <p>{description}</p>
      {actions}
    </div>
  );
}

export function useTabParam(
  tabs: readonly string[],
): [string, (value: string) => void] {
  const [search, setSearch] = useSearchParams();
  const requested = search.get("tab");
  return [
    requested && tabs.includes(requested) ? requested : tabs[0],
    (next) =>
      setSearch(
        (current) => {
          const params = new URLSearchParams(current);
          if (next === tabs[0]) params.delete("tab");
          else params.set("tab", next);
          return params;
        },
        { replace: true },
      ),
  ];
}
