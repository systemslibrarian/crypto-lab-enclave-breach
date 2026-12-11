def adversary(oracle) -> int:
    view = oracle.run({"e0": "2", "e1": "3"})
    return 1 if view["faultCount"] > 5 else 0
