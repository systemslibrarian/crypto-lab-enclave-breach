def adversary(oracle) -> int:
    # 5 is binary 101 and 6 is binary 110: the same length and two 1 bits each.
    # Both give 9 faults, so this test can only guess.
    view = oracle.run({"e0": "5", "e1": "6"})
    return 1 if view["faultCount"] > 9 else 0
