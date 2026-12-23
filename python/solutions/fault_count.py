def adversary(oracle) -> int:
    # Exponent 2 (binary 10) gives 5 faults. Exponent 3 (binary 11) gives 7:
    # its extra 1 bit adds one move to the loop page and one to the multiply page.
    view = oracle.run({"e0": "2", "e1": "3"})
    return 1 if view["faultCount"] > 5 else 0
