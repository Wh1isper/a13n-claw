import {
  Button,
  Input,
  Link,
  Pagination,
  React,
  Timestamp,
  useApp,
} from "@a13n/console";
import styles from "./app.module.css";
import { NotFoundPage } from "./console-compat";
import { useCopy } from "./copy";
import { appPath, threadPath, url } from "./data";
import { Icon } from "./ui/icons";

export function DateTime({ value }: { value: string | null }) {
  return value ? (
    <Timestamp value={value} />
  ) : (
    <span className={styles.muted}>—</span>
  );
}
export function ThreadLink({
  session,
  thread,
  run,
  children,
}: {
  session: string | null;
  thread: string | null;
  run?: string | null;
  children: React.ReactNode;
}) {
  const { workspaceId } = useApp();
  if (!session || !thread || !workspaceId) return null;
  return (
    <Link
      className={styles.link}
      to={threadPath(workspaceId, session, thread, run)}
    >
      {children}
      <Icon name="external" />
    </Link>
  );
}
export function ClawLink({
  id,
  page,
  resource,
  children,
  query,
}: {
  id: string;
  page: string;
  resource?: string;
  children: React.ReactNode;
  query?: Record<string, string | null | undefined>;
}) {
  const { workspaceId } = useApp();
  const target = resource
    ? url(appPath(workspaceId!, id, page, resource), query)
    : url(appPath(workspaceId!, id), {
        tab: page === "overview" ? null : page,
        ...query,
      });
  return (
    <Link className={styles.link} to={target}>
      {children}
      <Icon name="next" />
    </Link>
  );
}

export function ResourceLink({
  path,
  children,
}: {
  path: string;
  children: React.ReactNode;
}) {
  const { workspaceId } = useApp();
  return (
    <Link className={styles.link} to={`/workspace/${workspaceId}/${path}`}>
      {children}
      <Icon name="external" />
    </Link>
  );
}
export function Pager({
  nextCursor,
  pages,
  setPages,
}: {
  nextCursor?: string | null;
  pages: string[];
  setPages: (pages: string[]) => void;
}) {
  return (
    <Pagination
      next={nextCursor}
      page={{
        cursor: pages.at(-1),
        next: (cursor) => setPages([...pages, cursor]),
        previous: pages.length ? () => setPages(pages.slice(0, -1)) : undefined,
      }}
    />
  );
}

export function InputValue({
  name,
  value,
  maxLength,
  required = true,
}: {
  name: string;
  value?: string | number | null;
  maxLength?: number;
  required?: boolean;
}) {
  return (
    <Input
      name={name}
      defaultValue={value ?? ""}
      maxLength={maxLength}
      required={required}
    />
  );
}

export function ClawNotFound() {
  const { workspaceId } = useApp();
  const { copy } = useCopy();
  return (
    <div className={styles.notFoundFrame}>
      <NotFoundPage
        title={copy("Claw page not found", "找不到 Claw 页面")}
        description={copy(
          "The Claw or page may have been removed.",
          "这个 Claw 或页面可能已被移除。",
        )}
        actions={
          <Button render={<Link to={appPath(workspaceId!)} />}>
            {copy("Back to Claw", "返回 Claw")}
          </Button>
        }
      />
    </div>
  );
}
