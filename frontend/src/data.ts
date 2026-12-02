import {
  useApp,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  useSearchParams,
} from "@a13n/console";

export interface Claw {
  id: string;
  name: string;
  workspace_id: string;
  agent_id: string;
  agent_revision_id: string | null;
  environment_id: string | null;
  browser_id: string | null;
  service_account_id: string;
  memory_space_id: string;
  main_thread_id: string | null;
  main_session_id: string | null;
  heartbeat_seconds: number;
  unread_limit: number;
  read_limit: number;
  worker_models: { model: string; description: string }[];
  worker_agents: {
    agent_id: string;
    alias: string;
    description: string | null;
  }[];
  shell_review: {
    enabled: boolean;
    model: string | null;
    risk_threshold: "low" | "medium" | "high" | "extra_high";
    instruction: string | null;
  };
}
export interface Admission {
  status: "accepted" | "duplicate";
  item_id: string;
  delivery_id: string | null;
}
export interface ResourceChoice {
  id: string;
  name: string;
}
export type ResourceKind =
  | "agent"
  | "account"
  | "environment"
  | "template"
  | "browser"
  | "browser_provider"
  | "model";
export interface Activity {
  current_run_id: string | null;
  last_run_id: string | null;
  last_status: string | null;
}
export interface Overview {
  claw: Claw;
  agent_name: string | null;
  model: string | null;
  unread: number;
  read: number;
  main: Activity | null;
  last_failure: { code: string; message: string } | null;
  agent_revision_outdated: boolean;
  project: {
    environment: string;
    environment_name: string | null;
    environment_failure: {
      code: string;
      message: string;
      permanent: boolean;
    } | null;
    browser_failure: string | null;
    browser_name: string | null;
    browser: string | null;
    automation_account: string;
    cli_versions: Record<string, string> | null;
    cli_update_state: "queued" | "succeeded" | "failed" | null;
    cli_update_error: string | null;
  };
}
export interface Worker {
  thread_id: string;
  session_id: string;
  name: string;
  activity: Activity | null;
}
export interface Delivery {
  id: string;
  item_id: string | null;
  kind: string | null;
  preview: string | null;
  read_at: string | null;
  origin: string;
  status: string;
  thread_id: string | null;
  session_id: string | null;
  run_id: string | null;
  created_at: string;
}
export interface DeliveryDetail extends Delivery {
  content: string | null;
  source: Record<string, unknown> | null;
}
export interface Connector {
  egress_primary: boolean;
  id: string;
  name: string;
  kind: "github" | "lark";
  enabled: boolean;
  last_event_at: string | null;
  credential_configured: boolean;
  webhook_secret_configured?: boolean;
  listener_status: string | null;
  egress_status: string | null;
  egress_failure: string | null;
  config: Record<string, unknown>;
}
export interface Schedule {
  id: string;
  name: string;
  prompt: string;
  target: "main" | "fresh";
  cron: string | null;
  deleted_at: string | null;
  lateness_seconds: number;
  timezone: string;
  enabled: boolean;
  next_at: string | null;
}
export interface Occurrence {
  id: string;
  scheduled_at: string;
  delivery_id: string | null;
  status: string;
  item_id: string | null;
  session_id: string | null;
  thread_id: string | null;
  run_id: string | null;
}
export interface Collection<T> {
  items: T[];
  next_cursor: string | null;
}

export function url(
  path: string,
  params: Record<string, string | null | undefined> = {},
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value) query.set(key, value);
  return query.size ? `${path}?${query}` : path;
}
export const clawPath = (id: string) => `/claws/${encodeURIComponent(id)}`;
export const appPath = (workspace: string, ...segments: string[]) =>
  `/workspace/${workspace}/apps/a13n.claw/claws${segments.map((part) => `/${encodeURIComponent(part)}`).join("")}`;
export const clawTabPath = (workspace: string, id: string, tab: string) =>
  url(appPath(workspace, id), { tab: tab === "overview" ? null : tab });
export const threadPath = (
  workspace: string,
  session: string,
  thread: string,
  run?: string | null,
) =>
  `/workspace/${workspace}/sessions/${session}/threads/${thread}${run ? `/runs/${run}` : ""}`;

export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface ClawListItem extends Claw {
  summary: {
    agent_name: string | null;
    model: string | null;
    unread_deliveries: number;
    connector_count: number;
    schedule_count: number;
    enabled_schedule_count: number;
    attention_count: number;
    main_thread_state: string;
    last_activity_at: string;
  };
}

export async function json<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new AppError(
      response.status,
      body?.error?.message ?? `Request failed (${response.status})`,
    );
  }
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>);
}
export function useRead<T>(path: string | null, interval?: number) {
  const app = useApp();
  return useQuery({
    queryKey: app.queryKey(path ?? "disabled"),
    enabled: path !== null,
    queryFn: async ({ signal }) =>
      json<T>(await app.request(path!, { signal })),
    refetchInterval: interval,
  });
}
export function useProjectResources(
  kind: ResourceKind,
  enabled: boolean,
  account?: string,
) {
  const app = useApp();
  const path = `/project-resources/${kind}`;
  return useInfiniteQuery({
    queryKey: app.queryKey(path, account ?? ""),
    enabled,
    initialPageParam: null as string | null,
    queryFn: async ({ signal, pageParam }) =>
      json<Collection<ResourceChoice>>(
        await app.request(
          url(path, { cursor: pageParam, account_id: account }),
          { signal },
        ),
      ),
    getNextPageParam: (page) => page.next_cursor,
  });
}
export function useWrite<T>() {
  const app = useApp();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({
      path,
      method,
      body,
      key,
    }: {
      path: string;
      method: string;
      body: unknown;
      key?: string;
    }) =>
      json<T>(
        await app.request(path, {
          method,
          body: JSON.stringify(body),
          headers: {
            "Content-Type": "application/json",
            ...(key ? { "Idempotency-Key": key } : {}),
          },
        }),
      ),
    onSuccess: () => cache.invalidateQueries({ queryKey: app.queryKey() }),
  });
}
export function useSelection() {
  const [params, setParams] = useSearchParams();
  const select = (values: Record<string, string | null>) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(values)) {
        if (value === null) next.delete(key);
        else next.set(key, value);
      }
      return next;
    });
  return { params, select };
}
