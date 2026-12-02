import { ClawStatePill } from "../claw-state-pill";
import {
  Button,
  ChoiceField,
  Confirm,
  ErrorNotice,
  FormActions,
  FormField,
  FormSection,
  ErrorPage,
  Page,
  useAccess,
  useApp,
  useNavigate,
  Input,
  ListRow,
  ListRows,
  Loading,
  React,
  ReadOnlyField,
  SaveBar,
  Section,
  SegmentedControl,
  Switch,
  Textarea,
  useToast,
} from "@a13n/console";
import styles from "../app.module.css";
import { useCopy } from "../copy";
import {
  appPath,
  clawPath,
  useRead,
  useWrite,
  type Claw,
  type Overview,
} from "../data";
import { ClawLink, InputValue, ResourceLink } from "../primitives";
import { Icon } from "../ui/icons";

import { field, ResourcePicker } from "./form-common";

export function CreateClawPage() {
  const { copy } = useCopy();
  const { can } = useAccess();
  const { workspaceId } = useApp();
  const navigate = useNavigate();
  const back = appPath(workspaceId!);
  return (
    <Page title={copy("New Claw", "新建 Claw")} back={back} backLabel="Claw">
      {can("admin") ? (
        <ClawEditor
          done={(claw) =>
            navigate(appPath(workspaceId!, claw.id), { replace: true })
          }
          cancel={() => navigate(back)}
        />
      ) : (
        <ErrorPage
          error={
            new Error(
              copy(
                "Only workspace administrators can create a Claw.",
                "请联系工作区管理员创建 Claw。",
              ),
            )
          }
        />
      )}
    </Page>
  );
}

export function ClawSettings({ claw }: { claw: Claw }) {
  const { copy } = useCopy();
  const { workspaceId } = useApp();
  const navigate = useNavigate();
  return (
    <div className={styles.tabBody}>
      <ClawEditor key={claw.id} claw={claw} />
      <Section
        title={copy("Project egress", "项目出网策略")}
        description={copy(
          "Use a connector to authorize credentials for controlled public egress from the Project Environment.",
          "授权连接器凭据后，项目环境可以通过受控出网访问公网目标。",
        )}
      >
        <ClawLink id={claw.id} page="connectors">
          {copy("Manage connector credentials", "管理连接器凭据")}
        </ClawLink>
      </Section>
      <ProjectResources
        key={`project:${claw.id}`}
        claw={claw}
        archived={() => navigate(appPath(workspaceId!), { replace: true })}
      />
    </div>
  );
}

function ClawEditor({
  claw,
  done,
  cancel,
}: {
  claw?: Claw;
  done?: (claw: Claw) => void;
  cancel?: () => void;
}) {
  const { copy } = useCopy();
  const toast = useToast();
  const save = useWrite<Claw>();
  const [agent, setAgent] = React.useState("");
  const [account, setAccount] = React.useState("");
  const [environment, setEnvironment] = React.useState("");
  const [source, setSource] = React.useState("environment");
  const [browser, setBrowser] = React.useState("");
  const [browserSource, setBrowserSource] = React.useState("browser");
  const [models, setModels] = React.useState(
    (claw?.worker_models ?? []).map((model, key) => ({ ...model, key })),
  );
  const [agents, setAgents] = React.useState(
    (claw?.worker_agents ?? []).map((item, key) => ({ ...item, key })),
  );
  const [review, setReview] = React.useState<Claw["shell_review"]>(
    claw?.shell_review ?? {
      enabled: false,
      model: null,
      risk_threshold: "high",
      instruction: null,
    },
  );
  const sequence = React.useRef(Math.max(models.length, agents.length));
  const [dirty, setDirty] = React.useState(false);
  const form = React.useRef<HTMLFormElement>(null);
  const resetDraft = () => {
    form.current?.reset();
    setModels(
      (claw?.worker_models ?? []).map((model, key) => ({ ...model, key })),
    );
    setAgents(
      (claw?.worker_agents ?? []).map((item, key) => ({ ...item, key })),
    );
    setReview(
      claw?.shell_review ?? {
        enabled: false,
        model: null,
        risk_threshold: "high",
        instruction: null,
      },
    );
  };
  // Background refreshes update a clean editor. An active draft keeps its values
  // until save or discard; discard always restores the latest server snapshot.
  const saved =
    claw &&
    JSON.stringify([
      claw.name,
      claw.heartbeat_seconds,
      claw.unread_limit,
      claw.read_limit,
      claw.worker_models,
      claw.worker_agents,
      claw.shell_review,
    ]);
  const previous = React.useRef(saved);
  React.useEffect(() => {
    if (!dirty && previous.current !== saved) {
      previous.current = saved;
      resetDraft();
    }
  }, [dirty, saved]);
  const discard = () => {
    previous.current = saved;
    resetDraft();
    setDirty(false);
    save.reset();
  };
  return (
    <form
      ref={form}
      className={styles.form}
      onChange={() => setDirty(true)}
      onSubmit={(event) => {
        event.preventDefault();
        const draft = new FormData(event.currentTarget);
        const body = {
          name: field(draft, "name"),
          heartbeat_seconds: Number(field(draft, "heartbeat")),
          unread_limit: Number(field(draft, "unread")),
          read_limit: Number(field(draft, "read")),
          worker_models: models.map(({ model, description }) => ({
            model,
            description: description.trim(),
          })),
          worker_agents: agents.map(({ agent_id, alias, description }) => ({
            agent_id,
            alias: alias.trim(),
            description: description?.trim() || null,
          })),
          shell_review: review,
          ...(!claw
            ? {
                agent_id: agent,
                service_account_id: account,
                ...(browserSource === "browser_provider" && browser
                  ? { browser_provider_id: browser }
                  : { browser_id: browser || null }),
                ...(environment
                  ? {
                      [source === "template"
                        ? "environment_template_id"
                        : "environment_id"]: environment,
                    }
                  : {}),
              }
            : {}),
        };
        save.mutate(
          {
            path: claw ? `${clawPath(claw.id)}/settings` : "/claws",
            method: claw ? "PUT" : "POST",
            body,
          },
          {
            onSuccess: (result) => {
              setDirty(false);
              toast.add({
                title: copy("Claw settings saved", "Claw 设置已保存"),
              });
              done?.(result);
            },
          },
        );
      }}
    >
      <FormSection
        title={
          claw
            ? copy("Identity", "基本信息")
            : copy("Create a Claw", "创建 Claw")
        }
      >
        <FormField label={copy("Name", "名称")}>
          <InputValue name="name" value={claw?.name} maxLength={200} />
        </FormField>
        {claw && (
          <ReadOnlyField
            label={copy("Automation service account", "自动化服务账号")}
          >
            <ResourceLink path="settings/service-accounts">
              {claw.service_account_id}
            </ResourceLink>
          </ReadOnlyField>
        )}
        {!claw && (
          <>
            <ResourcePicker
              label={copy("Agent", "Agent")}
              kind="agent"
              value={agent}
              onChange={setAgent}
            />
            <ResourcePicker
              label={copy("Automation service account", "自动化服务账号")}
              kind="account"
              value={account}
              onChange={(value) => {
                setAccount(value);
                setEnvironment("");
                setBrowser("");
              }}
            />
          </>
        )}
      </FormSection>
      {!claw && (
        <FormSection
          title={copy("Project resources", "项目资源")}
          description={copy(
            "Bind resources now or configure them later. Connector egress initializes unconfigured Threads as controlled public; explicit policies remain unchanged.",
            "可以现在绑定资源，也可以在创建后配置。授权用于项目出网的连接器会为尚未设置出网策略的线程启用受控出网。",
          )}
        >
          <ChoiceField
            label={copy("Environment source", "环境来源")}
            value={source}
            onValueChange={(value) => {
              setSource(value);
              setEnvironment("");
            }}
            options={[
              {
                value: "environment",
                label: copy("Existing instance", "现有实例"),
              },
              {
                value: "template",
                label: copy("Create from a template", "使用模板创建"),
              },
            ]}
          />
          <ResourcePicker
            label={
              source === "template"
                ? copy("Template (optional)", "模板（可选）")
                : copy("Environment (optional)", "环境（可选）")
            }
            kind={source === "template" ? "template" : "environment"}
            account={account}
            value={environment}
            onChange={setEnvironment}
            optional
            disabled={!account}
          />
          <ChoiceField
            label={copy("Browser source", "浏览器来源")}
            value={browserSource}
            onValueChange={(value) => {
              setBrowserSource(value);
              setBrowser("");
            }}
            options={[
              {
                value: "browser",
                label: copy("Existing instance", "现有实例"),
              },
              {
                value: "browser_provider",
                label: copy("Create from a provider", "使用供应商创建"),
              },
            ]}
          />
          <ResourcePicker
            label={
              browserSource === "browser_provider"
                ? copy("Browser provider (optional)", "浏览器供应商（可选）")
                : copy("Browser (optional)", "浏览器（可选）")
            }
            kind={
              browserSource === "browser_provider"
                ? "browser_provider"
                : "browser"
            }
            account={account}
            value={browser}
            onChange={setBrowser}
            optional
            disabled={!account}
          />
        </FormSection>
      )}
      <FormSection title={copy("Inbox and heartbeat", "收件箱与心跳")}>
        <FormField
          data-field-layout="setting"
          label={copy("Heartbeat interval (seconds)", "心跳间隔（秒）")}
          description={copy(
            "Set to 0 to disable idle follow-up.",
            "设为 0 时不触发空闲跟进。",
          )}
        >
          <Input
            name="heartbeat"
            type="number"
            required
            min={0}
            max={86400}
            defaultValue={claw?.heartbeat_seconds ?? 300}
          />
        </FormField>
        <FormField
          data-field-layout="setting"
          label={copy("Unread limit", "未读上限")}
        >
          <Input
            name="unread"
            type="number"
            required
            min={1}
            max={10000}
            defaultValue={claw?.unread_limit ?? 500}
          />
        </FormField>
        <FormField
          data-field-layout="setting"
          label={copy("Read history limit", "已读保留上限")}
        >
          <Input
            name="read"
            type="number"
            required
            min={1}
            max={10000}
            defaultValue={claw?.read_limit ?? 3000}
          />
        </FormField>
      </FormSection>
      <FormSection
        title={copy("Worker model guidance", "工作线程模型指引")}
        description={copy(
          "Dynamic Workers may use these models or Main's own model, which is always allowed. Describe when to use each alternative.",
          "动态工作线程可使用这里的模型或主线程自身的模型（始终允许）。请说明其他模型的适用场景。",
        )}
      >
        {models.map((row) => (
          <div className={styles.stack} key={row.key}>
            <ResourcePicker
              label={copy("Model", "模型")}
              kind="model"
              value={row.model}
              onChange={(value) => {
                setModels(
                  models.map((item) =>
                    item.key === row.key ? { ...item, model: value } : item,
                  ),
                );
                setDirty(true);
              }}
            />
            <FormField label={copy("When to use this model", "适用场景")}>
              <Textarea
                rows={2}
                required
                maxLength={500}
                value={row.description}
                onChange={(event) =>
                  setModels(
                    models.map((item) =>
                      item.key === row.key
                        ? { ...item, description: event.target.value }
                        : item,
                    ),
                  )
                }
              />
            </FormField>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setModels(models.filter((item) => item.key !== row.key));
                setDirty(true);
              }}
            >
              {copy("Remove guidance", "移除指引")}
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={models.length >= 20}
          onClick={() => {
            setModels([
              ...models,
              { key: sequence.current++, model: "", description: "" },
            ]);
            setDirty(true);
          }}
        >
          {copy("Add model guidance", "添加模型指引")}
        </Button>
      </FormSection>
      <FormSection
        title={copy("Named Workers", "命名工作线程")}
        description={copy(
          "Select Agents Main can delegate to by name.",
          "选择主线程可按名称委派的Agent。",
        )}
      >
        {agents.map((row) => (
          <div className={styles.stack} key={row.key}>
            <ResourcePicker
              label={copy("Worker Agent", "工作线程Agent")}
              kind="agent"
              value={row.agent_id}
              onChange={(value) => {
                setAgents(
                  agents.map((item) =>
                    item.key === row.key ? { ...item, agent_id: value } : item,
                  ),
                );
                setDirty(true);
              }}
            />
            <FormField label={copy("Delegation name", "委派名称")}>
              <Input
                required
                maxLength={128}
                pattern="[A-Za-z_][A-Za-z0-9_.:-]*"
                value={row.alias}
                onChange={(event) =>
                  setAgents(
                    agents.map((item) =>
                      item.key === row.key
                        ? { ...item, alias: event.target.value }
                        : item,
                    ),
                  )
                }
              />
            </FormField>
            <FormField label={copy("Description (optional)", "说明（可选）")}>
              <Textarea
                rows={2}
                maxLength={4096}
                value={row.description ?? ""}
                onChange={(event) =>
                  setAgents(
                    agents.map((item) =>
                      item.key === row.key
                        ? { ...item, description: event.target.value }
                        : item,
                    ),
                  )
                }
              />
            </FormField>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setAgents(agents.filter((item) => item.key !== row.key));
                setDirty(true);
              }}
            >
              {copy("Remove Worker", "移除工作线程")}
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={agents.length >= 20}
          onClick={() => {
            setAgents([
              ...agents,
              {
                key: sequence.current++,
                agent_id: "",
                alias: "",
                description: null,
              },
            ]);
            setDirty(true);
          }}
        >
          {copy("Add Worker", "添加工作线程")}
        </Button>
      </FormSection>
      <FormSection
        title={copy("Shell Review", "Shell 审查")}
        description={copy(
          "Review allowed shell commands with a Workspace Model. Denied commands remain denied; flagged calls and review errors are denied without waiting for approval.",
          "使用工作区模型审查允许的 Shell 命令。禁止的命令仍然禁止；被标记的调用和审查错误直接拒绝，不等待审批。",
        )}
      >
        <FormField
          label={copy("Enable Shell Review", "启用 Shell 审查")}
          data-field-layout="setting"
        >
          <Switch
            checked={review.enabled}
            onCheckedChange={(enabled) => {
              setReview({ ...review, enabled });
              setDirty(true);
            }}
          />
        </FormField>
        {review.enabled && (
          <>
            <ResourcePicker
              label={copy("Reviewer model", "审查模型")}
              kind="model"
              value={review.model ?? ""}
              onChange={(model) => {
                setReview({ ...review, model });
                setDirty(true);
              }}
            />
            <FormField label={copy("Risk threshold", "风险阈值")}>
              <SegmentedControl
                label={copy("Risk threshold", "风险阈值")}
                value={review.risk_threshold}
                onValueChange={(value) => {
                  setReview({
                    ...review,
                    risk_threshold:
                      value as Claw["shell_review"]["risk_threshold"],
                  });
                  setDirty(true);
                }}
                options={[
                  { value: "low", label: copy("Low", "低") },
                  { value: "medium", label: copy("Medium", "中") },
                  { value: "high", label: copy("High", "高") },
                  { value: "extra_high", label: copy("Extra high", "极高") },
                ]}
              />
            </FormField>
            <FormField
              label={copy("Review instruction (optional)", "审查指令（可选）")}
            >
              <Textarea
                rows={3}
                maxLength={32768}
                value={review.instruction ?? ""}
                onChange={(event) =>
                  setReview({
                    ...review,
                    instruction: event.target.value || null,
                  })
                }
              />
            </FormField>
          </>
        )}
      </FormSection>
      {save.isError && <ErrorNotice error={save.error} />}
      {claw ? (
        dirty && (
          <SaveBar
            title={copy("Unsaved changes", "有未保存的更改")}
            saveLabel={copy("Save settings", "保存设置")}
            discardLabel={copy("Discard", "放弃")}
            pending={save.isPending}
            disabled={
              models.some((m) => !m.model) ||
              agents.some((a) => !a.agent_id || !a.alias.trim()) ||
              (review.enabled && !review.model)
            }
            onDiscard={discard}
          />
        )
      ) : (
        <FormActions
          pending={save.isPending}
          disabled={
            !agent ||
            !account ||
            models.some((m) => !m.model) ||
            agents.some((a) => !a.agent_id || !a.alias.trim()) ||
            (review.enabled && !review.model)
          }
          onCancel={cancel}
          label={copy("Create Claw", "创建 Claw")}
        />
      )}
    </form>
  );
}

export function projectResourceState(state: string | null, permanent = false) {
  if (
    permanent ||
    (state &&
      [
        "missing",
        "lost",
        "failed",
        "deleting",
        "deleted",
        "unavailable",
      ].includes(state))
  )
    return "replace";
  return !state || state === "not configured"
    ? "bind"
    : state === "stopped"
      ? "resume"
      : "bound";
}

function ProjectResources({
  claw,
  archived,
}: {
  claw: Claw;
  archived: () => void;
}) {
  const { copy } = useCopy();
  const toast = useToast();
  const path = clawPath(claw.id);
  const overview = useRead<Overview>(path, 10000);
  const write = useWrite<Claw>();
  const [edit, setEdit] = React.useState<"environment" | "browser" | null>(
    null,
  );
  const [source, setSource] = React.useState("environment");
  const [selection, setSelection] = React.useState("");
  const snapshot = overview.data;
  if (!snapshot)
    return overview.isError ? (
      <ErrorNotice error={overview.error} />
    ) : (
      <Loading />
    );
  const project = snapshot.project;
  const linked = edit === "environment" ? claw.environment_id : claw.browser_id;
  const rebind = () =>
    write.mutateAsync({
      path: `${path}/project`,
      method: "PATCH",
      body: {
        [edit === "environment"
          ? source === "template"
            ? "environment_template_id"
            : "environment_id"
          : source === "browser_provider"
            ? "browser_provider_id"
            : "browser_id"]: selection || null,
      },
    });
  const changed = () => {
    if (edit === "environment") {
      toast.add({ title: copy("Environment changed", "环境已更换") });
    } else
      toast.add({ title: copy("Browser binding saved", "浏览器绑定已保存") });
    setEdit(null);
  };
  return (
    <div className={styles.detailSections}>
      <Section
        title={copy("Project resources", "项目资源")}
        description={copy(
          "Native resources remain owned by Service.",
          "原生资源由 Service 管理。",
        )}
      >
        <ListRows>
          <ListRow
            icon={<Icon name="claw" />}
            name={copy("Agent revision", "Agent 修订版本")}
            secondary={claw.agent_revision_id ?? "—"}
            control={
              snapshot.agent_revision_outdated && (
                <ClawStatePill state="outdated" />
              )
            }
            actions={
              <ResourceLink path={`agents/${claw.agent_id}`}>
                {copy("Open", "打开")}
              </ResourceLink>
            }
          />
          {(["environment", "browser"] as const).map((kind) => {
            const env = kind === "environment";
            const name = env ? project.environment_name : project.browser_name;
            const state =
              (env ? project.environment : project.browser) ?? "not configured";
            const failure = env
              ? project.environment_failure?.message
              : project.browser_failure;
            const guidance = projectResourceState(
              state,
              env && project.environment_failure?.permanent,
            );
            const title = env
              ? copy("Environment", "环境")
              : copy("Browser", "浏览器");
            const secondary =
              guidance === "resume"
                ? copy(
                    "Stopped · resume the same instance",
                    "已停止 · 请恢复同一实例",
                  )
                : guidance === "replace"
                  ? failure ||
                    copy("Unavailable · needs replacement", "不可用 · 需要更换")
                  : name || copy("Not configured", "未配置");
            return (
              <ListRow
                key={kind}
                className={styles.resourceRow}
                icon={<Icon name={env ? "terminal" : "browser"} />}
                name={title}
                secondary={secondary}
                control={<ClawStatePill state={state} />}
                actions={
                  <div className={styles.actions}>
                    <ResourceLink
                      path={env ? "environments/instances" : "browsers"}
                    >
                      {copy("Open", "打开")}
                    </ResourceLink>
                    {guidance !== "resume" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEdit(kind);
                          setSource(env ? "environment" : "browser");
                          setSelection(env ? "" : (claw.browser_id ?? ""));
                          write.reset();
                        }}
                      >
                        {guidance === "bind"
                          ? copy("Bind", "绑定")
                          : guidance === "replace"
                            ? copy("Replace", "更换")
                            : copy("Change binding", "更改绑定")}
                      </Button>
                    )}
                  </div>
                }
              />
            );
          })}
          <ListRow
            icon={<Icon name="memory" />}
            name={copy("Memory Space", "记忆空间")}
            secondary={claw.memory_space_id}
            actions={
              <ResourceLink path={`memory-spaces/${claw.memory_space_id}`}>
                {copy("Open", "打开")}
              </ResourceLink>
            }
          />
          <ListRow
            icon={<Icon name="claw" />}
            name={copy("Automation account", "自动化账号")}
            secondary={claw.service_account_id}
            actions={
              <ResourceLink path="settings/service-accounts">
                {copy("Open", "打开")}
              </ResourceLink>
            }
          />
        </ListRows>
        {edit && (
          <div className={styles.stack}>
            {edit === "environment" && (
              <ChoiceField
                label={copy("Environment source", "环境来源")}
                value={source}
                onValueChange={(value) => {
                  setSource(value);
                  setSelection("");
                }}
                options={[
                  {
                    value: "environment",
                    label: copy("Existing instance", "现有实例"),
                  },
                  {
                    value: "template",
                    label: copy("Create from a template", "使用模板创建"),
                  },
                ]}
              />
            )}
            {edit === "browser" && (
              <ChoiceField
                label={copy("Browser source", "浏览器来源")}
                value={source}
                onValueChange={(value) => {
                  setSource(value);
                  setSelection("");
                }}
                options={[
                  {
                    value: "browser",
                    label: copy("Existing instance", "现有实例"),
                  },
                  {
                    value: "browser_provider",
                    label: copy("Create from a provider", "使用供应商创建"),
                  },
                ]}
              />
            )}
            <ResourcePicker
              label={copy("New binding", "新绑定")}
              kind={
                edit === "browser"
                  ? source === "browser_provider"
                    ? "browser_provider"
                    : "browser"
                  : source === "template"
                    ? "template"
                    : "environment"
              }
              account={claw.service_account_id}
              value={selection}
              onChange={setSelection}
              optional={edit === "browser" && source === "browser"}
            />
            <div className={styles.actions}>
              <Button variant="ghost" onClick={() => setEdit(null)}>
                {copy("Cancel", "取消")}
              </Button>
              {(selection ||
                (edit === "browser" && source === "browser" && linked)) &&
                (source === "template" ||
                  source === "browser_provider" ||
                  selection !== (linked ?? "")) &&
                (linked ? (
                  <Confirm
                    title={copy("Change Project binding?", "更改项目绑定？")}
                    description={copy(
                      "Files and browser profiles stay with the original resources. Existing Runs keep captured bindings.",
                      "文件和浏览器配置保留在原资源中。已有运行继续使用其捕获的绑定。",
                    )}
                    subject={claw.name}
                    trigger={copy("Change binding", "更改绑定")}
                    action={rebind}
                    onSuccess={changed}
                  />
                ) : (
                  <Button
                    disabled={write.isPending}
                    onClick={() => void rebind().then(changed, () => undefined)}
                  >
                    {copy("Bind resource", "绑定资源")}
                  </Button>
                ))}
            </div>
            {write.isError && <ErrorNotice error={write.error} />}
          </div>
        )}
      </Section>
      <Section title={copy("Agent revision", "Agent 修订版本")}>
        <p>
          {snapshot.agent_revision_outdated
            ? copy(
                "A newer default revision is available.",
                "有新的默认修订版可用。",
              )
            : copy(
                "The pinned revision is current.",
                "已固定的修订版是最新版本。",
              )}
        </p>
        <div className={styles.actions}>
          <code>{claw.agent_revision_id}</code>
          {snapshot.agent_revision_outdated && (
            <Confirm
              title={copy("Sync Agent revision?", "同步Agent 修订版本？")}
              subject={claw.name}
              description={copy(
                "Future Claw admissions use the new revision. Existing Runs keep their captures.",
                "后续 Claw 工作将使用新修订版。已有运行不受影响。",
              )}
              trigger={copy("Sync revision", "同步修订版")}
              action={() =>
                write.mutateAsync({
                  path: `${path}/agent-revision/sync`,
                  method: "POST",
                  body: {},
                })
              }
            />
          )}
        </div>
      </Section>
      <Section title={copy("Platform CLIs", "平台命令行工具")}>
        <div className={styles.actions}>
          {Object.entries(project.cli_versions ?? {}).map(([name, version]) => (
            <code key={name}>
              {name} {version}
            </code>
          ))}
          {!project.cli_versions && (
            <span className={styles.muted}>
              {copy("Not checked", "尚未检查")}
            </span>
          )}
          {project.cli_update_state && (
            <ClawStatePill state={project.cli_update_state} />
          )}
          {claw.environment_id && project.cli_update_state !== "queued" && (
            <Confirm
              title={copy("Queue CLI update?", "将命令行工具更新加入队列？")}
              subject={claw.name}
              description={copy(
                "The tools update in the Project Environment on the next eligible Main Run.",
                "工具会在下一次符合条件的主线程运行中更新。",
              )}
              trigger={copy("Update CLIs", "更新命令行工具")}
              action={() =>
                write.mutateAsync({
                  path: `${path}/project/cli-update`,
                  method: "POST",
                  body: {},
                })
              }
            />
          )}
        </div>
        {project.cli_update_error && (
          <p className={styles.error}>{project.cli_update_error}</p>
        )}
      </Section>
      <Section
        title={copy("Archive Claw", "归档 Claw")}
        description={copy(
          "Stop new Claw work without deleting native resources or existing records.",
          "停止新的 Claw 工作，不删除原生资源或已有记录。",
        )}
      >
        <Confirm
          title={copy("Archive this Claw?", "归档此 Claw？")}
          subject={claw.name}
          danger
          description={copy(
            "Intake and Claw automation stop. Native Threads, Runs, and Project resources remain in Console.",
            "消息接收和 Claw 自动化将停止。原生线程、运行和项目资源仍保留在控制台。",
          )}
          trigger={copy("Archive Claw", "归档 Claw")}
          action={() =>
            write.mutateAsync({ path, method: "DELETE", body: null })
          }
          onSuccess={archived}
        />
      </Section>
    </div>
  );
}
