"""GitHub webhook normalization and native Service ingress."""

import hashlib
import hmac
import json
import os
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from a13n_service.app import build_app
from a13n_service.infra.db import transaction
from a13n_service.migrations.scratch import scratch_database
from a13n_service.settings import Database, Settings
from a13n_service.tenancy.tables import OrganizationRow, WorkspaceRow
from fastapi.testclient import TestClient
from pydantic import ValidationError

from a13n_claw.service_app import connectors, main_thread
from a13n_claw.service_app.github_poll import GitHubSettings
from a13n_claw.service_app.github_webhook import normalize
from a13n_claw.service_app.models import Claw, Connector, InboxItem


def payload(event):
    obj = {
        "id": 17,
        "number": 3,
        "body": "hello @Bot",
        "title": "Title",
        "html_url": "https://github.example/Owner/Repo/issues/3",
        "user": {"login": "Alice"},
    }
    base = {"repository": {"full_name": "Owner/Repo"}, "sender": {"login": "Alice"}}
    if event == "issue_comment":
        return base | {"action": "created", "comment": obj, "issue": {"number": 3}}
    if event == "pull_request_review_comment":
        return base | {"action": "created", "comment": obj, "pull_request": {"number": 3}}
    if event == "issues":
        return base | {"action": "opened", "issue": obj}
    if event == "pull_request":
        return base | {"action": "opened", "pull_request": obj}
    return base | {"action": "submitted", "review": obj, "pull_request": {"number": 3}}


@pytest.mark.parametrize(
    "event",
    [
        "issue_comment",
        "pull_request_review_comment",
        "issues",
        "pull_request",
        "pull_request_review",
    ],
)
def test_normalize(event):
    settings = GitHubSettings(
        mode="webhook", bot_login=" Bot ", channels=("owner/repo",), senders=("alice",)
    )
    item = normalize(event, payload(event), settings)
    assert item is not None
    assert item[1].sender == "Alice" and item[1].github_issue_number == 3
    assert (
        normalize(event, payload(event), settings.model_copy(update={"channels": ("other/repo",)}))
        is None
    )
    assert (
        normalize(event, payload(event), settings.model_copy(update={"senders": ("bot",)})) is None
    )
    assert (
        normalize(
            event,
            payload(event),
            settings.model_copy(update={"bot_login": "alice", "senders": ("*",)}),
        )
        is None
    )
    invalid_number = payload(event)
    subject = "issue" if event in ("issue_comment", "issues") else "pull_request"
    invalid_number[subject]["number"] = True
    assert normalize(event, invalid_number, settings) is None
    invalid_id = payload(event)
    object_key = {
        "issue_comment": "comment",
        "pull_request_review_comment": "comment",
        "issues": "issue",
        "pull_request": "pull_request",
        "pull_request_review": "review",
    }[event]
    invalid_id[object_key]["id"] = True
    assert normalize(event, invalid_id, settings) is None
    no_mention = payload(event)
    key = {
        "issue_comment": "comment",
        "pull_request_review_comment": "comment",
        "issues": "issue",
        "pull_request": "pull_request",
        "pull_request_review": "review",
    }[event]
    no_mention[key]["body"] = "No mention"
    assert normalize(event, no_mention, settings) is None
    no_mention["action"] = "unsupported"
    assert normalize(event, no_mention, settings) is None


@pytest.mark.parametrize(
    "overrides",
    [
        {"mode": "external", "principal_id": "account"},
        {"mode": "polling"},
        {"channels": ()},
    ],
)
def test_unmentioned_webhooks_require_webhook_mode_and_repositories(overrides):
    settings = {
        "mode": "webhook",
        "bot_login": "bot",
        "channels": ("owner/repo",),
        "senders": ("alice",),
        "require_mention": False,
    }
    with pytest.raises(
        ValidationError, match="requires webhook mode and an explicit repository list"
    ):
        GitHubSettings.model_validate(settings | overrides)
    with pytest.raises(ValidationError, match="requires a bot login"):
        GitHubSettings.model_validate(settings | {"bot_login": None})


def test_webhook_event_configuration_is_nonempty_and_preserves_first_occurrence():
    config = {"mode": "webhook", "bot_login": "bot", "senders": ["alice"]}
    for events in ([], ["push"]):
        with pytest.raises(ValidationError, match="webhook_events"):
            GitHubSettings.model_validate(config | {"webhook_events": events})
    settings = GitHubSettings.model_validate(
        config | {"webhook_events": ["pull_request", "issues", "pull_request"]}
    )
    assert settings.webhook_events == ("pull_request", "issues")


@pytest.mark.parametrize(
    ("event", "obj", "identity", "content"),
    [
        ("issues", "issue", "issue", "Title"),
        ("pull_request", "pull_request", "pull_request", "Title"),
        ("pull_request_review", "review", "pr_review", "Pull request review submitted"),
    ],
)
def test_unmentioned_webhooks_accept_null_bodies(event, obj, identity, content):
    settings = GitHubSettings(
        mode="webhook",
        bot_login="bot",
        channels=("owner/repo",),
        senders=("*",),
        require_mention=False,
    )
    received = payload(event)
    received[obj]["body"] = None
    result = normalize(event, received, settings)
    assert result is not None
    assert result[0] == f"webhook:{identity}:17"
    assert result[1].content == content
    assert normalize(event, received, settings.model_copy(update={"require_mention": True})) is None

    for repo in ("owner/repo-other", "other/repo", "owner/rep"):
        assert normalize(event, received | {"repository": {"full_name": repo}}, settings) is None
    assert (
        normalize(event, received, settings.model_copy(update={"channels": ("owner/*", "*")}))
        is None
    )
    received[obj]["user"] = {"login": "Bot"}
    assert normalize(event, received, settings) is None


def test_draft_webhook_waits_for_ready_when_mentions_are_optional():
    settings = GitHubSettings(
        mode="webhook",
        bot_login="bot",
        channels=("owner/repo",),
        senders=("*",),
        require_mention=False,
    )
    received = payload("pull_request")
    received["pull_request"]["draft"] = True
    assert normalize("pull_request", received, settings) is None
    strict = settings.model_copy(update={"require_mention": True})
    assert normalize("pull_request", received, strict)[0] == "webhook:pull_request:17"
    received["action"] = "ready_for_review"
    received["pull_request"].update(draft=False, body=None)
    key, message = normalize("pull_request", received, settings)
    assert key == "webhook:pull_request_ready:17"
    assert message.source["github_action"] == "ready_for_review"
    assert normalize("pull_request", received, strict) is None
    received["sender"]["login"] = "BOT"
    assert normalize("pull_request", received, settings) is None


def test_webhook_filters_event_families_and_preserves_valid_subject_links():
    settings = GitHubSettings(
        mode="webhook", bot_login="bot", senders=("alice",), webhook_events=("issues",)
    )
    assert normalize("issue_comment", payload("issue_comment"), settings) is None
    received = payload("issues")
    assert normalize("issues", received, settings)[1].source == {
        "github_action": "opened",
        "html_url": "https://github.example/Owner/Repo/issues/3",
    }
    for invalid in (
        None,
        5,
        "http://github.example/i",
        "https:///i",
        "https://[",
        "https://github.example/a b",
    ):
        received["issue"]["html_url"] = invalid
        assert normalize("issues", received, settings)[1].source == {"github_action": "opened"}


def test_native_webhook(monkeypatch, tmp_path):
    url, redis = os.environ.get("CLAW_TEST_DATABASE_URL"), os.environ.get("A13N_REDIS__URL")
    if not url or not redis:
        pytest.skip("Disposable PostgreSQL and Redis required")

    async def notify(*args, **kwargs):
        pass

    reactions = []

    async def eyes(*args):
        reactions.append(args)

    monkeypatch.setattr(main_thread, "notify", notify)
    monkeypatch.setattr(connectors, "github_eyes", eyes)
    with scratch_database(Database(url=url)) as database:
        settings = Settings.model_validate(
            {
                "database": database.model_copy(update={"auto_migrate": True}),
                "redis": {"url": redis},
                "encryption": {"key_file": tmp_path / "key"},
                "objects": {"root": tmp_path / "objects"},
                "plugins": {"bootstrap_enabled_apps": ["a13n.claw"]},
            }
        )
        with TestClient(build_app(role="all", settings=settings)) as client:
            auth = client.post(
                "/api/v1/auth/bootstrap",
                json={
                    "email": "webhook@example.com",
                    "name": "Admin",
                    "password": "claw-test-password",
                },
            )
            assert auth.status_code == 200, auth.text
            client.headers["X-CSRF-Token"] = auth.json()["csrf_token"]
            org = client.get("/api/v1/organizations").json()["items"][0]["id"]
            ws = client.get(f"/api/v1/organizations/{org}/workspaces").json()["items"][0]["id"]
            client.headers["X-Workspace-ID"] = ws
            claw_id = "clw_" + uuid4().hex

            async def seed():
                async with transaction(client.app.state.runtime.storage) as session:
                    session.add(
                        Claw(
                            id=claw_id,
                            workspace_id=ws,
                            name="Webhook",
                            agent_id="agent",
                            memory_space_id="space",
                            service_account_id="account",
                            unread_limit=20,
                        )
                    )

            client.portal.call(seed)
            path = f"/api/v1/apps/a13n.claw/claws/{claw_id}/connectors"
            body = {
                "name": "GitHub",
                "kind": "github",
                "config": {
                    "mode": "webhook",
                    "bot_login": "bot",
                    "senders": ["alice"],
                    "api_url": "https://github.example/api",
                },
                "webhook_secret": "webhook secret",
                "credential": "fixture-token",
            }
            missing_secret = {k: v for k, v in body.items() if k != "webhook_secret"}
            assert client.post(path, json=missing_secret).status_code == 400
            missing_bot = {**body, "config": {"mode": "webhook", "senders": ["alice"]}}
            assert client.post(path, json=missing_bot).status_code == 400
            response = client.post(path, json=body)
            assert response.status_code == 201, response.text
            row = response.json()
            assert row["webhook_secret_configured"] and "webhook_secret" not in row
            hook = f"/api/v1/app-webhooks/a13n.claw/github/{row['id']}"

            def send(event, data, secret="webhook secret", delivery="one", signature=True):
                raw = json.dumps(data).encode()
                digest = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
                headers = {"X-GitHub-Event": event, "X-GitHub-Delivery": delivery}
                if signature:
                    headers["X-Hub-Signature-256"] = "sha256=" + digest
                return client.post(hook, content=raw, headers=headers)

            operation = client.app.openapi()["paths"][
                "/api/v1/app-webhooks/a13n.claw/github/{connector_id}"
            ]["post"]
            assert not operation.get("security")
            assert (
                client.post(
                    hook + "-missing", content=b"{}", headers={"X-GitHub-Event": "ping"}
                ).status_code
                == 404
            )
            assert client.post(hook, content=b"x" * (1024 * 1024 + 1)).status_code == 413
            invalid_raw = b"{invalid"
            invalid_signature = (
                "sha256=" + hmac.new(b"webhook secret", invalid_raw, hashlib.sha256).hexdigest()
            )
            assert (
                client.post(
                    hook,
                    content=invalid_raw,
                    headers={"X-Hub-Signature-256": invalid_signature, "X-GitHub-Event": "ping"},
                ).status_code
                == 400
            )
            assert (
                client.post(hook, content=b"{}", headers={"X-Hub-Signature-256": "bad"}).status_code
                == 401
            )
            assert send("ping", {}).json() == {"status": "pong"}
            assert send("ping", {}, secret="wrong").status_code == 401
            assert send("ping", {}, signature=False).status_code == 401
            assert send("unhandled", {}).json() == {"status": "ignored"}
            for event in (
                "issue_comment",
                "pull_request_review_comment",
                "issues",
                "pull_request",
                "pull_request_review",
            ):
                result = send(event, payload(event))
                assert result.status_code == 201, result.text
                assert result.json()["status"] == "accepted"

                accepted_id = result.json()["item_id"]

                async def item_source(item_id=accepted_id):
                    async with transaction(client.app.state.runtime.storage) as session:
                        item = await session.get_one(InboxItem, item_id)
                        return item.source

                source = client.portal.call(item_source)
                assert source["github_event"] == event
                assert source["github_action"] == payload(event)["action"]
                if event in ("issues", "pull_request"):
                    assert source["html_url"] == "https://github.example/Owner/Repo/issues/3"
                assert source["comment_kind"] == (
                    "issue"
                    if event == "issue_comment"
                    else "review"
                    if event == "pull_request_review_comment"
                    else None
                )
                if event == "issues":
                    # Redelivery of an archived payload admitted before this metadata was stored.
                    async def drop_new_metadata(item_id=accepted_id):
                        async with transaction(client.app.state.runtime.storage) as session:
                            item = await session.get_one(InboxItem, item_id)
                            item.source = {
                                k: v
                                for k, v in item.source.items()
                                if k not in {"github_action", "html_url"}
                            }

                    client.portal.call(drop_new_metadata)
                duplicate = send(event, payload(event), delivery="two")
                assert duplicate.status_code == 200 and duplicate.json()["status"] == "duplicate", (
                    duplicate.text
                )
            assert len(reactions) == 4
            assert all(args[3] == "https://github.example/api" for args in reactions)

            async def change_row(model, identity, **changes):
                async with transaction(client.app.state.runtime.storage) as session:
                    item = await session.get(model, identity)
                    for key, value in changes.items():
                        setattr(item, key, value)

            client.portal.call(lambda: change_row(Connector, row["id"], enabled=False))
            assert send("ping", {}).status_code == 404
            client.portal.call(lambda: change_row(Connector, row["id"], enabled=True))
            old_config = row["config"]
            client.portal.call(
                lambda: change_row(Connector, row["id"], config={**old_config, "mode": "polling"})
            )
            assert send("ping", {}).status_code == 404
            client.portal.call(lambda: change_row(Connector, row["id"], config=old_config))
            client.portal.call(lambda: change_row(Claw, claw_id, archived_at=datetime.now(UTC)))
            assert send("ping", {}).status_code == 404
            client.portal.call(lambda: change_row(Claw, claw_id, archived_at=None))
            client.portal.call(lambda: change_row(WorkspaceRow, ws, archived_at=datetime.now(UTC)))
            assert send("ping", {}).status_code == 404
            client.portal.call(lambda: change_row(WorkspaceRow, ws, archived_at=None))

            async def disable_app():
                async with transaction(client.app.state.runtime.storage) as session:
                    organization = await session.get(OrganizationRow, org)
                    previous = organization.settings
                    organization.settings = {**previous, "app_plugins": {"enabled": []}}
                    return previous

            old_settings = client.portal.call(disable_app)
            assert send("ping", {}).status_code == 404
            client.portal.call(lambda: change_row(OrganizationRow, org, settings=old_settings))
            client.portal.call(lambda: change_row(Claw, claw_id, unread_limit=5))
            more = payload("issue_comment")
            more["comment"]["id"] = 18
            assert send("issue_comment", more).status_code == 409
            client.portal.call(lambda: change_row(Claw, claw_id, unread_limit=20))
            body.pop("webhook_secret")
            updated = client.put(f"{path}/{row['id']}", json=body)
            assert updated.status_code == 200 and updated.json()["webhook_secret_configured"], (
                updated.text
            )
            body["webhook_secret"] = None
            assert client.put(f"{path}/{row['id']}", json=body).status_code == 400

            body.pop("webhook_secret")
            body["config"].update(require_mention=False, webhook_events=["pull_request"])
            assert client.put(f"{path}/{row['id']}", json=body).status_code == 400
            body["config"]["channels"] = ["owner/repo"]
            updated = client.put(f"{path}/{row['id']}", json=body)
            assert updated.status_code == 200, updated.text
            assert send("issues", payload("issues")).json() == {"status": "ignored"}
            pr = payload("pull_request")
            pr["pull_request"].update(id=19, draft=True, body=None)
            assert send("pull_request", pr).json() == {"status": "ignored"}
            pr["action"] = "ready_for_review"
            pr["pull_request"].update(
                draft=False, html_url="https://github.example/Owner/Repo/pull/3"
            )
            assert send(
                "pull_request", pr | {"repository": {"full_name": "other/repo"}}
            ).json() == {"status": "ignored"}
            ready = send("pull_request", pr)
            assert ready.status_code == 201, ready.text
            source = client.portal.call(item_source, ready.json()["item_id"])
            assert source["event_id"] == "webhook:pull_request_ready:19"
            assert source["github_action"] == "ready_for_review"
            assert source["html_url"] == "https://github.example/Owner/Repo/pull/3"
            assert send("pull_request", pr, delivery="two").json()["status"] == "duplicate"


def test_eyes_uses_configured_api_url(monkeypatch):
    import asyncio

    import httpx

    calls = []

    class Client:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, **kwargs):
            calls.append((url, kwargs))
            return httpx.Response(201, request=httpx.Request("POST", url))

    monkeypatch.setattr(connectors.httpx, "AsyncClient", Client)
    message = connectors.ExternalMessage(
        event_id="one",
        channel="owner/repo",
        sender="alice",
        content="@bot",
        github_issue_number=3,
        github_comment_id=17,
    )
    asyncio.run(connectors.github_eyes("con", message, None, "https://github.example/api"))
    assert calls == []
    asyncio.run(connectors.github_eyes("con", message, "token", "https://github.example/api"))
    assert calls[0][0] == "https://github.example/api/repos/owner/repo/issues/comments/17/reactions"
    assert calls[0][1]["json"] == {"content": "eyes"}
