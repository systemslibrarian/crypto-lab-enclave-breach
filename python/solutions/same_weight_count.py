def adversary(oracle) -> int:
    view = oracle.run({"e0": "5", "e1": "6"})
    return 1 if view["faultCount"] > 9 else 0
