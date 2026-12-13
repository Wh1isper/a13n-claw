"""Pack Claw tool responses before Harness applies its final JSON output ceiling."""

from collections.abc import Callable, Sequence
from typing import Any

from a13n_harness._json import _BEARER_VALUE, dump_json_text, redact_json

# Harness 0.60 counts compact JSON characters (Unicode is not ASCII-escaped).
# Leave headroom for differences in downstream rendering.
MAX_RESULT_CHARS = 16_000
_SOURCE_CHARS = 11_500  # Reserve at least 4,000 serialized characters for message content.
_PRIORITY_SOURCE_KEYS = (
    "platform",
    "connector_id",
    "event_id",
    "chat_id",
    "message_id",
    "thread_id",
    "topic_id",
    "reply_in_thread",
    "idempotency_key",
    "reply_to",
    "root_id",
    "sender_id",
    "sender",
    "is_group",
    "channel",
    "repo",
    "repository",
    "issue_number",
    "pull_number",
    "pr_number",
    "comment_id",
    "comment_kind",
    "notification_thread_id",
    "html_url",
    "subject_url",
    "run_id",
    "session_id",
    "schedule_id",
    "occurrence_id",
    "principal_id",
    "attachments",
)


def json_chars(value: Any) -> int:
    # Harness can expand short sensitive values to its redaction marker.
    return max(len(dump_json_text(value)), len(dump_json_text(redact_json(value))))


def preview(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 3] + "..."


def inbox_source(source: dict) -> dict:
    if json_chars(source) <= _SOURCE_CHARS:
        return source
    result: dict[str, Any] = {"claw_source_truncated": True}
    size = json_chars(result)
    for key in dict.fromkeys((*_PRIORITY_SOURCE_KEYS, *source)):
        if key not in source or key in result:
            continue
        extra = json_chars({key: source[key]}) - 1  # replace braces with a comma
        if size + extra <= _SOURCE_CHARS:
            result[key] = source[key]
            size += extra
    return result


def text_page(
    metadata: dict, text: str, field: str, offset: int, max_chars: int, *, prefix: str = ""
) -> dict:
    def page(chunk: str) -> dict:
        end = offset + len(chunk)
        truncated = end < len(text)
        return {
            **metadata,
            field: chunk,
            f"{field}_length": len(text),
            f"{prefix}offset": offset,
            f"{prefix}truncated": truncated,
            f"next_{prefix}offset": end if truncated else None,
        }

    # Mask before slicing so starting inside a credential cannot bypass Harness redaction.
    # Keep the original length and coordinates.
    text = _BEARER_VALUE.sub(lambda match: "*" * len(match[0]), text)
    chunk = text[offset : offset + max_chars]
    result = page(chunk)
    if json_chars(result) <= MAX_RESULT_CHARS:
        return result

    # Search by original characters; JSON escape sequences cannot split a page or alter offsets.
    low, high = 0, len(chunk) - 1
    while low < high:
        size = (low + high + 1) // 2
        if json_chars(page(chunk[:size])) <= MAX_RESULT_CHARS:
            low = size
        else:
            high = size - 1
    return page(chunk[:low])


def list_page(items: Sequence[dict], continuation: Callable[[int], dict]) -> dict:
    """Stop before the budget is exceeded and use the returned prefix for continuation."""
    size = 0
    count = 0
    for item in items:
        size += json_chars(item) + bool(count)  # comma between items
        if size + json_chars({"items": [], **continuation(count + 1)}) > MAX_RESULT_CHARS:
            break
        count += 1
    return {"items": list(items[:count]), **continuation(count)}
