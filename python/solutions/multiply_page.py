def adversary(oracle) -> int:
    # Exponent 2 is binary 10 and exponent 3 is binary 11.
    # After the leading 1 bit, the enclave squares for every bit and
    # also multiplies for every 1 bit. multiply() is on page 0x412.
    view = oracle.run({"e0": "2", "e1": "3"})
    # Only exponent 3 makes a fault on the multiply page.
    return 1 if 0x412 in view["faults"] else 0
