<h1 align="center">a13n Claw</h1>

[![CI](https://github.com/Wh1isper/a13n-claw/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Wh1isper/a13n-claw/actions/workflows/ci.yml) [![Documentation](https://img.shields.io/badge/docs-a13n--claw-blue)](https://a13n-claw.wh1isper.top/docs/) [![PyPI](https://img.shields.io/pypi/v/a13n-claw?color=blue)](https://pypi.org/project/a13n-claw/) [![Python](https://img.shields.io/badge/python-3.13%2B-blue)](https://www.python.org/) [![License](https://img.shields.io/badge/license-BSD--3--Clause-green)](LICENSE)

**Turn A13n Service agents into always-on, event-driven assistants.**

a13n Claw is an open-source App for [A13n Service](https://github.com/converge-ai-labs/agent-foundation). Each Claw connects Feishu/Lark, GitHub, cron schedules, and HTTP API input to one persistent Main Thread backed by a shared Project Environment, Memory Space, optional Browser, and asynchronous Worker Threads—managed end to end in A13n Console.

- **Durable Inbox:** Incoming messages, scheduled triggers, and worker reports land in PostgreSQL with deduplication, explicit read tracking, and retained delivery history.
- **Persistent Project:** Main and its managed workers share a persistent sandbox Environment (with official `gh` and `lark-cli` binaries), a dedicated Memory Space, and Controlled HTTPS Egress for platform credentials.
- **Native observability:** Run multiple Claws per workspace in Console and follow any delivery, worker, or schedule occurrence directly to its native Service Thread, Run, Trace, and Usage record.

<a href="https://a13n-claw.wh1isper.top/docs/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/a13n-claw-architecture-dark.svg">
    <img src=".github/assets/a13n-claw-architecture.svg" alt="Inbound Feishu/Lark, GitHub, schedules, and HTTP API events enter Claw's durable PostgreSQL Inbox inside A13n Service. The persistent Main Thread wakes on new items, spawns asynchronous Worker Threads and Fresh Scheduled Threads, and shares a persistent Environment, Memory Space, optional Browser, and Controlled HTTPS Egress across the Project.">
  </picture>
</a>

## Run Claw

[![Console showing the Claw directory with three Claws, Main status, unread counts, connectors, and schedules](.github/assets/claw-directory.jpg)](.github/assets/claw-directory.jpg)

Console with fictional demo data. See [Claw overview and recent deliveries](.github/assets/claw-overview.jpg), [platform connectors](.github/assets/claw-connectors.jpg), and [Main and Fresh schedules](.github/assets/claw-schedules.jpg).

### Quickstart with Docker Compose

Install Docker and Docker Compose, then launch A13n Service with the Claw image:

```bash
mkdir a13n-claw && cd a13n-claw
curl -fL https://raw.githubusercontent.com/converge-ai-labs/agent-foundation/main/deploy/docker/compose/a13n-service.yaml -o a13n-claw.yaml
A13N_SERVICE_IMAGE=ghcr.io/wh1isper/a13n-claw:latest docker compose -f a13n-claw.yaml up -d --wait --pull always
```

Open <http://127.0.0.1:8080>:

1. Create your administrator account. The Claw image enables **Claw** automatically during first-time setup.
2. Configure a model in **Models**, create a Service Agent in **Agents**, and create a workspace service account with the `builder` role in **Workspace settings → Service accounts**.
3. Open **Claw → New Claw**, select your Agent, service account, and a Project Environment (existing instance or from a template).
4. Add a **Feishu / Lark** or **GitHub** connector under **Connectors**, verify credentials with **Check saved connection**, and inspect live activity in **Overview** and **Deliveries**.

The stack runs A13n Service with Claw installed, Console, PostgreSQL, and Redis, using your host Docker Engine for sandbox environments. See [Container deployment](deploy/docker/README.md) and [Getting started](docs/content/getting-started.md) for existing deployments and Python package installation.

### Add to an existing A13n Service

Replace the Service container image with `ghcr.io/wh1isper/a13n-claw:<version>` matching your A13n Service minor line (for example, Claw `0.17.x` with Service `>=0.17.0,<0.18.0`), or install the wheel alongside `a13n-service`:

```bash
uv pip install a13n-claw
```

Then sign in as an organization administrator and enable **Claw** under **Organization settings → Apps**. Service applies Claw's AppDatabase migrations automatically.

## Channels and capabilities

[Feishu / Lark](docs/content/lark.md) · [GitHub](docs/content/github.md) · [Schedules & heartbeat](docs/content/schedules.md) · [Main & workers](docs/content/one-thread.md) · [Console](docs/content/console.md) · [Configuration & API](docs/content/configuration.md)

## Documentation

- [Documentation site](https://a13n-claw.wh1isper.top/docs/)
- [Getting started](docs/content/getting-started.md)
- [Console guide](docs/content/console.md)
- [Feishu and Lark setup](docs/content/lark.md)
- [GitHub intake](docs/content/github.md)
- [Configuration and HTTP API](docs/content/configuration.md)
- [Operations and upgrades](docs/content/operations.md)
- [Specifications](spec/README.md)

## Development

```bash
make install
make check
make test
make build artifact-check
make docs-check docs-build
```

Read [Development](docs/content/development.md) and [CONTRIBUTING.md](CONTRIBUTING.md) for local PostgreSQL testing, Alembic migrations, Console SDK builds, and release workflows.

a13n Claw is open source under the [BSD 3-Clause License](LICENSE). See [SECURITY.md](SECURITY.md) to report a vulnerability.
