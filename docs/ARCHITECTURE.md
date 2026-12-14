# Architecture

The Next.js App Router serves an Arabic-first workspace with an English option. The home page and engineering tools work without a session. Browser storage holds language and intro preferences, with the language mirrored to PostgreSQL for signed-in engineers.

| Area | Implementation |
| --- | --- |
| Workspace | src/ui and src/app, with responsive navigation, Motion, Tailwind, and custom design tokens |
| Intro | A five-act timeline with a lazy React Three Fiber scene, an animated lightweight alternative, and a static reduced-motion path |
| Engineering | src/engineering, with deterministic unit-aware models shared by the browser and server. A Web Worker samples the wind curve |
| Grid | React Flow for editing and an explicit connected-component power balance. Project snapshots preserve designs |
| Research | Crossref metadata adapter, research history, notes, bookmarks, evidence comparison, Markdown export, and server-side streaming |
| Persistence | Prisma and PostgreSQL, with checked-in migrations for ownership, projects, revisions, runs, preferences, and conversations |
| Integration | Server modules for signed launch exchange, academic lookups, gateway admission, and queued widget publication |

## Engineering calculations

- **Solar** multiplies nominal DC capacity by equivalent sun hours, performance ratio, a user-entered orientation factor, and a linear cell-temperature correction relative to 25°C. The annual figure extrapolates the selected day. Keep temperature and orientation losses separate from the aggregate performance ratio. Shading, seasonal variation, inverter clipping and hourly effects are outside the model.
- **Wind** applies swept area and the cubic idealized aerodynamic relationship with a fixed power coefficient, a rated cap, and cut-in and cut-out rules. The plot is a calculated curve. Manufacturer validation and turbine siting are outside the model.
- **Storage** models nominal capacity, reserve, fixed efficiencies and constant charge or discharge power. Charge taper, chemistry, temperature, degradation, and instantaneous power constraints are outside the model.
- **Grid** balances generation and load per island with an energy bus. Imported grid power and battery discharge are positive. Exports and charging are negative. Animated connections illustrate topology. Voltage, reactive power, network losses, and line-by-line power flow are outside the model.
- **Thermal** implements one-dimensional steady-state Fourier conduction through a plane homogeneous wall, with a 400 W analytical reference case in the test suite.

These models provide educational estimates and support engineering investigation. They carry no design certification.

## Data provenance

The Atlas provides historical NASA POWER daily gridded data and PVGIS monthly modeled data. It records the provider, dataset label, query coordinates, request URL, retrieval time, units, and stale status alongside each result. The bounded in-process cache uses a one-hour fresh window and can serve a prior result for seven days if the provider fails. A server restart or a cold serverless instance starts with an empty cache. [NASA POWER Daily API](https://power.larc.nasa.gov/docs/services/api/temporal/daily/) · [PVGIS API](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/api-non-interactive-service_en)

Research references are retrieved and rechecked by DOI with Crossref. Comparison covers retrieved bibliographic fields and deposited abstracts where present. A DOI record verifies a bibliographic record, and the UI marks model responses as interpretation. Attachments are user-supplied evidence. The app retains their metadata when submitted to an authorized conversation, while file content is transient. [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/)

## Trust boundaries

- Browser writes require the configured origin. Project and research queries scope access to the server session. The database recomputes saved simulations.
- Signed launch assertions are short-lived, consumed atomically in PostgreSQL, and exchanged for independently expiring first-party session cookies. The application stores opaque session fingerprints and refreshes role and batch claims from each launch.
- The research gateway and widget integrations ship disabled. Each integration must be registered and configured with its own credential. Stream cancellation propagates upstream and supported document formats depend on effective capability discovery. AI output has no tools or administrative actions.
- Schedule and subject lookups are optional server calls bound to the authenticated identity. A consent-denied response ends the local session. Without a live revocation feed, the session otherwise expires after one hour.
- Private contracts and credentials belong outside source control. For registered environments, configure access logs and telemetry to omit query strings on launch boundaries. Configure an exact HTTPS application origin and a dedicated migration connection where applicable.
- The widget outbox validates its template, checks an internally approved scope, deduplicates payloads, and leases delivery with durable retry state. The internal operations endpoint requires its own authorization. Scheduling delivery and registering the widget are environment setup steps.
