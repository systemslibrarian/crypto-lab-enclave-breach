def adversary(oracle) -> int:
    """Return 0 if e0 ran or 1 if e1 ran."""
    view = oracle.run({"e0": "1", "e1": "2"})
    # TODO: inspect only this operating-system view and replace the placeholder.
    _ = view
    return 0
