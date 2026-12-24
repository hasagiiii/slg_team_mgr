"""Personal team slots, independent of the number of teams in a battle."""

TEAM_COUNT = 10
TEAM_KEYS = frozenset(str(i) for i in range(TEAM_COUNT))


def empty_teams(count=TEAM_COUNT):
    return [{'level': 1, 'members': []} for _ in range(count)]
