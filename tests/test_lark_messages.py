"""Lark message intake applies independent sender, group, and mention rules."""

import pytest

from a13n_claw.service_app.connectors import allows_lark
from a13n_claw.service_app.feishu import InboundMessage, LarkSettings


def message(*, sender="ou_member", chat="oc_group", group=True, mentioned=True):
    return InboundMessage(
        platform="lark",
        connection="connector",
        event_id="event",
        message_id="message",
        chat_id=chat,
        topic_id=None,
        sender_id=sender,
        reply_to=None,
        is_group=group,
        mentioned=mentioned,
        text="hello",
        attachments=(),
        unavailable=(),
    )


@pytest.mark.parametrize("group", [False, True], ids=["direct", "mentioned-group"])
def test_lark_sender_wildcard_allows_users_but_not_the_bot(group):
    settings = LarkSettings(
        app_id="app", bot_open_id="ou_bot", senders=("*",), groups=("oc_group",)
    )
    assert allows_lark(settings, message(group=group, mentioned=group))
    assert not allows_lark(settings, message(sender="ou_bot", group=group, mentioned=group))
    assert not allows_lark(settings, message(sender="", group=group, mentioned=group))
    assert not allows_lark(settings.model_copy(update={"event_types": ()}), message(group=group))
    assert not allows_lark(
        settings.model_copy(update={"direct_messages": False}), message(group=False)
    )


def test_lark_group_wildcard_preserves_explicit_mention_exemptions():
    settings = LarkSettings(
        app_id="app",
        bot_open_id="ou_bot",
        senders=("ou_member",),
        groups=("*",),
        unmentioned_groups=("*", "oc_exempt"),
    )
    assert allows_lark(settings, message(chat="oc_unlisted"))
    assert not allows_lark(settings, message(chat="oc_unlisted", mentioned=False))
    assert allows_lark(settings, message(chat="oc_exempt", mentioned=False))
    assert not allows_lark(settings, message(chat="*", mentioned=False))
    assert not allows_lark(settings, message(sender="ou_other", chat="oc_unlisted"))


def test_lark_explicit_allowlists_still_require_both_sender_and_group():
    settings = LarkSettings(
        app_id="app",
        bot_open_id="ou_bot",
        senders=("ou_member",),
        groups=("oc_group", "oc_exempt"),
        unmentioned_groups=("oc_exempt", "oc_unlisted"),
    )
    assert allows_lark(settings, message(group=False, mentioned=False))
    assert allows_lark(settings, message())
    assert not allows_lark(settings, message(sender="ou_other"))
    assert not allows_lark(settings, message(mentioned=False))
    assert allows_lark(settings, message(chat="oc_exempt", mentioned=False))
    assert not allows_lark(settings, message(chat="oc_unlisted"))
    assert not allows_lark(settings, message(chat="oc_unlisted", mentioned=False))
