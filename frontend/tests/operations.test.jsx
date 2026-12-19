import React from "react";
import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, expect, test } from "vitest";
import contribution from "../src/index";
import { AppContext } from "./bridge";

const collection = (items = []) => ({ items, next_cursor: null });
const response = (body, status = 200) => Response.json(body, { status });
const claw = {
  id: "alpha",
  name: "Alpha",
  workspace_id: "test",
  agent_id: "agent-alpha",
  worker_models: [],
  environment_id: "env",
};
const other = { ...claw, id: "beta", name: "Beta" };
const project = { environment: "ready", browser: null };
const usage = [
  {
    model_id: "model",
    model: "Fixture",
    usage: {
      requests: 1_200_000,
      input_tokens: 2_400_000_000,
      output_tokens: 0,
      cost: "42000",
      unpriced_requests: 1,
    },
  },
];
const root = "/workspace/test/apps/a13n.claw/claws";
const detail = (id = "alpha", tab) =>
  `${root}/${id}${tab ? `?tab=${tab}` : ""}`;
const pagePath = (tab) => detail("alpha", tab === "overview" ? undefined : tab);
const summary = {
  agent_name: "Fixture Agent",
  model: "fixture-model",
  unread_deliveries: 3,
  connector_count: 2,
  schedule_count: 1,
  enabled_schedule_count: 1,
  attention_count: 0,
  main_thread_state: "idle",
  last_activity_at: "2026-11-18T00:00:00Z",
};
const clawPage = (items) => ({
  ...collection(items.map((item) => ({ ...item, summary }))),
  total: items.length,
});
const CurrentLocation = () => {
  const { pathname, search } = useLocation();
  return (
    <output aria-label="Location">
      {pathname}
      {search}
    </output>
  );
};
const defaultReply = (path) => {
  if (path === "/claws" || path.startsWith("/claws?")) {
    const term = new URL(path, "https://test.example").searchParams
      .get("q")
      ?.toLowerCase();
    return response(
      clawPage(
        [claw, other].filter(
          (item) => !term || item.name.toLowerCase().includes(term),
        ),
      ),
    );
  }
  if (path.endsWith("/usage?days=7")) return response(usage);
  if (path === "/claws/alpha" || path === "/claws/beta") {
    return response({
      claw: path.endsWith("alpha") ? claw : other,
      unread: 0,
      read: 0,
      main: null,
      project,
    });
  }
  return response(collection());
};

async function mount(
  entry,
  request = defaultReply,
  language = "en",
  admin = true,
) {
  const i18n = createInstance();
  await i18n.init({
    lng: language,
    showSupportNotice: false,
    resources: { [language]: { translation: {} } },
  });
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const result = render(
    <I18nextProvider i18n={i18n}>
      <AppContext.Provider
        value={{
          workspaceId: "test",
          admin,
          queryKey: (...parts) => ["claw", "test", ...parts],
          request,
        }}
      >
        <QueryClientProvider client={cache}>
          <MemoryRouter initialEntries={[entry]}>
            <CurrentLocation />
            <Routes>
              {contribution.pages.map(({ id, component: Page }) => (
                <Route
                  key={id}
                  path={`/workspace/test/apps/a13n.claw/${id}/*`}
                  element={<Page key={id} />}
                />
              ))}
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </AppContext.Provider>
    </I18nextProvider>,
  );
  return { ...result, cache };
}

afterEach(() => {
  cleanup();
});

test("directory lists/searches Claws and the selected detail has addressable tabs", async () => {
  await mount(root);
  expect(await screen.findByRole("link", { name: /Alpha/ })).toBeTruthy();
  expect(screen.getByRole("link", { name: /Beta/ })).toBeTruthy();
  expect(screen.getAllByText("Fixture Agent · fixture-model")).toHaveLength(2);
  expect(screen.queryByRole("link", { name: "View Claw" })).toBeNull();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search Claws" }), {
    target: { value: "beta" },
  });
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: /Alpha/ })).toBeNull(),
  );
  fireEvent.click(await screen.findByRole("link", { name: /Beta/ }));
  expect(await screen.findByRole("heading", { name: "Beta" })).toBeTruthy();
  fireEvent.click(screen.getByRole("tab", { name: "Connectors" }));
  expect(screen.getByLabelText("Location").textContent).toBe(
    detail("beta", "connectors"),
  );
  fireEvent.click(screen.getByRole("tab", { name: "Overview" }));
  expect(screen.getByLabelText("Location").textContent).toBe(detail("beta"));
});

test("only Claws with a Main Thread offer the quick action", async () => {
  await mount(root, () =>
    response(
      clawPage([
        { ...claw, main_session_id: "ses", main_thread_id: "thr" },
        other,
      ]),
    ),
  );
  const link = await screen.findByRole("link", { name: "Open Main Thread" });
  expect(link.getAttribute("href")).toBe(
    "/workspace/test/sessions/ses/threads/thr",
  );
  expect(screen.queryByRole("link", { name: "View Claw" })).toBeNull();
});

test.each([true, false])(
  "empty directory uses the Page frame and gates creation (admin=%s)",
  async (admin) => {
    await mount(root, () => response(clawPage([])), "en", admin);
    const empty = await screen.findByRole("heading", { name: "No Claws yet" });
    expect(empty.closest("main")).toBe(screen.getByRole("main"));
    expect(screen.getAllByRole("heading", { name: "Claw" })).toHaveLength(1);
    expect(screen.queryAllByRole("link", { name: "New Claw" })).toHaveLength(
      admin ? 1 : 0,
    );
    if (!admin)
      expect(
        screen.getByText("Ask a workspace administrator to create a Claw."),
      ).toBeTruthy();
  },
);

test("archived Claw and unknown subroutes offer a link to the directory", async () => {
  const request = () => response({ error: { message: "Not found" } }, 404);
  await mount(detail("archived"), request);
  expect(
    (await screen.findByRole("link", { name: "Back to Claw" })).getAttribute(
      "href",
    ),
  ).toBe(root);
  cleanup();
  await mount(`${root}/alpha/unknown`, request);
  expect(
    await screen.findByRole("heading", { name: "Claw page not found" }),
  ).toBeTruthy();
});

test("saving a connector invalidates an otherwise fresh connector list", async () => {
  let saved;
  const request = (path, init) => {
    if (path === "/project-resources/account")
      return response(collection([{ id: "account", name: "Intake account" }]));
    if (path === "/claws/alpha/connectors") {
      if (init?.method === "POST") {
        const body = JSON.parse(init.body);
        saved = { ...body, id: "connector", credential_configured: true };
        return response(saved, 201);
      }
      return response(collection(saved ? [saved] : []));
    }
    return defaultReply(path);
  };
  await mount(pagePath("connectors"), request);
  fireEvent.click(await screen.findByRole("button", { name: "New connector" }));
  expect(
    screen.getByText(
      "Main can use authorized platform CLIs to reply; Fresh Scheduled Threads report to Main.",
    ),
  ).toBeTruthy();
  expect(
    screen.queryByText("Authorize replies in the current Environment"),
  ).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "New intake" },
  });
  fireEvent.submit(screen.getByRole("textbox", { name: "Name" }).form);
  expect(await screen.findByRole("link", { name: "New intake" })).toBeTruthy();
  expect(saved).not.toHaveProperty("reply_environment_id");
});

test("Fresh Schedule retry preserves the key until the payload changes", async () => {
  const submissions = [];
  const request = (path, init) => {
    if (path === "/claws/alpha/schedules" && init?.method === "POST") {
      submissions.push([
        init.headers["Idempotency-Key"],
        JSON.parse(init.body),
      ]);
      return response(
        { error: { message: "Schedule write unavailable" } },
        503,
      );
    }
    return defaultReply(path);
  };
  await mount(`${root}/alpha/schedules/new?mode=fresh`, request);
  fireEvent.change(await screen.findByRole("textbox", { name: "Name" }), {
    target: { value: "New schedule" },
  });
  const prompt = screen.getByRole("textbox", { name: "Prompt" });
  fireEvent.change(prompt, { target: { value: "Original task" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Cron expression" }), {
    target: { value: "0 9 * * *" },
  });
  const submit = async () => {
    const expected = submissions.length + 1;
    fireEvent.click(screen.getByRole("button", { name: "Save schedule" }));
    await waitFor(() => {
      expect(submissions).toHaveLength(expected);
      expect(
        screen.getByRole("button", { name: "Save schedule" }).disabled,
      ).toBe(false);
      expect(screen.getByRole("alert").textContent).toBe(
        "Schedule write unavailable",
      );
    });
  };
  await submit();
  await submit();
  fireEvent.change(prompt, { target: { value: "Updated task" } });
  await submit();
  expect(submissions[0][0]).toBeTruthy();
  expect(submissions[1]).toEqual(submissions[0]);
  expect(submissions[2][0]).not.toBe(submissions[0][0]);
  expect(submissions[2][1].prompt).toBe("Updated task");
});

test.each(["de", "es", "fr", "ja", "ko", "pt-BR"])(
  "Claw uses English copy with the Console's %s locale",
  async (language) => {
    await mount(pagePath("overview"), defaultReply, language);
    expect(await screen.findByRole("heading", { name: "Usage" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Connectors" })).toBeTruthy();
  },
);

test("Dashboard presents compact usage before deliveries and has no composer", async () => {
  const { container } = await mount(pagePath("overview"));
  expect((await screen.findAllByTitle("1,200,000"))[0].textContent).toBe(
    "1.2M",
  );
  expect(screen.getAllByTitle("2,400,000,000")[0].textContent).toBe("2.4B");
  expect(screen.getByText("Partial pricing")).toBeTruthy();
  const headings = screen
    .getAllByRole("heading", { level: 2 })
    .map((node) => node.textContent);
  expect(headings).toContain("Recent deliveries");
  expect(headings.indexOf("Usage")).toBeLessThan(
    headings.indexOf("Recent deliveries"),
  );
  expect(
    container.querySelector("form, textarea, [contenteditable=true]"),
  ).toBeNull();
});

test.each([
  [
    "stopped",
    "Open Environment",
    "/workspace/test/environments/instances",
    /Resume the same instance/,
  ],
  [
    "missing",
    "Open Project settings",
    detail("alpha", "settings"),
    /Select a usable Environment/,
  ],
  [
    "deleting",
    "Open Project settings",
    detail("alpha", "settings"),
    /Select a usable Environment/,
  ],
])(
  "Dashboard directs operators to the right recovery for a %s Project Environment",
  async (state, action, href, guidance) => {
    await mount(pagePath("overview"), (path) =>
      path === "/claws/alpha"
        ? response({
            claw,
            unread: 0,
            read: 0,
            main: null,
            project: { ...project, environment: state },
          })
        : defaultReply(path),
    );
    expect(await screen.findByText(guidance)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: action }).getAttribute("href"),
    ).toBe(href);
  },
);

test("the single Claw entry follows Console terminology and hides Settings for readers", async () => {
  expect(contribution.navigation).toEqual({
    label: { en: "Claw", "zh-CN": "Claw" },
    icon: "robot",
  });
  expect(contribution.pages.map(({ id, label }) => ({ id, label }))).toEqual([
    { id: "claws", label: { en: "Claw", "zh-CN": "Claw" } },
  ]);
  expect(contribution.settings).toBeUndefined();
  const { container } = await mount(
    detail("alpha", "settings"),
    defaultReply,
    "zh-CN",
    false,
  );
  expect(await screen.findByRole("heading", { name: "用量" })).toBeTruthy();
  expect(screen.getByRole("tab", { name: "概览" })).toBeTruthy();
  expect((await screen.findAllByText("Token 数")).length).toBeGreaterThan(0);
  expect(screen.queryByRole("tab", { name: "设置" })).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "计划" }));
  expect(await screen.findByText("已启用")).toBeTruthy();
  expect(container.textContent).not.toContain("排程");
});

test("delivery detail links the exact worker thread, worker run, and source connector", async () => {
  const delivery = {
    id: "d1",
    origin: "worker",
    status: "accepted",
    kind: "worker_terminal",
    item_id: "i1",
    content: "done",
    created_at: "2026-01-01T00:00:00Z",
    read_at: null,
    thread_id: "main-thread",
    session_id: "main-session",
    run_id: "main-run",
    source: {
      thread_id: "worker-thread",
      session_id: "worker-session",
      run_id: "worker-run",
      connector_id: "connector-one",
    },
  };
  await mount(`${root}/alpha/deliveries/d1`, (path) =>
    path === "/claws/alpha/deliveries/d1"
      ? response(delivery)
      : defaultReply(path),
  );
  await screen.findByText("Source Worker Run");
  const hrefs = screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));
  expect(hrefs).toContain(
    "/workspace/test/sessions/worker-session/threads/worker-thread",
  );
  expect(hrefs).toContain(
    "/workspace/test/sessions/worker-session/threads/worker-thread/runs/worker-run",
  );
  expect(hrefs).toContain(
    "/workspace/test/sessions/main-session/threads/main-thread/runs/main-run",
  );
  expect(hrefs).toContain(`${root}/alpha/connectors/connector-one`);
});

test("origin filter scans later pages and retains matching rows", async () => {
  const paths = [];
  const row = (id, origin) => ({
    id,
    origin,
    status: "accepted",
    preview: id,
    item_id: null,
    kind: null,
    read_at: null,
    thread_id: null,
    run_id: null,
    session_id: null,
    created_at: "2026-01-01T00:00:00Z",
  });
  const request = (path) => {
    paths.push(path);
    if (path.startsWith("/claws/alpha/deliveries?limit=100"))
      return response({ items: [row("first", "lark")], next_cursor: "next" });
    if (path.startsWith("/claws/alpha/deliveries?cursor=next"))
      return response({ items: [row("later", "github")], next_cursor: null });
    return defaultReply(path);
  };
  await mount(pagePath("deliveries"), request);
  fireEvent.change(await screen.findByRole("combobox", { name: "Origin" }), {
    target: { value: "github" },
  });
  expect(await screen.findByText("later")).toBeTruthy();
  expect(screen.queryByText("first")).toBeNull();
  expect(
    paths.some(
      (path) => path.includes("cursor=next") && path.includes("limit=100"),
    ),
  ).toBe(true);
});

test("settings resyncs clean fields while preserving a dirty draft until discard", async () => {
  const { cache } = await mount(detail("alpha", "settings"));
  const field = () => screen.getByRole("textbox", { name: "Name" });
  expect((await screen.findByRole("textbox", { name: "Name" })).value).toBe(
    "Alpha",
  );
  const refresh = (name) =>
    act(() => {
      cache.setQueryData(["claw", "test", "/claws/alpha"], (overview) => ({
        ...overview,
        claw: { ...overview.claw, name },
      }));
    });
  refresh("Externally renamed");
  await waitFor(() => expect(field().value).toBe("Externally renamed"));
  fireEvent.change(field(), { target: { value: "Draft" } });
  refresh("New server value");
  await screen.findByRole("heading", { name: "New server value" });
  expect(field().value).toBe("Draft");
  fireEvent.click(screen.getByRole("tab", { name: "Overview" }));
  fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
  expect(field().value).toBe("Draft");
  fireEvent.click(screen.getByRole("button", { name: "Discard" }));
  expect(field().value).toBe("New server value");
  fireEvent.click(screen.getByRole("tab", { name: "Overview" }));
  fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
  expect(field().value).toBe("New server value");
  expect(await screen.findAllByText("Agent revision")).not.toHaveLength(0);
});

test("a failed background refresh preserves a settings draft", async () => {
  let unavailable = false;
  const { cache } = await mount(detail("alpha", "settings"), (path) =>
    path === "/claws/alpha" && unavailable
      ? response({ error: { message: "Claw temporarily unavailable" } }, 503)
      : defaultReply(path),
  );
  const field = await screen.findByRole("textbox", { name: "Name" });
  fireEvent.change(field, { target: { value: "Draft" } });
  const refresh = () =>
    act(() =>
      cache.refetchQueries({ queryKey: ["claw", "test", "/claws/alpha"] }),
    );
  unavailable = true;
  await refresh();
  expect(await screen.findByText("Claw temporarily unavailable")).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Name" })).toBe(field);
  expect(field.value).toBe("Draft");
  unavailable = false;
  await refresh();
  await waitFor(() =>
    expect(screen.queryByText("Claw temporarily unavailable")).toBeNull(),
  );
  expect(field.value).toBe("Draft");
});

test("cancelled Main is visible in the Claw header and overview", async () => {
  await mount(detail(), (path) =>
    path === "/claws/alpha"
      ? response({
          claw,
          project,
          main: { current_run_id: null, last_status: "cancelled" },
          unread: 0,
          read: 0,
        })
      : defaultReply(path),
  );
  expect(await screen.findByText("Latest Main Run cancelled")).toBeTruthy();
  expect(screen.getAllByText("Cancelled")).toHaveLength(2);
});

test("creating a Claw opens its own detail page", async () => {
  const created = { ...claw, id: "newly-created", name: "Created Claw" };
  await mount(`${root}/new`, (path, init) => {
    if (path === "/claws" && init?.method === "POST") {
      expect(JSON.parse(init.body)).toMatchObject({
        name: created.name,
        agent_id: "agent",
        service_account_id: "account",
      });
      return response(created, 201);
    }
    if (path === "/claws/newly-created")
      return response({
        claw: created,
        main: null,
        project,
        unread: 0,
        read: 0,
      });
    if (path === "/project-resources/agent")
      return response(collection([{ id: "agent", name: "Fixture Agent" }]));
    if (path === "/project-resources/account")
      return response(collection([{ id: "account", name: "Fixture Account" }]));
    return defaultReply(path);
  });
  fireEvent.change(await screen.findByRole("textbox", { name: "Name" }), {
    target: { value: created.name },
  });
  await screen.findByRole("option", { name: "Fixture Agent" });
  fireEvent.change(screen.getByRole("combobox", { name: "Agent" }), {
    target: { value: "agent" },
  });
  await screen.findByRole("option", { name: "Fixture Account" });
  fireEvent.change(
    screen.getByRole("combobox", { name: "Automation service account" }),
    { target: { value: "account" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Create Claw" }));
  expect(
    await screen.findByRole("heading", { name: created.name }),
  ).toBeTruthy();
  expect(screen.getByLabelText("Location").textContent).toBe(
    detail(created.id),
  );
});

test("resource picker belongs to a labeled form field", async () => {
  const { container } = await mount(`${root}/new`);
  const picker = await screen.findByRole("combobox", { name: "Agent" });
  expect(picker.closest('[data-slot="field"]')).toBeTruthy();
  expect(
    container.querySelector('form [data-field-layout="setting"]'),
  ).toBeTruthy();
});

test("headless origin filter matches the API input origin", async () => {
  const entry = {
    id: "headless",
    origin: "input",
    status: "accepted",
    preview: "API input",
    item_id: null,
    kind: null,
    read_at: null,
    thread_id: null,
    run_id: null,
    session_id: null,
    created_at: "2026-01-01T00:00:00Z",
  };
  await mount(pagePath("deliveries"), (path) =>
    path.startsWith("/claws/alpha/deliveries?limit=100")
      ? response(collection([entry]))
      : defaultReply(path),
  );
  fireEvent.change(await screen.findByRole("combobox", { name: "Origin" }), {
    target: { value: "input" },
  });
  expect(await screen.findByText("API input")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Refresh results" })).toBeTruthy();
});

test("Worker model guidance saves edited alternatives and can discard a new row", async () => {
  const configured = {
    ...claw,
    worker_models: [{ model: "model-a", description: "Original guidance" }],
  };
  let saved;
  await mount(detail("alpha", "settings"), (path, init) => {
    if (path.startsWith("/claws?"))
      return response(collection([configured, other]));
    if (path === "/claws/alpha/settings" && init?.method === "PUT") {
      saved = JSON.parse(init.body);
      return response(configured);
    }
    if (path === "/claws/alpha")
      return response({
        claw: configured,
        unread: 0,
        read: 0,
        main: null,
        project,
      });
    return defaultReply(path);
  });
  expect(
    await screen.findByText(/Main's own model, which is always allowed/),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Add model guidance" }));
  expect(
    screen.getAllByRole("textbox", { name: "When to use this model" }),
  ).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Discard" }));
  expect(
    screen.getAllByRole("textbox", { name: "When to use this model" }),
  ).toHaveLength(1);
  fireEvent.change(
    screen.getByRole("textbox", { name: "When to use this model" }),
    {
      target: { value: "  For complex reasoning  " },
    },
  );
  fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
  await waitFor(() =>
    expect(saved?.worker_models).toEqual([
      { model: "model-a", description: "For complex reasoning" },
    ]),
  );
});

test("GitHub polling form submits polling configuration without reply authorization", async () => {
  let saved;
  await mount(pagePath("connectors"), (path, init) => {
    if (path === "/claws/alpha/connectors" && init?.method === "POST") {
      saved = JSON.parse(init.body);
      return response({ ...saved, id: "polling" }, 201);
    }
    return defaultReply(path);
  });
  fireEvent.click(await screen.findByRole("button", { name: "New connector" }));
  fireEvent.change(
    screen.getByRole("combobox", { name: "GitHub intake mode" }),
    {
      target: { value: "polling" },
    },
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "Notifications" },
  });
  fireEvent.change(
    screen.getByRole("spinbutton", { name: "Poll interval (seconds)" }),
    { target: { value: "120" } },
  );
  fireEvent.change(
    screen.getByRole("textbox", { name: "Allowed repositories (owner/repo)" }),
    { target: { value: "org/one\norg/two" } },
  );
  fireEvent.submit(screen.getByRole("textbox", { name: "Name" }).form);
  await waitFor(() =>
    expect(saved?.config).toMatchObject({
      mode: "polling",
      poll_interval_seconds: 120,
      channels: ["org/one", "org/two"],
    }),
  );
  expect(saved).not.toHaveProperty("reply_environment_id");
  expect(saved.config).not.toHaveProperty("require_mention");
  expect(saved.config).not.toHaveProperty("webhook_events");
});

test("GitHub webhook starts mention-only and saves selected events for explicit repositories", async () => {
  let saved;
  await mount(pagePath("connectors"), (path, init) => {
    if (path === "/claws/alpha/connectors" && init?.method === "POST") {
      saved = JSON.parse(init.body);
      return response({ ...saved, id: "webhook" }, 201);
    }
    return defaultReply(path);
  });
  fireEvent.click(await screen.findByRole("button", { name: "New connector" }));
  fireEvent.change(
    screen.getByRole("combobox", { name: "GitHub intake mode" }),
    {
      target: { value: "webhook" },
    },
  );
  const mention = screen.getByRole("checkbox", { name: "Require @mention" });
  const events = within(screen.getByRole("group", { name: "Webhook events" }));
  const repositories = screen.getByRole("textbox", {
    name: "Allowed repositories (owner/repo)",
  });
  expect(mention.checked).toBe(true);
  expect(
    events.getAllByRole("checkbox").map((element) => element.checked),
  ).toEqual([true, true, true, true, true]);
  expect(repositories.required).toBe(false);
  fireEvent.click(mention);
  expect(mention.checked).toBe(false);
  expect(repositories.required).toBe(true);
  expect(repositories.validity.valueMissing).toBe(true);
  for (const label of [
    "Pull requests",
    "Issue and PR comments",
    "Pull request reviews",
    "Review comments",
  ]) {
    fireEvent.click(events.getByText(label));
  }
  expect(events.getByRole("checkbox", { name: "Issues" }).disabled).toBe(true);
  fireEvent.change(repositories, { target: { value: "owner/repo" } });
  fireEvent.submit(screen.getByRole("textbox", { name: "Name" }).form);
  await waitFor(() =>
    expect(saved?.config).toMatchObject({
      mode: "webhook",
      channels: ["owner/repo"],
      require_mention: false,
      webhook_events: ["issues"],
    }),
  );
});

test("egress authorization uses the Environment captured when the editor opened", async () => {
  let saved;
  const { cache } = await mount(pagePath("connectors"), (path, init) => {
    if (path === "/claws/alpha/connectors" && init?.method === "POST") {
      saved = JSON.parse(init.body);
      return response({ ...saved, id: "connector" }, 201);
    }
    return defaultReply(path);
  });
  fireEvent.click(await screen.findByRole("button", { name: "New connector" }));
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Use for Project egress" }),
  );
  act(() => {
    cache.setQueryData(["claw", "test", "/claws/alpha"], (overview) => ({
      ...overview,
      claw: {
        ...overview.claw,
        environment_id: "new-env",
        name: "Updated from server",
      },
    }));
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "Stale authorization" },
  });
  fireEvent.submit(screen.getByRole("textbox", { name: "Name" }).form);
  await waitFor(() => expect(saved?.egress_primary).toBe(true));
  expect(saved.egress_environment_id).toBe("env");
});

test("Base UI checkbox is named and toggles from its label text", () => {
  function Fixture() {
    const [checked, setChecked] = React.useState(true);
    return (
      <label>
        <BaseCheckbox.Root
          aria-labelledby="test-event-label"
          checked={checked}
          onCheckedChange={setChecked}
        />
        <span id="test-event-label">Messages</span>
      </label>
    );
  }
  render(<Fixture />);
  const checkbox = screen.getByRole("checkbox", { name: "Messages" });
  expect(checkbox.getAttribute("aria-checked")).toBe("true");
  fireEvent.click(screen.getByText("Messages"));
  expect(checkbox.getAttribute("aria-checked")).toBe("false");
});

test("Lark event label rows expose selectable names and preserve selected values", async () => {
  let saved;
  await mount(pagePath("connectors"), (path, init) => {
    if (path === "/claws/alpha/connectors" && init?.method === "POST") {
      saved = JSON.parse(init.body);
      return response({ ...saved, id: "lark" }, 201);
    }
    return defaultReply(path);
  });
  fireEvent.click(await screen.findByRole("button", { name: "New connector" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Platform" }), {
    target: { value: "lark" },
  });
  const messages = screen.getByRole("checkbox", { name: "Messages" });
  expect(messages.checked).toBe(true);
  expect(
    screen.getByRole("checkbox", { name: "Document comments" }).checked,
  ).toBe(true);
  fireEvent.click(screen.getByText("Messages"));
  expect(messages.checked).toBe(false);
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "Lark intake" },
  });
  fireEvent.change(
    screen.getByRole("textbox", { name: "Allowed sender open IDs" }),
    { target: { value: "*" } },
  );
  fireEvent.change(
    screen.getByRole("textbox", { name: "Allowed group IDs (optional)" }),
    { target: { value: "*" } },
  );
  fireEvent.change(
    screen.getByRole("textbox", {
      name: "Groups that do not require mentioning the bot (optional)",
    }),
    { target: { value: "*" } },
  );
  fireEvent.submit(screen.getByRole("textbox", { name: "Name" }).form);
  await waitFor(() =>
    expect(saved?.config.event_types).toEqual([
      "im.chat.member.bot.added_v1",
      "im.chat.member.user.added_v1",
      "drive.notice.comment_add_v1",
    ]),
  );
  expect(saved.config).toMatchObject({
    senders: ["*"],
    groups: ["*"],
    unmentioned_groups: ["*"],
  });
});

test("Schedules filter both targets and open Claw-local details", async () => {
  const requests = [];
  const schedule = {
    id: "sch_one",
    name: "Fresh task",
    prompt: "Run",
    target: "fresh",
    cron: "0 9 * * *",
    timezone: "UTC",
    lateness_seconds: 300,
    enabled: true,
    next_at: "2027-01-01T09:00:00Z",
    deleted_at: null,
    created_at: "2026-01-01T00:00:00Z",
  };
  await mount(pagePath("schedules"), (path, init) => {
    requests.push(path);
    if (
      path === "/claws/alpha/schedules" ||
      path.startsWith("/claws/alpha/schedules?")
    )
      return response(collection([schedule]));
    if (path === "/claws/alpha/schedules/sch_one") return response(schedule);
    return defaultReply(path, init);
  });
  expect(await screen.findByText("Fresh task")).toBeTruthy();
  expect(screen.getByText("Fresh Thread")).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox", { name: "Schedule mode" }), {
    target: { value: "fresh" },
  });
  await waitFor(() =>
    expect(requests.some((path) => path.includes("target=fresh"))).toBe(true),
  );
  fireEvent.click(await screen.findByRole("link", { name: "Fresh task" }));
  expect(await screen.findByText("Target Fresh Thread")).toBeTruthy();
});

test("GitHub webhook editor submits bot login and write-only secret", async () => {
  let saved;
  await mount(pagePath("connectors"), (path, init) => {
    if (path === "/claws/alpha/connectors" && init?.method === "POST") {
      saved = JSON.parse(init.body);
      return response({ ...saved, id: "hook" }, 201);
    }
    return defaultReply(path);
  });
  fireEvent.click(await screen.findByRole("button", { name: "New connector" }));
  fireEvent.change(
    screen.getByRole("combobox", { name: "GitHub intake mode" }),
    {
      target: { value: "webhook" },
    },
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
    target: { value: "Hook" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Bot login" }), {
    target: { value: "bot" },
  });
  fireEvent.change(screen.getByLabelText("Webhook secret"), {
    target: { value: "secret" },
  });
  fireEvent.change(
    screen.getByRole("textbox", { name: "Allowed GitHub usernames" }),
    {
      target: { value: "alice" },
    },
  );
  fireEvent.submit(screen.getByRole("textbox", { name: "Name" }).form);
  await waitFor(() =>
    expect(saved).toMatchObject({
      webhook_secret: "secret",
      config: { mode: "webhook", bot_login: "bot", senders: ["alice"] },
    }),
  );
});

test.each([
  ["browser_provider", "provider-1", { browser_provider_id: "provider-1" }],
  ["browser", "__none__", { browser_id: null }],
])(
  "Project Browser source %s submits the selected binding",
  async (source, selection, expected) => {
    const submissions = [];
    const bound = {
      ...claw,
      browser_id: "browser-1",
      service_account_id: "account-1",
    };
    const request = (path, init) => {
      if (path === "/claws/alpha/project" && init?.method === "PATCH") {
        submissions.push(JSON.parse(init.body));
        return response(bound);
      }
      if (path.startsWith("/claws?")) return response(collection([bound]));
      if (path === "/claws/alpha")
        return response({
          claw: bound,
          unread: 0,
          read: 0,
          main: null,
          project: { ...project, browser: "ready", browser_name: "Browser" },
        });
      if (path.startsWith("/project-resources/browser_provider"))
        return response(collection([{ id: "provider-1", name: "Provider" }]));
      if (path.startsWith("/project-resources/browser"))
        return response(collection([{ id: "browser-1", name: "Browser" }]));
      return defaultReply(path);
    };
    await mount(detail("alpha", "settings"), request);
    const buttons = await screen.findAllByRole("button", {
      name: "Change binding",
    });
    fireEvent.click(buttons[1]);
    fireEvent.change(screen.getByRole("combobox", { name: "Browser source" }), {
      target: { value: source },
    });
    if (source === "browser_provider")
      await screen.findByRole("option", { name: "Provider" });
    else await screen.findByRole("option", { name: "None" });
    fireEvent.change(screen.getByRole("combobox", { name: "New binding" }), {
      target: { value: selection },
    });
    fireEvent.click(
      screen.getAllByRole("button", { name: "Change binding" }).at(-1),
    );
    await waitFor(() => expect(submissions).toEqual([expected]));
  },
);
