import pytest

from app.services.openmeteo import us_category


@pytest.mark.parametrize("aqi,expected", [
    (None, "Unknown"), (0, "Good"), (50, "Good"), (51, "Moderate"), (100, "Moderate"),
    (101, "Unhealthy for Sensitive Groups"), (150, "Unhealthy for Sensitive Groups"),
    (151, "Unhealthy"), (200, "Unhealthy"), (201, "Very Unhealthy"),
    (300, "Very Unhealthy"), (301, "Hazardous"),
])
def test_us_category_boundaries(aqi, expected):
    assert us_category(aqi) == expected
