# Network lifecycle decision lab

All dates, release labels and verification fields are invented. The script reads
a JSON example on your machine. It runs no network or device commands.

Download both files into one directory. With Node.js 18 or later, open a
terminal in that directory and run:

```sh
node lifecycle.mjs
```

A should report **READY FOR PILOT REVIEW** with 272 days remaining. B should
report **HOLD** with 120 days remaining because its lead time plus buffer is
140 days, the rehearsal does not start from the actual running release, and
entitlement and restore evidence are unresolved.

Copy `estate.json` to `my-estate.json`. Advance `planDate` to `2030-06-01`
and run the script against your copy:

```sh
node lifecycle.mjs my-estate.json
```

Explain why B is beyond its selected support milestone and why A now needs a
schedule or exception decision. Move the date back. In the invented B case,
record a supplied rehearsal that starts at LAB-B1, confirm entitlement and
restore evidence, and rerun. B still needs a schedule or exception decision
because of its support deadline. Values in this fixture represent evidence
supplied by operators. A script result cannot establish release compatibility,
entitlement, actual support eligibility or authorisation for production change.
