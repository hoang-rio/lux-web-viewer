"""Constants shared across the trigger engine."""

from typing import Optional

VALID_FIELDS = {"soc", "p_pv", "p_discharge", "p_charge", "fac", "p_eps", "p_to_grid", "p_to_user", "v_bat"}
VALID_OPERATORS = {">", "<", ">=", "<=", "==", "!="}
VALID_ACTION_TYPES = {"tuya_on", "tuya_off", "tuya_toggle", "tuya_set", "notification", "play_audio"}
TUYA_ACTION_TYPES = {"tuya_on", "tuya_off", "tuya_toggle", "tuya_set"}
DEFAULT_FAILURE_ACTION_TYPE = "do_nothing"
FAILURE_ACTION_TYPES = {DEFAULT_FAILURE_ACTION_TYPE, "notification", "retry"}
DEFAULT_RETRY_COUNT = 3
MAX_RETRY_COUNT = 10


def normalize_execute_failed(config) -> dict:
    """Normalize a failure action config.

    Missing, invalid, and legacy empty-notification configs are migrated to the
    ``do_nothing`` default so editing an old trigger no longer persists an
    empty notification action.
    """
    if not isinstance(config, dict):
        return {"action_type": DEFAULT_FAILURE_ACTION_TYPE}

    action_type = config.get("action_type")
    if action_type not in FAILURE_ACTION_TYPES:
        return {"action_type": DEFAULT_FAILURE_ACTION_TYPE}
    if action_type == "notification" and not (
        config.get("notification_title") or config.get("notification_body")
    ):
        return {"action_type": DEFAULT_FAILURE_ACTION_TYPE}

    normalized = dict(config)
    normalized["action_type"] = action_type
    if action_type == "retry":
        try:
            count = int(config.get("retry_count"))
        except (TypeError, ValueError):
            count = DEFAULT_RETRY_COUNT
        normalized["retry_count"] = max(1, min(MAX_RETRY_COUNT, count))
    return normalized


def validate_execute_failed(config) -> Optional[str]:
    """Return a validation error code for an unsaveable failure config.

    A missing/null config is valid and means ``do_nothing``. Real actions must
    have content (notification) or an in-range integer retry count.
    """
    if not isinstance(config, dict):
        return None
    action_type = config.get("action_type")
    if action_type not in FAILURE_ACTION_TYPES:
        return "invalid_type"
    if action_type == "notification":
        title = str(config.get("notification_title") or "").strip()
        body = str(config.get("notification_body") or "").strip()
        if not title and not body:
            return "notification_empty"
        return None
    if action_type == "retry":
        raw = config.get("retry_count")
        if isinstance(raw, bool) or (isinstance(raw, float) and not raw.is_integer()):
            return "retry_count_invalid"
        try:
            count = int(raw)
        except (TypeError, ValueError):
            return "retry_count_invalid"
        if not 1 <= count <= MAX_RETRY_COUNT:
            return "retry_count_invalid"
    return None
