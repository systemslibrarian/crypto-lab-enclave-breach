def adversary(oracle) -> int:
    # Two exponents as decimal text, below 2^64.
    view = oracle.run({"e0": "1", "e1": "2"})
    # The enclave ran e0 (hidden bit 0) or e1 (bit 1).
    # view holds what the operating system saw:
    # view["faults"]: the fault page numbers, or
    # view["faultCount"]: their number (count game).
    # TODO: return 0 if you think e0 ran, 1 if e1 ran.
    return 0
