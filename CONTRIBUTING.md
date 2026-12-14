# Contributing

1. Branch from the intended base, keep changes related to one milestone, and preserve unrelated work.
2. Install the pinned dependencies with npm ci. Use a dedicated development database for storage changes.
3. Run the type checker, unit tests, browser tests, and production build. Report which browser or device and which external providers were exercised.
4. For engineering changes, document the equation, dimensions, assumptions, and at least one known-value or boundary case.
5. For interface changes, check Arabic RTL, English LTR, keyboard operation, reduced motion, and 360, 390, and 430 px widths.
6. Open a draft pull request with the observed results and any blocked integration checks. Keep private contracts, credentials, screenshots with private user data, and database exports outside Git.

See the [architecture and model limitations](docs/ARCHITECTURE.md).
