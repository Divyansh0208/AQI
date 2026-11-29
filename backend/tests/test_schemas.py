import pytest
from pydantic import ValidationError

from app.schemas import LogIn, MemberIn, RecItem, RecPayload


def test_login_defaults():
    log = LogIn(action_key="mask", action_label="Wear N95")
    assert log.est_pm25_reduction_pct == 0
    assert log.est_co2_kg_saved == 0
    assert log.log_date is None


@pytest.mark.parametrize("field,value", [
    ("est_pm25_reduction_pct", -1),
    ("est_pm25_reduction_pct", 100.1),
    ("est_co2_kg_saved", -0.1),
    ("est_co2_kg_saved", 50.1),
    ("action_key", ""),
    ("action_key", "x" * 81),
    ("action_label", ""),
])
def test_login_rejects_out_of_range(field, value):
    data = {"action_key": "k", "action_label": "l", field: value}
    with pytest.raises(ValidationError):
        LogIn(**data)


def test_member_age_group_must_be_known():
    assert MemberIn(label="Gran", age_group="senior").age_group == "senior"
    with pytest.raises(ValidationError):
        MemberIn(label="X", age_group="teen")


def test_recitem_category_defaults_to_other_and_rejects_unknown():
    item = RecItem(key="k", action="a", health_impact="h", env_impact="e")
    assert item.category == "other"
    with pytest.raises(ValidationError):
        RecItem(key="k", action="a", category="sleep", health_impact="h", env_impact="e")


def test_recpayload_requires_summary_and_items():
    with pytest.raises(ValidationError):
        RecPayload(items=[])
