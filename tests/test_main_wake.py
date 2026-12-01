"""Main wakes yield only to native work Service can start automatically."""

import asyncio
from types import SimpleNamespace

import pytest

from a13n_claw.service_app import main_thread


@pytest.mark.parametrize("auto_startable", [True, False])
def test_wake_prioritizes_only_auto_startable_native_entries(monkeypatch, auto_startable):
    class ReachedAdmission(Exception):
        pass

    class Session:
        def __init__(self):
            self.values = iter(("ready", "unread-item"))

        async def scalar(self, _query):
            return next(self.values)

        async def get_one(self, *_args):
            raise ReachedAdmission

    thread = SimpleNamespace(id="thread", current_run_id=None, last_run_id=None, created_at=None)
    claw = SimpleNamespace(
        id="claw", workspace_id="ws", environment_id="env", main_thread_id="thread"
    )
    linked = []

    async def get_thread(*_args, **_kwargs):
        return thread

    async def pending(_session, _thread_id, *, limit, auto_start=False):
        assert limit == 1
        # Realtime child/tool notices are pending but Service excludes them from auto-start.
        return [object()] if auto_startable or not auto_start else []

    async def link(_session, _claw, delivery_id, run_id):
        linked.append((delivery_id, run_id))

    monkeypatch.setattr(main_thread, "get_thread", get_thread)
    monkeypatch.setattr(main_thread, "eligible", lambda *_args: True)
    monkeypatch.setattr(main_thread, "paused", lambda *_args: False)
    monkeypatch.setattr(main_thread, "pending_entries", pending)
    monkeypatch.setattr(main_thread, "link_delivery", link)

    async def run():
        await main_thread._wake(
            Session(), None, claw, None, "delivery", completed_run_id=None, unread_only=False
        )

    if auto_startable:
        asyncio.run(run())
        assert linked == [("delivery", None)]
    else:
        with pytest.raises(ReachedAdmission):
            asyncio.run(run())
        assert linked == []
