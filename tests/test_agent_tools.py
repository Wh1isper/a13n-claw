"""Main tool contracts against the installed App schema and Harness output boundary."""

import asyncio
import os
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import cast
from uuid import uuid4

import pytest
from a13n_harness import AgentContext
from a13n_harness.tools._output import (
    FINAL_TOOL_OUTPUT_HARD_CHARS,
    _apply_result_policy,
    _scan_json,
)
from a13n_harness.tools.invocation import _UNMANAGED_OUTPUT_POLICY
from a13n_service.infra.db import Storage, short_session, transaction
from a13n_service.tenancy.tables import OrganizationRow, WorkspaceRow
from pydantic_ai import ModelRetry, RunContext
from sqlalchemy import delete

from a13n_claw.service_app import inbox, plugin, schedules, tool_output
from a13n_claw.service_app.models import Claw, InboxItem, Occurrence

RULE = schedules.CronSchedule(expression="0 9 * * *", timezone="Asia/Shanghai")


@pytest.fixture
def tool_db(monkeypatch):
    url = os.environ.get("CLAW_TEST_DATABASE_URL")
    if url is None:
        pytest.skip(
            "Set CLAW_TEST_DATABASE_URL to a disposable migrated Service PostgreSQL database"
        )

    @asynccontextmanager
    async def connect():
        storage = Storage(url, pool_size=4)
        org_id, workspace_id, claw_id = (uuid4().hex for _ in range(3))
        try:
            async with transaction(storage) as session:
                session.add(OrganizationRow(id=org_id, name="Agent tool tests"))
                await session.flush()
                session.add(WorkspaceRow(id=workspace_id, organization_id=org_id, name="Tools"))
                await session.flush()
                claw = Claw(
                    id=claw_id,
                    workspace_id=workspace_id,
                    name="Test Claw",
                    agent_id="agent_test",
                    environment_id="env_test",
                    memory_space_id="space_test",
                    service_account_id="account_test",
                    unread_limit=100,
                    read_limit=100,
                )
                session.add(claw)
            runtime = SimpleNamespace(storage=storage)
            bound = SimpleNamespace(claw=claw, run=SimpleNamespace(id="run_test"), role="main")

            # Substitute only the native Run binding and lease.

            async def resolve(_session, _ctx):
                return bound

            async def fence(*args):
                return bound.run, "actor_test"

            monkeypatch.setattr(plugin, "resolve", resolve)
            monkeypatch.setattr(plugin.run_binding, "fence", fence)
            async with plugin.local_runtime(runtime):
                yield storage, claw
        finally:
            async with transaction(storage) as session:
                await session.execute(delete(Claw).where(Claw.id == claw_id))
                await session.execute(delete(WorkspaceRow).where(WorkspaceRow.id == workspace_id))
                await session.execute(delete(OrganizationRow).where(OrganizationRow.id == org_id))
            await storage.close()

    return connect


@pytest.fixture
def ctx():
    return cast(
        RunContext[AgentContext],
        SimpleNamespace(
            deps=SimpleNamespace(instance=SimpleNamespace(host_refs={"run_id": "run_test"})),
            tool_call_id=uuid4().hex,
        ),
    )


def assert_tool_budget(result):
    chars, _, _, _ = _scan_json(result, keep_bytes=0)
    assert chars <= tool_output.MAX_RESULT_CHARS < FINAL_TOOL_OUTPUT_HARD_CHARS


def test_unread_limits_preview_and_budget(tool_db, ctx):
    async def run():
        async with tool_db() as (storage, claw):
            for index in range(51):
                await inbox.deliver(
                    storage,
                    claw.workspace_id,
                    claw.id,
                    inbox.Offer(
                        "user",
                        "test",
                        str(index),
                        {},
                        "body",
                        '"' * 330,
                    ),
                )
            result = await plugin.claw_unread(ctx, limit=1)
            assert result["has_more"] is True
            (item,) = result["items"]
            assert set(item) == {"id", "kind", "preview", "created_at"}
            assert item["preview"] == '"' * 237 + "..."
            assert (await plugin.claw_unread(ctx))["has_more"]
            budgeted = await plugin.claw_unread(ctx, limit=50)
            assert 1 < len(budgeted["items"]) < 50
            assert budgeted["has_more"]
            assert_tool_budget(budgeted)

            for preview in budgeted["items"]:
                await plugin.claw_open(ctx, preview["id"])
            remaining = await plugin.claw_unread(ctx, limit=50)
            assert len(remaining["items"]) == 51 - len(budgeted["items"])
            assert remaining["has_more"] is False

    asyncio.run(run())


def test_open_retained_item_exact_pages_and_first_read_feedback(tool_db, ctx, monkeypatch):
    reactions = []

    async def react(_runtime, _workspace_id, _claw_id, source):
        reactions.append(source)

    async def run():
        async with tool_db() as (storage, claw):

            async def deliver(key, content, source):
                item = await inbox.deliver(
                    storage,
                    claw.workspace_id,
                    claw.id,
                    inbox.Offer(
                        "user",
                        "test",
                        key,
                        source,
                        content,
                        "Preview",
                    ),
                )
                assert item.item_id is not None
                return item.item_id

            source = {
                "platform": "lark",
                "connector_id": "connector_test",
                "topic_id": "topic_test",
                "reply_in_thread": True,
                "idempotency_key": "test-key",
            }
            item_id = await deliver("plain", "One page", source)
            assert await plugin.claw_open(ctx, item_id) == {
                "id": item_id,
                "kind": "user",
                "source": source,
                "content": "One page",
                "content_length": 8,
                "offset": 0,
                "truncated": False,
                "next_offset": None,
            }
            # Oversized source is reduced; routing keys and every body character remain.
            body = ('文🙂"\\\n' * 5500) + "end"
            large_source = {"previous_messages_snapshot": ["x" * 22000], **source}
            item_id = await deliver("connector_test:long", body, large_source)
            first = await plugin.claw_open(ctx, item_id)
            assert first is not None and first["offset"] == 0 and first["truncated"]
            assert 0 < len(first["content"]) < 12000
            assert first["source"] == {**source, "claw_source_truncated": True}
            pieces = []
            offset = 0
            page = first
            while True:
                assert_tool_budget(page)
                assert await _apply_result_policy(page, _UNMANAGED_OUTPUT_POLICY) == page
                assert page["content_length"] == len(body) and page["offset"] == offset
                pieces.append(page["content"])
                if not page["truncated"]:
                    assert page["next_offset"] is None
                    break
                offset += len(page["content"])
                assert page["next_offset"] == offset
                page = await plugin.claw_open(ctx, item_id, offset=offset, max_chars=16000)
                assert page is not None
            assert "".join(pieces) == body
            assert reactions == [large_source]
            assert await plugin.claw_open(ctx, item_id) == first
            past_end = await plugin.claw_open(ctx, item_id, offset=len(body) + 1)
            assert past_end is not None and past_end["content"] == ""
            assert not past_end["truncated"] and past_end["next_offset"] is None
            assert await plugin.claw_open(ctx, "missing") is None
            async with transaction(storage) as session:
                row = await session.get_one(InboxItem, item_id)
                row.read_at = datetime.now(UTC) - timedelta(days=8)
            assert await plugin.claw_open(ctx, item_id) is None

    monkeypatch.setattr(plugin.connectors, "read_feedback", react)
    asyncio.run(run())


def test_schedule_summary_filters_cursor_and_serialized_size(tool_db, ctx):
    async def run():
        async with tool_db() as (storage, claw):
            async with transaction(storage) as session:
                for index in range(15):
                    await schedules.create(
                        session,
                        claw,
                        schedules.ScheduleInput(
                            name=f"Schedule {index}",
                            prompt="short  words\n" + "a" * 4987,
                            rule=RULE,
                        ),
                    )
                literal = await schedules.create(
                    session,
                    claw,
                    schedules.ScheduleInput(
                        name="Name 50%_done\\now",
                        prompt="something",
                        rule=RULE,
                        target="fresh",
                    ),
                )
                literal_prompt = await schedules.create(
                    session,
                    claw,
                    schedules.ScheduleInput(
                        name="Another name",
                        prompt="50%_Done\\Now",
                        rule=RULE,
                        target="fresh",
                    ),
                )
                literal_prompt.enabled = False
                await schedules.create(
                    session,
                    claw,
                    schedules.ScheduleInput(
                        name="Name 50xyDone\\now",
                        prompt="decoy",
                        rule=RULE,
                        target="fresh",
                    ),
                )
            result = await plugin.claw_schedules(ctx, target="main", limit=50)
            assert len(result["items"]) == 15 and result["next_cursor"] is None
            assert_tool_budget(result)
            for item in result["items"]:
                assert "prompt" not in item and item["prompt_length"] == 5000
                assert len(item["prompt_preview"]) == 200
                assert item["prompt_preview"].startswith("short words ")
                assert item["prompt_preview"].endswith("...")

            filtered = await plugin.claw_schedules(
                ctx, target="fresh", query="50%_done\\NOW", limit=1
            )
            assert len(filtered["items"]) == 1
            cursor = filtered["next_cursor"]
            assert cursor
            next_page = await plugin.claw_schedules(
                ctx, target="fresh", query="50%_done\\NOW", cursor=cursor
            )
            assert len(next_page["items"]) == 1
            assert {item["id"] for item in filtered["items"] + next_page["items"]} == {
                literal.id,
                literal_prompt.id,
            }
            assert next_page["next_cursor"] is None
            disabled = await plugin.claw_schedules(ctx, target="fresh", enabled=False)
            assert [item["id"] for item in disabled["items"]] == [literal_prompt.id]
            enabled = await plugin.claw_schedules(
                ctx, target="fresh", enabled=True, query="50%_done\\NOW"
            )
            assert [item["id"] for item in enabled["items"]] == [literal.id]
            for filters in ({"query": "different"}, {"query": "50%_done\\NOW", "enabled": True}):
                with pytest.raises(ModelRetry, match="Invalid collection cursor"):
                    await plugin.claw_schedules(ctx, target="fresh", cursor=cursor, **filters)

    asyncio.run(run())


def test_schedule_budget_cursor_uses_last_returned_row(tool_db, ctx):
    async def run():
        async with tool_db() as (storage, claw):
            async with transaction(storage) as session:
                for index in range(45):
                    await schedules.create(
                        session,
                        claw,
                        schedules.ScheduleInput(
                            name=f"{index:02d}" + '"' * 126,
                            prompt='漢\\"' * 1800,
                            rule=RULE,
                        ),
                    )
            async with short_session(storage) as session:
                rows, cursor = await schedules.list_schedules(session, claw, None, 50, enabled=True)
                assert cursor is None  # SQL fit the row limit; the tool still needs a continuation.
                expected = [row.id for row in rows]
            seen = []
            while True:
                page = await plugin.claw_schedules(ctx, cursor=cursor, enabled=True, limit=50)
                assert 1 <= len(page["items"]) < 45
                assert_tool_budget(page)
                seen.extend(row["id"] for row in page["items"])
                cursor = page["next_cursor"]
                if cursor is None:
                    break
            assert seen == expected

    asyncio.run(run())


def test_create_get_update_enable_and_validate_prompt_edits(tool_db, ctx, monkeypatch):
    captured = []
    monkeypatch.setattr(
        plugin, "require_captured_authority", lambda run, actor: captured.append((run.id, actor))
    )

    async def run():
        async with tool_db():
            body = "Find original here\n" + ('文🙂"\\\n' * 5000)
            summary = await plugin.claw_schedule(ctx, "Daily", body, RULE, lateness_seconds=720)
            assert "prompt" not in summary and summary["prompt_length"] == len(body)
            assert summary["enabled"] and summary["target"] == "main"
            assert summary["id"] == plugin.call_key(ctx)[:64]
            assert (
                await plugin.claw_schedule(ctx, "Daily", body, RULE, lateness_seconds=720)
                == summary
            )
            sid = summary["id"]
            chunks, offset = [], 0
            while True:
                page = await plugin.claw_schedule_get(
                    ctx, sid, prompt_offset=offset, prompt_max_chars=16000
                )
                assert_tool_budget(page)
                assert page["prompt_length"] == len(body) and page["prompt_offset"] == offset
                assert page["name"] == "Daily" and page["deleted_at"] is None
                chunks.append(page["prompt"])
                if not page["prompt_truncated"]:
                    assert page["next_prompt_offset"] is None
                    break
                offset += len(page["prompt"])
                assert 0 < len(page["prompt"]) < 16000 and page["next_prompt_offset"] == offset
            assert "".join(chunks) == body

            partial = await plugin.claw_schedule_update(ctx, sid, name="Renamed")
            assert partial == {**summary, "name": "Renamed"}
            assert not captured
            fresh = await plugin.claw_schedule_update(ctx, sid, target="fresh")
            assert captured == [("run_test", "actor_test")]
            assert fresh == {**partial, "target": "fresh"}
            replacement = await plugin.claw_schedule_update(ctx, sid, prompt="repeat repeat CHOOSE")
            assert replacement["prompt_preview"] == "repeat repeat CHOOSE"
            assert replacement["next_at"] == summary["next_at"]
            updated = await plugin.claw_schedule_update(
                ctx,
                sid,
                prompt_edits=[
                    plugin.PromptEdit(old="CHOOSE", new="first"),
                    plugin.PromptEdit(old="first", new="then"),
                    plugin.PromptEdit(old="repeat", new="again", replace_all=True),
                ],
            )
            assert updated["prompt_preview"] == "again again then"
            assert updated["name"] == "Renamed" and updated["lateness_seconds"] == 720
            assert "prompt" not in updated
            for fields, message in [
                ({}, "Provide at least one field to update"),
                ({"prompt_edits": []}, "at least one entry"),
                (
                    {"prompt": "all", "prompt_edits": [plugin.PromptEdit(old="then", new="no")]},
                    "not both",
                ),
                (
                    {
                        "prompt_edits": [
                            plugin.PromptEdit(old="then", new="ok"),
                            plugin.PromptEdit(old="absent", new="no"),
                        ]
                    },
                    "edit 2 has no match.*claw_schedule_get",
                ),
                (
                    {"prompt_edits": [plugin.PromptEdit(old="again", new="no")]},
                    "edit 1 has 2 matches.*replace_all=True",
                ),
                (
                    {"prompt_edits": [plugin.PromptEdit(old="again again then", new="")]},
                    "at least 1 character",
                ),
                (
                    {"prompt_edits": [plugin.PromptEdit(old="then", new="x" * 32000)]},
                    "at most 32000 characters",
                ),
            ]:
                with pytest.raises(ModelRetry, match=message):
                    await plugin.claw_schedule_update(ctx, sid, **fields)
            full = await plugin.claw_schedule_get(ctx, sid)
            assert full["prompt"] == "again again then" and not full["prompt_truncated"]
            assert full["next_prompt_offset"] is None and full["prompt_offset"] == 0
            paused = await plugin.claw_schedule_enabled(ctx, sid, False)
            assert paused == {**updated, "enabled": False}
            resumed = await plugin.claw_schedule_enabled(ctx, sid, True)
            assert resumed["enabled"] and "prompt" not in resumed

    asyncio.run(run())


def test_occurrence_pages_include_delivery_links_and_survive_deletion(tool_db, ctx):
    async def run():
        async with tool_db() as (storage, claw):
            summary = await plugin.claw_schedule(ctx, "Daily", "Run this", RULE)
            sid = summary["id"]
            triggered = await plugin.claw_schedule_trigger(ctx, sid)
            assert triggered["status"] == "unread"
            async with transaction(storage) as session:
                for index in (1, 2):
                    session.add(
                        Occurrence(
                            id=f"occ_{index}",
                            schedule_id=sid,
                            scheduled_at=datetime.now(UTC) - timedelta(days=index),
                            status="completed",
                        )
                    )
            await plugin.claw_schedule_delete(ctx, sid)
            page = await plugin.claw_schedule_occurrences(ctx, sid, limit=2)
            assert_tool_budget(page)
            assert [item["id"] for item in page["items"]] == [triggered["id"], "occ_1"]
            assert page["items"][0]["delivery_id"].startswith("dlv_")
            final = await plugin.claw_schedule_occurrences(ctx, sid, cursor=page["next_cursor"])
            assert [item["id"] for item in final["items"]] == ["occ_2"]
            assert final["next_cursor"] is None

    asyncio.run(run())


def test_prompt_edits_limit_growth_before_allocating():
    edit = plugin.PromptEdit(old="a", new="b" * 32_000, replace_all=True)
    with pytest.raises(ModelRetry, match="at most 32000 characters"):
        plugin.apply_prompt_edits("a" * 32_000, [edit])
    with pytest.raises(ModelRetry, match="intermediate prompt too far"):
        plugin.apply_prompt_edits("a" * 32_000, [edit, plugin.PromptEdit(old="b", new="c")])
    # A bounded intermediate may temporarily exceed the final storage limit.
    assert (
        plugin.apply_prompt_edits(
            "a" * 20_000,
            [
                plugin.PromptEdit(old="a", new="bb", replace_all=True),
                plugin.PromptEdit(old="bb", new="c", replace_all=True),
            ],
        )
        == "c" * 20_000
    )


def test_occurrence_budget_resumes_after_last_visible_row(tool_db, ctx):
    async def run():
        async with tool_db() as (storage, claw):
            sid = (await plugin.claw_schedule(ctx, "Daily", "Run", RULE))["id"]
            current = datetime.now(UTC)
            async with transaction(storage) as session:
                for index in range(30):
                    session.add(
                        Occurrence(
                            id=f"occ_{index}",
                            schedule_id=sid,
                            scheduled_at=current - timedelta(minutes=index),
                            status="failed",
                            error="\x01" * 128,
                        )
                    )
            first = await plugin.claw_schedule_occurrences(ctx, sid, limit=30)
            assert 1 <= len(first["items"]) < 30 and first["next_cursor"]
            second = await plugin.claw_schedule_occurrences(
                ctx, sid, limit=30, cursor=first["next_cursor"]
            )
            assert second["next_cursor"] is None
            for page in (first, second):
                assert_tool_budget(page)
            ids = [item["id"] for item in first["items"] + second["items"]]
            assert ids == [f"occ_{index}" for index in range(30)]

    asyncio.run(run())


@pytest.mark.parametrize("field, prefix", [("content", ""), ("prompt", "prompt_")])
def test_text_page_does_not_expose_bearer_credential_at_arbitrary_offset(field, prefix):
    text = "前文: Bearer synthetic-secret followed by ordinary text"
    offset = text.index("secret")
    page = tool_output.text_page({}, text, field, offset, 8, prefix=prefix)
    assert page[field] == "****** f"
    assert page[f"next_{prefix}offset"] == offset + 8
    assert page[f"{field}_length"] == len(text)


def test_oversized_lark_source_keeps_attachment_references_before_history():
    routing = {
        "platform": "lark",
        "chat_id": "chat_test",
        "message_id": "msg_test",
        "is_group": True,
    }
    attachment = [{"key": "img_test", "name": "image.png", "kind": "image"}]
    source = {**routing, "previous_messages_snapshot": ["x" * 11_345], "attachments": attachment}
    assert tool_output.inbox_source(source) == {
        **routing,
        "attachments": attachment,
        "claw_source_truncated": True,
    }
