"""Retry card actions use the real Lark websocket frame response format."""

import asyncio
import base64
import json

import pytest
from lark_oapi.ws.pb.pbbp2_pb2 import Frame

from a13n_claw.service_app.feishu import LarkAdapter, LarkSettings
from a13n_claw.service_app.lark_retry import card_body


async def send_frame(frame_type, event_type, event, on_card):
    sent = []

    async def receive(_message):
        raise AssertionError("unexpected ordinary event admission")

    class Socket:
        async def send(self, value):
            sent.append(value)

    adapter = LarkAdapter(
        "connector",
        LarkSettings(
            app_id="app",
            bot_open_id="bot",
            senders=("user",),
            event_types=("im.message.receive_v1",),
        ),
        "secret",
        on_card=on_card,
    )
    frame = Frame(SeqID=1, LogID=2, service=1, method=1)
    frame.headers.add(key="type", value=frame_type)
    frame.payload = json.dumps(
        {"header": {"event_type": event_type, "app_id": "app"}, "event": event}
    ).encode()
    try:
        await adapter._receive_frame(frame.SerializeToString(), Socket(), receive)
    finally:
        await adapter.close()
    (raw_response,) = sent
    response = Frame()
    response.ParseFromString(raw_response)
    assert (response.SeqID, response.LogID, response.service, response.method) == (1, 2, 1, 1)
    headers = {item.key: item.value for item in response.headers}
    assert headers["type"] == frame_type
    return headers, json.loads(response.payload)


def card_event(action):
    return {
        "operator": {"open_id": "user"},
        "context": {"open_chat_id": "chat", "open_message_id": "message"},
        "action": action,
    }


@pytest.mark.parametrize(
    "frame_type,outcome,expected",
    [
        ("event", True, "success"),
        ("event", False, "warning"),
        ("event", None, "warning"),
        ("card", True, "success"),
    ],
    ids=["event-admitted", "event-rejected", "event-timeout", "legacy-card"],
)
def test_card_action_frame_acknowledges_only_confirmed_submission(frame_type, outcome, expected):
    calls = []

    async def on_card(*fields):
        calls.append(fields)
        if outcome is None:
            await asyncio.Event().wait()
        return outcome

    headers, envelope = asyncio.run(
        send_frame(
            frame_type,
            "card.action.trigger",
            card_event({"value": {"card_id": "card", "token": "token"}}),
            on_card,
        )
    )
    assert calls == [("card", "token", "user", "chat", "message")]
    assert envelope["code"] == 200
    callback_data = json.loads(base64.b64decode(envelope["data"], validate=True))
    assert callback_data["toast"]["type"] == expected
    assert int(headers["biz_rt"]) >= 0


@pytest.mark.parametrize("action", [{}, {"value": None}, {"value": "unexpected"}])
def test_card_action_requires_object_value(action):
    async def on_card(*_fields):
        pytest.fail("malformed card action must not attempt retry admission")

    _, envelope = asyncio.run(
        send_frame("event", "card.action.trigger", card_event(action), on_card)
    )
    assert envelope["code"] == 200
    callback_data = json.loads(base64.b64decode(envelope["data"], validate=True))
    assert callback_data["toast"]["type"] == "warning"


def test_unsubscribed_event_acknowledges_without_callback_data():
    async def on_card(*_fields):
        pytest.fail("ordinary events must not invoke the card handler")

    headers, envelope = asyncio.run(send_frame("event", "im.chat.member.bot.added_v1", {}, on_card))
    assert envelope == {"code": 200}
    assert int(headers["biz_rt"]) >= 0


def test_submitted_card_removes_retry_token():
    before = card_body("https://example.test/run", "card", "secret")
    after = card_body("https://example.test/run", "card", "secret", submitted=True)
    assert '"token": "secret"' in json.dumps(before)
    assert "secret" not in json.dumps(after)
    assert "Retry submitted" in json.dumps(after)
    unknown = card_body("https://example.test/run", "card", "secret", failure_code="private_code")
    assert "private_code" not in json.dumps(unknown)
    assert "The Main Run failed" in json.dumps(unknown)


def test_model_recovery_exhausted_card_shows_safe_failure_reason():
    body = card_body(
        "https://example.test/run", "card", "secret", failure_code="model_recovery_exhausted"
    )
    reason = body["elements"][0]["text"]["content"]
    assert reason.startswith("The model provider failed repeatedly.")
    assert "model_recovery_exhausted" not in json.dumps(body)
