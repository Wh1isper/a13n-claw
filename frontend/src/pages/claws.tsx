import {
  Button,
  CollectionFooter,
  DetailHeader,
  DetailPage,
  Empty,
  ErrorNotice,
  ErrorPage,
  Link,
  Loading,
  Page,
  React,
  ResourceTable,
  Timestamp,
  Toolbar,
  useAccess,
  useApp,
  useNavigate,
  useParams,
} from "@a13n/console";
import styles from "../app.module.css";
import {
  IconTile,
  ResourceIdentity,
  StatePill,
  useTabParam,
} from "../console-compat";
import { useCopy } from "../copy";
import {
  AppError,
  appPath,
  clawPath,
  threadPath,
  url,
  useRead,
  useSelection,
  type ClawListItem,
  type Collection,
  type Overview,
} from "../data";
import { ClawNotFound, Pager } from "../primitives";
import { useStateLabel } from "../state-label";
import { Icon } from "../ui/icons";
import { ConnectorList, ConnectorRoute } from "./connectors";
import { Deliveries, DeliveryRecord } from "./deliveries";
import { Dashboard } from "./overview";
import { ScheduleList, ScheduleRoute } from "./schedules";
import { ClawSettings, CreateClawPage } from "./settings";

export function ClawApp() {
  // Service 0.9 mounts the App under apps/:appId/:pageId/* and exports the
  // host router hooks. Read its wildcard without bundling another router.
  const { "*": splat = "" } = useParams();
  const parts = splat.replace(/\/$/, "").split("/");
  const [id, section, resource] = parts;
  if (!splat) return <ClawDirectory />;
  if (id === "new" && parts.length === 1) return <CreateClawPage />;
  if (
    id &&
    id !== "new" &&
    (parts.length === 1 ||
      (parts.length === 3 &&
        resource &&
        ["deliveries", "connectors", "schedules"].includes(section)))
  ) {
    return (
      <ClawDetail key={id} id={id} section={section} resource={resource} />
    );
  }
  return <ClawNotFound />;
}

function ClawDirectory() {
  const { copy, language } = useCopy();
  const { workspaceId } = useApp();
  const { can } = useAccess();
  const navigate = useNavigate();
  const { params, select } = useSelection();
  const search = params.get("q") ?? "";
  const term = search.trim();
  const [paging, setPaging] = React.useState({
    filter: "",
    pages: [] as string[],
  });
  const pages = paging.filter === term ? paging.pages : [];
  const list = useRead<Collection<ClawListItem> & { total: number }>(
    url("/claws", { q: term, cursor: pages.at(-1) }),
    10000,
  );
  const add = can("admin") && (
    <Button render={<Link to={appPath(workspaceId!, "new")} />}>
      <Icon name="plus" />
      {copy("New Claw", "新建 Claw")}
    </Button>
  );
  const empty = list.isSuccess && list.data.total === 0 && !term;
  const toolbar = !empty && (
    <Toolbar
      search={search}
      onSearchChange={(q) => {
        setPaging({ filter: q.trim(), pages: [] });
        select({ q: q || null });
      }}
      searchLabel={copy("Search Claws", "搜索 Claw")}
      searchPlaceholder={copy("Search by name or ID", "按名称或 ID 搜索")}
    />
  );
  const format = new Intl.NumberFormat(language);
  return (
    <Page
      title="Claw"
      count={list.data?.total}
      description={copy(
        "Manage Claws, their incoming work, and automation.",
        "查看和管理 Claw、传入任务及自动化配置。",
      )}
      actions={!empty && list.isSuccess && add}
      toolbar={toolbar}
    >
      {list.isPending ? (
        <Loading variant="table" rows={4} />
      ) : list.isError ? (
        <ErrorPage error={list.error} />
      ) : empty ? (
        <Empty
          icon={<Icon name="claw" size={22} />}
          title={copy("No Claws yet", "还没有 Claw")}
          description={
            can("admin")
              ? copy(
                  "Create a Claw to receive messages and run scheduled work.",
                  "创建 Claw 后即可接收消息和运行计划任务。",
                )
              : copy(
                  "Ask a workspace administrator to create a Claw.",
                  "请联系工作区管理员创建 Claw。",
                )
          }
          action={add}
        />
      ) : !list.data.items.length ? (
        <p className={styles.muted}>
          {copy("No Claws match your search.", "未找到匹配的 Claw。")}
        </p>
      ) : (
        <>
          <ResourceTable
            caption={copy("Claws", "Claw 列表")}
            items={list.data.items}
            onRowActivate={(row) => navigate(appPath(workspaceId!, row.id))}
            columns={[
              {
                label: copy("Name", "名称"),
                tone: "primary",
                render: (row) => (
                  <ResourceIdentity
                    name={row.name}
                    description={[
                      row.summary.agent_name ?? row.agent_id,
                      row.summary.model,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    icon={<Icon name="claw" size={17} />}
                    to={appPath(workspaceId!, row.id)}
                  />
                ),
              },
              {
                label: copy("Status", "状态"),
                render: ({ summary }) => (
                  <div className={styles.directoryStatus}>
                    <StatePill state={summary.main_thread_state} />
                    {summary.attention_count > 0 && (
                      <StatePill state="needs_attention" />
                    )}
                  </div>
                ),
              },
              {
                label: copy("Unread", "未读"),
                align: "right",
                render: ({ summary }) =>
                  format.format(summary.unread_deliveries),
              },
              {
                label: copy("Connectors", "连接器"),
                align: "right",
                render: ({ summary }) => format.format(summary.connector_count),
              },
              {
                label: copy("Schedules", "计划"),
                align: "right",
                render: ({ summary }) => format.format(summary.schedule_count),
              },
              {
                label: copy("Last activity", "最近活动"),
                tone: "muted",
                render: ({ summary }) => (
                  <Timestamp value={summary.last_activity_at} />
                ),
              },
              {
                label: copy("Actions", "操作"),
                align: "right",
                render: (row) =>
                  row.main_session_id && row.main_thread_id ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      render={
                        <Link
                          to={threadPath(
                            workspaceId!,
                            row.main_session_id,
                            row.main_thread_id,
                          )}
                        />
                      }
                    >
                      {copy("Open Main Thread", "打开主线程")}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      render={<Link to={appPath(workspaceId!, row.id)} />}
                    >
                      {copy("View Claw", "查看 Claw")}
                    </Button>
                  ),
              },
            ]}
          />
          <CollectionFooter
            count={copy(
              `${format.format(list.data.total)} Claws`,
              `${format.format(list.data.total)} 个 Claw`,
            )}
          >
            <Pager
              nextCursor={list.data.next_cursor}
              pages={pages}
              setPages={(pages) => setPaging({ filter: term, pages })}
            />
          </CollectionFooter>
        </>
      )}
    </Page>
  );
}

function ClawDetail({
  id,
  section,
  resource,
}: {
  id: string;
  section?: string;
  resource?: string;
}) {
  const { copy } = useCopy();
  const label = useStateLabel();
  const { workspaceId } = useApp();
  const { can } = useAccess();
  const query = useRead<Overview>(clawPath(id), 10000);
  const tabs = [
    { value: "overview", label: copy("Overview", "概览") },
    { value: "deliveries", label: copy("Deliveries", "投递记录") },
    { value: "connectors", label: copy("Connectors", "连接器") },
    { value: "schedules", label: copy("Schedules", "计划") },
    ...(can("admin")
      ? [{ value: "settings", label: copy("Settings", "设置") }]
      : []),
  ];
  const [tab, setTab] = useTabParam(tabs.map(({ value }) => value));
  const [settingsOpened, setSettingsOpened] = React.useState(
    tab === "settings",
  );
  if (tab === "settings" && !settingsOpened) setSettingsOpened(true);
  if (query.isPending) return <Loading page />;
  const status = query.error instanceof AppError ? query.error.status : null;
  if (status === 404) return <ClawNotFound />;
  // A failed background poll can still have the last successful response.
  // Keep mounted forms (and their drafts) until a new response arrives.
  const overview = query.data;
  if (!overview || status === 401 || status === 403)
    return <ErrorPage error={query.error} />;
  const { claw, main, project, agent_name, model } = overview;
  if (resource) {
    if (section === "connectors")
      return <ConnectorRoute key={resource} id={resource} claw={claw} />;
    if (section === "schedules")
      return <ScheduleRoute key={resource} id={resource} claw={claw} />;
    if (section === "deliveries" && resource !== "new")
      return <DeliveryRecord key={resource} id={resource} claw={claw} />;
    return <ClawNotFound />;
  }
  const state = main?.current_run_id
    ? "running"
    : main?.last_status &&
        ["waiting", "failed", "cancelled"].includes(main.last_status)
      ? main.last_status
      : main
        ? "idle"
        : claw.main_thread_id
          ? "missing"
          : "not started";
  const description = [
    [agent_name ?? claw.agent_id, model].filter(Boolean).join(" · "),
    project.environment_name ?? label(project.environment),
  ].join(" / ");
  return (
    <DetailPage
      back={appPath(workspaceId!)}
      backLabel="Claw"
      tabs={tabs}
      tab={tab}
      onTabChange={setTab}
      header={
        <DetailHeader
          avatar={
            <IconTile size={44}>
              <Icon name="claw" size={23} />
            </IconTile>
          }
          name={claw.name}
          resourceKey={claw.id}
          description={description}
          status={<StatePill state={state} />}
          actions={
            claw.main_session_id &&
            claw.main_thread_id && (
              <Button
                render={
                  <Link
                    to={threadPath(
                      workspaceId!,
                      claw.main_session_id,
                      claw.main_thread_id,
                    )}
                  />
                }
              >
                {copy("Open Main Thread", "打开主线程")}
              </Button>
            )
          }
        />
      }
    >
      {query.isRefetchError && <ErrorNotice error={query.error} />}
      {tab === "overview" && (
        <Dashboard overview={overview} mainState={state} />
      )}
      {tab === "deliveries" && <Deliveries claw={claw} />}
      {tab === "connectors" && <ConnectorList claw={claw} />}
      {tab === "schedules" && <ScheduleList claw={claw} />}
      {settingsOpened && can("admin") && (
        <div hidden={tab !== "settings"}>
          <ClawSettings claw={claw} />
        </div>
      )}
    </DetailPage>
  );
}
