from datetime import date, timedelta

def compute_streaks(dates: list[date], today: date) -> tuple[int, int]:
    """Return (current, longest). Current stays alive if today is not logged yet but yesterday was."""
    days = sorted(set(dates))
    if not days:
        return 0, 0
    longest = run = 1
    for a, b in zip(days, days[1:]):
        run = run + 1 if (b - a).days == 1 else 1
        longest = max(longest, run)
    s = set(days)
    cur_day = today if today in s else today - timedelta(days=1)
    current = 0
    while cur_day in s:
        current += 1
        cur_day -= timedelta(days=1)
    return current, longest
