import { ClawStatePill } from "../claw-state-pill";
import {
  CopyButton,
  Button,
  ChoiceField,
  CollectionFooter,
  DetailHeader,
  DetailLayout,
  DetailPage,
  Empty,
  ErrorPage,
  Loading,
  Rail,
  RailRow,
  RailSection,
  React,
  ResourceTable,
  Section,
  SegmentedControl,
  Toolbar,
  useApp,
  useNavigate,
  useQuery,
} from "@a13n/console";
import {
  AppError,
  appPath,
  clawPath,
  json,
  url,
  useRead,
  useSelection,
  type Claw,
  type Collection,
  type Delivery,
  type DeliveryDetail,
} from "../data";
import {
  ClawNotFound,
  ClawLink,
  DateTime,
  Pager,
  ThreadLink,
} from "../primitives";

import styles from "../app.module.css";
import { useCopy } from "../copy";
import { Icon } from "../ui/icons";

function useSourceLabel() {
  const { copy } = useCopy();
  return (source: string) =>
    ({
      lark: copy("Lark / Feishu", "飞书 / Lark"),
      github: "GitHub",
      worker: copy("Worker", "工作线程"),
      schedule: copy("Schedule", "计划"),
      input: copy("Headless input", "API 输入"),
    })[source] ?? source;
}

function inboxState(row: Delivery) {
  return row.item_id
    ? row.read_at
      ? "read"
      : row.kind
        ? "unread"
        : "expired"
    : null;
}

export function DeliveryTable({
  rows,
  claw,
}: {
  rows: Delivery[];
  claw: string;
}) {
  const source = useSourceLabel();
  const { copy } = useCopy();
  const { workspaceId } = useApp();
  const navigate = useNavigate();
  const { params } = useSelection();
  const selection = {
    inbox: params.get("inbox"),
    admission: params.get("admission"),
    origin: params.get("origin"),
    q: params.get("q"),
  };
  return rows.length ? (
    <ResourceTable
      caption={copy("Deliveries", "投递记录")}
      items={rows}
      onRowActivate={(row) =>
        navigate(
          url(appPath(workspaceId!, claw, "deliveries", row.id), selection),
        )
      }
      columns={[
        {
          label: copy("Source", "来源"),
          tone: "primary",
          render: (row) => (
            <ClawLink
              id={claw}
              page="deliveries"
              resource={row.id}
              query={selection}
            >
              {source(row.origin)}
            </ClawLink>
          ),
        },
        {
          label: copy("Preview", "预览"),
          render: (row) => (
            <span className={styles.preview} title={row.preview ?? undefined}>
              {row.preview ?? "—"}
            </span>
          ),
        },
        {
          label: copy("Admission", "接收结果"),
          render: (row) => <ClawStatePill state={row.status} />,
        },
        {
          label: copy("Inbox state", "收件箱状态"),
          render: (row) => {
            const state = inboxState(row);
            return state ? <ClawStatePill state={state} /> : "—";
          },
        },
        {
          label: copy("Received", "接收时间"),
          render: (row) => <DateTime value={row.created_at} />,
        },
        {
          label: copy("Execution", "执行"),
          render: (row) =>
            !row.thread_id ? (
              "—"
            ) : (
              <ThreadLink
                thread={row.thread_id}
                session={row.session_id}
                run={row.run_id}
              >
                {row.run_id
                  ? copy("Open Run", "打开运行")
                  : copy("Open Thread", "打开线程")}
              </ThreadLink>
            ),
        },
      ]}
    />
  ) : (
    <Empty
      title={copy("No matching deliveries", "没有匹配的投递")}
      description={copy(
        "Try another filter or check back after new work arrives.",
        "请更换筛选条件，或等待新投递到达。",
      )}
    />
  );
}

export function Deliveries({ claw }: { claw: Claw }) {
  const { copy } = useCopy();
  const { params, select } = useSelection();
  const status = params.get("admission") ?? "";
  const origin = params.get("origin") ?? "";
  const search = params.get("q") ?? "";
  const term = search.trim().toLocaleLowerCase();
  const filtered = !!(origin || term);
  const app = useApp();
  const [localPage, setLocalPage] = React.useState(0);
  const inbox = params.get("inbox") ?? "";
  const [paging, setPaging] = React.useState({
    filter: "",
    pages: [] as string[],
  });
  const filter = `${status}:${inbox}:${origin}`;
  const pages = paging.filter === filter ? paging.pages : [];
  const query = useRead<Collection<Delivery>>(
    filtered
      ? null
      : url(`${clawPath(claw.id)}/deliveries`, {
          cursor: pages.at(-1),
          status,
          inbox_state: inbox,
        }),
    filtered ? undefined : 10000,
  );
  const originQuery = useQuery({
    queryKey: app.queryKey(
      "delivery-origin",
      claw.id,
      status,
      inbox,
      origin,
      term,
    ),
    enabled: filtered,
    queryFn: async ({ signal }) => {
      let cursor: string | null = null;
      const matches: Delivery[] = [];
      do {
        const page: Collection<Delivery> = await json(
          await app.request(
            url(`${clawPath(claw.id)}/deliveries`, {
              cursor,
              limit: "100",
              status,
              inbox_state: inbox,
            }),
            { signal },
          ),
        );
        matches.push(
          ...page.items.filter(
            (row) =>
              (!origin || row.origin === origin) &&
              (!term ||
                [row.id, row.preview, row.origin].some((value) =>
                  value?.toLocaleLowerCase().includes(term),
                )),
          ),
        );
        cursor = page.next_cursor;
      } while (cursor);
      return matches;
    },
  });
  const all = { value: "all", label: copy("All", "全部") };
  return (
    <div className={styles.tabBody}>
      <Toolbar
        search={search}
        searchLabel={copy("Search deliveries", "搜索投递记录")}
        onSearchChange={(value) => {
          setLocalPage(0);
          select({ q: value || null });
        }}
        filters={
          <>
            <ChoiceField
              label={copy("Admission", "接收结果")}
              hideLabel
              variant="filter"
              value={status || "all"}
              onValueChange={(value) => {
                setLocalPage(0);
                select({ admission: value === "all" ? null : value });
              }}
              options={[
                all,
                { value: "accepted", label: copy("Accepted", "已接收") },
                { value: "full", label: copy("Inbox full", "收件箱已满") },
              ]}
            />
            <SegmentedControl
              label={copy("Inbox state", "收件箱状态")}
              size="sm"
              value={inbox || "all"}
              onValueChange={(value) => {
                setLocalPage(0);
                select({ inbox: value === "all" ? null : value });
              }}
              options={[
                all,
                { value: "unread", label: copy("Unread", "未读") },
                { value: "read", label: copy("Read", "已读") },
              ]}
            />
            <ChoiceField
              label={copy("Origin", "来源")}
              hideLabel
              variant="filter"
              value={origin || "all"}
              onValueChange={(value) => {
                setLocalPage(0);
                select({ origin: value === "all" ? null : value });
              }}
              options={[
                { ...all, label: copy("All origins", "所有来源") },
                { value: "github", label: "GitHub" },
                {
                  value: "lark",
                  label: copy("Lark / Feishu", "飞书 / Lark"),
                },
                { value: "worker", label: copy("Worker", "工作线程") },
                { value: "schedule", label: copy("Schedule", "计划") },
                {
                  value: "input",
                  label: copy("Headless input", "API 输入"),
                },
              ]}
            />
            {origin && (
              <Button
                variant="outline"
                size="sm"
                disabled={originQuery.isFetching}
                onClick={() => {
                  setLocalPage(0);
                  void originQuery.refetch();
                }}
              >
                <Icon name="refresh" />
                {copy("Refresh results", "刷新结果")}
              </Button>
            )}
          </>
        }
      />
      {filtered ? (
        originQuery.isPending ? (
          <Loading />
        ) : originQuery.isError ? (
          <ErrorPage error={originQuery.error} />
        ) : (
          <>
            <DeliveryTable
              rows={originQuery.data.slice(
                localPage * 30,
                (localPage + 1) * 30,
              )}
              claw={claw.id}
            />
            <CollectionFooter
              count={copy(
                `${originQuery.data.length} results`,
                `${originQuery.data.length} 条结果`,
              )}
            >
              <div className={styles.actions}>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={localPage === 0}
                  onClick={() => setLocalPage(localPage - 1)}
                >
                  {copy("Previous", "上一页")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={(localPage + 1) * 30 >= originQuery.data.length}
                  onClick={() => setLocalPage(localPage + 1)}
                >
                  {copy("Next", "下一页")}
                </Button>
              </div>
            </CollectionFooter>
          </>
        )
      ) : query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorPage error={query.error} />
      ) : (
        <>
          <DeliveryTable rows={query.data.items} claw={claw.id} />
          <CollectionFooter>
            <Pager
              nextCursor={query.data.next_cursor}
              pages={pages}
              setPages={(pages) => setPaging({ filter, pages })}
            />
          </CollectionFooter>
        </>
      )}
    </div>
  );
}

export function DeliveryRecord({ claw, id }: { claw: Claw; id: string }) {
  const { copy } = useCopy();
  const sourceLabel = useSourceLabel();
  const { workspaceId } = useApp();
  const { params } = useSelection();
  const query = useRead<DeliveryDetail>(
    `${clawPath(claw.id)}/deliveries/${encodeURIComponent(id)}`,
    10000,
  );
  if (query.isPending) return <Loading page />;
  if (query.isError)
    return query.error instanceof AppError && query.error.status === 404 ? (
      <ClawNotFound />
    ) : (
      <ErrorPage error={query.error} />
    );
  const row = query.data;
  const state = inboxState(row);
  const back = url(appPath(workspaceId!, claw.id), {
    tab: "deliveries",
    inbox: params.get("inbox"),
    admission: params.get("admission"),
    origin: params.get("origin"),
    q: params.get("q"),
  });
  const source = row.source ?? {};
  const sourceSession =
    typeof source.session_id === "string" ? source.session_id : null;
  const sourceThread =
    typeof source.thread_id === "string" ? source.thread_id : null;
  const sourceRun = typeof source.run_id === "string" ? source.run_id : null;
  const connector =
    typeof source.connector_id === "string" ? source.connector_id : null;
  const payload = JSON.stringify(source, null, 2);
  const rail = (
    <Rail>
      <RailSection title={copy("Delivery", "投递记录")}>
        <RailRow label={copy("Status", "状态")}>
          <ClawStatePill state={row.status} />
        </RailRow>
        <RailRow label={copy("Origin", "来源")}>
          {sourceLabel(row.origin)}
        </RailRow>
        <RailRow label={copy("Kind", "类型")}>{row.kind ?? "—"}</RailRow>
        <RailRow label={copy("Received", "接收时间")}>
          <DateTime value={row.created_at} />
        </RailRow>
        <RailRow label={copy("Read", "已读时间")}>
          <DateTime value={row.read_at} />
        </RailRow>
        <RailRow label={copy("Inbox state", "收件箱状态")}>
          {state ? <ClawStatePill state={state} /> : "—"}
        </RailRow>
      </RailSection>
      <RailSection title={copy("Execution", "执行")}>
        {row.thread_id && (
          <RailRow label={copy("Main Thread", "主线程")}>
            <ThreadLink thread={row.thread_id} session={row.session_id}>
              {copy("Open Thread", "打开线程")}
            </ThreadLink>
          </RailRow>
        )}
        {row.run_id && (
          <RailRow label={copy("Main Run", "主线程运行")}>
            <ThreadLink
              thread={row.thread_id}
              session={row.session_id}
              run={row.run_id}
            >
              {copy("Open Run", "打开运行")}
            </ThreadLink>
          </RailRow>
        )}
        {sourceThread && sourceSession && (
          <RailRow label={copy("Source Worker Thread", "来源工作线程")}>
            <ThreadLink thread={sourceThread} session={sourceSession}>
              {copy("Open Thread", "打开线程")}
            </ThreadLink>
          </RailRow>
        )}
        {sourceRun && sourceThread && sourceSession && (
          <RailRow label={copy("Source Worker Run", "来源工作线程运行")}>
            <ThreadLink
              thread={sourceThread}
              session={sourceSession}
              run={sourceRun}
            >
              {copy("Open Run", "打开运行")}
            </ThreadLink>
          </RailRow>
        )}
        {connector && (
          <RailRow label={copy("Source Connector", "来源连接器")}>
            <ClawLink id={claw.id} page="connectors" resource={connector}>
              {copy("Open connector", "打开连接器")}
            </ClawLink>
          </RailRow>
        )}
      </RailSection>
    </Rail>
  );
  return (
    <DetailPage
      back={back}
      backLabel={copy("Deliveries", "投递记录")}
      header={
        <DetailHeader
          avatar={<Icon name="inbox" />}
          name={sourceLabel(row.origin)}
          resourceKey={row.id}
          status={<ClawStatePill state={row.status} />}
        />
      }
    >
      <DetailLayout rail={rail}>
        <div className={styles.detailSections}>
          <Section
            title={copy("Message", "消息")}
            actions={
              row.content !== null && (
                <CopyButton
                  variant="ghost"
                  iconOnly={false}
                  value={row.content}
                />
              )
            }
          >
            {row.content === null ? (
              <p className={styles.muted}>
                {row.item_id
                  ? copy("Message content has expired.", "消息内容已过期。")
                  : copy("No Inbox item was created.", "没有创建收件条目。")}
              </p>
            ) : (
              <pre className={styles.payload}>{row.content}</pre>
            )}
          </Section>
          {Object.keys(source).length > 0 && (
            <Section
              title={copy("Source payload", "来源数据")}
              actions={
                <CopyButton variant="ghost" iconOnly={false} value={payload} />
              }
            >
              <pre className={`${styles.payload} ${styles.jsonPayload}`}>
                {payload}
              </pre>
            </Section>
          )}
        </div>
      </DetailLayout>
    </DetailPage>
  );
}
