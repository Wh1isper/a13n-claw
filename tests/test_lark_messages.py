"""Lark message intake applies independent sender, group, and mention rules."""

import pytest

from a13n_claw.service_app.connectors import allows_lark
from a13n_claw.service_app.feishu import InboundMessage, LarkSettings, unmentioned_group_allowed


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


@pytest.mark.parametrize("groups", [("oc_group",), ("*",)])
def test_lark_unmentioned_wildcard_stays_within_the_group_and_sender_allowlists(groups):
    settings = LarkSettings(
        app_id="app",
        bot_open_id="ou_bot",
        senders=("ou_member",),
        groups=groups,
        unmentioned_groups=("*",),
    )
    assert allows_lark(settings, message(mentioned=False))
    assert allows_lark(settings, message(chat="oc_unlisted", mentioned=False)) == (groups == ("*",))
    for chat in ("*", ""):
        assert not unmentioned_group_allowed(settings, chat)
        assert not allows_lark(settings, message(chat=chat, mentioned=False))
    assert not allows_lark(settings, message(sender="ou_other", mentioned=False))
    assert not allows_lark(
        settings.model_copy(update={"senders": ("*",)}), message(sender="ou_bot", mentioned=False)
    )
    assert not allows_lark(
        settings.model_copy(update={"direct_messages": False}),
        message(group=False, mentioned=False),
    )


def test_lark_groups_require_a_mention_by_default():
    settings = LarkSettings(app_id="app", bot_open_id="ou_bot", senders=("*",), groups=("*",))
    assert settings.unmentioned_groups == ()
    assert allows_lark(settings, message())
    assert not allows_lark(settings, message(mentioned=False))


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
