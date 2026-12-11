"""Public constructor and shared fixture adapter."""

from labkit.game import TraceGame, fixture_result, os_view


def create_game(mode="trace-leaky", random_bytes=None):
    """Create one fresh page-trace distinguishing game."""
    return TraceGame(mode) if random_bytes is None else TraceGame(mode, random_bytes)


__all__ = ["create_game", "fixture_result", "os_view"]
