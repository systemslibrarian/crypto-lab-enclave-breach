def adversary(oracle) -> int:
    view = oracle.run({"e0": "2", "e1": "3"})
    return 1 if 0x412 in view["faults"] else 0
