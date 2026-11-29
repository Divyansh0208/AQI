from datetime import date, timedelta

from app.services.streaks import compute_streaks

TODAY = date(2026, 11, 29)


def days_ago(*offsets):
    return [TODAY - timedelta(days=n) for n in offsets]


def test_empty_returns_zeros():
    assert compute_streaks([], TODAY) == (0, 0)


def test_today_logged_counts_in_current_streak():
    assert compute_streaks(days_ago(0, 1, 2), TODAY) == (3, 3)


def test_streak_alive_if_only_yesterday_logged():
    assert compute_streaks(days_ago(1, 2), TODAY) == (2, 2)


def test_streak_broken_after_two_missed_days():
    current, longest = compute_streaks(days_ago(2, 3, 4), TODAY)
    assert current == 0
    assert longest == 3


def test_longest_tracks_older_run():
    current, longest = compute_streaks(days_ago(0, 10, 11, 12, 13), TODAY)
    assert current == 1
    assert longest == 4


def test_duplicate_dates_count_once():
    assert compute_streaks(days_ago(0, 0, 0, 1), TODAY) == (2, 2)


def test_unsorted_input_is_handled():
    assert compute_streaks(days_ago(2, 0, 1), TODAY) == (3, 3)
