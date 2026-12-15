# Architecture

The Next.js App Router serves a portrait-first Arabic workspace with an English option. Phones and portrait tablets use bottom navigation, a destination sheet and swipeable lab discovery. Desktop adds space around the same workflows. The home page and engineering tools work without a session. Browser storage holds language and intro preferences, with the language mirrored to PostgreSQL for signed-in engineers.

| Area | Implementation |
| --- | --- |
| Workspace | src/ui and src/app, with responsive navigation, Motion, Tailwind, and custom design tokens |
| Intro | Five portrait-framed acts with a procedural React Three Fiber fly-through, animated 2D fallback, and a reduced-motion path |
| Engineering | packages/scientific-engine holds the models. src/engineering validates application inputs and adapts the shared engine for browser and server callers. A Web Worker samples the wind curve |
| Grid | React Flow edits the topology. The workspace computes an instantaneous balance and offers a separate single-bus dispatch study. Project snapshots preserve designs |
| Research | packages/research-intelligence supplies Crossref metadata, bounded turn preparation, conservation checks, and citation identifier auditing. The application keeps research history, notes, bookmarks, comparison, Markdown export, and server-side streaming |
| Engineering QA | packages/engineering-evaluation scores structured answers against synthetic cases. The fixture-only demo has no gateway requirement |
| Persistence | Prisma and PostgreSQL, with checked-in migrations for ownership, projects, revisions, runs, preferences, and conversations |
| Integration | Server modules for signed launch exchange, academic lookups, gateway admission, and queued widget publication |

## Engineering calculations

- **Solar** multiplies nominal DC capacity by equivalent sun hours, performance ratio, a user-entered orientation factor, and a linear cell-temperature correction relative to 25°C. The annual figure extrapolates the selected day. A separate one-hour study estimates inverter clipping and AC energy at 96% inverter efficiency. Keep temperature and orientation losses separate from the aggregate performance ratio. The daily estimate omits clipping, shading, seasonal variation and hourly effects.
- **Wind** applies swept area and the cubic idealized aerodynamic relationship with a fixed power coefficient, a rated cap, and cut-in and cut-out rules. The plot is a calculated curve. Manufacturer validation and turbine siting are outside the model.
- **Storage** models nominal capacity, reserve, fixed efficiencies and constant charge or discharge power. Charge taper, chemistry, temperature, degradation, and instantaneous power constraints are outside the model.
- **Grid** balances generation and load per island with an energy bus. Imported grid power and battery discharge are positive. Exports and charging are negative. Animated connections illustrate topology. The separate dispatch study requires one ideal AC bus and applies renewables, storage and grid in that order. The app assumes a fixed 20% storage reserve and fixed 90% charge and discharge efficiencies. Dispatch omits grid charging and export. Voltage, reactive power, network losses, and line-by-line power flow are outside these models.
- **Thermal** implements one-dimensional steady-state Fourier conduction through a plane wall. The base case transfers 400 W. The layered study adds resistances in series and shows the interface temperature and resulting heat flow.

These models provide educational estimates and support engineering investigation. They carry no design certification.

## Data provenance

The Atlas provides historical NASA POWER daily gridded data and PVGIS monthly modeled data. It records the provider, dataset label, query coordinates, request URL, retrieval time, units, and stale status alongside each result. The bounded in-process cache uses a one-hour fresh window and can serve a prior result for seven days if the provider fails. A server restart or a cold serverless instance starts with an empty cache. [NASA POWER Daily API](https://power.larc.nasa.gov/docs/services/api/temporal/daily/) · [PVGIS API](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/api-non-interactive-service_en)

Research references are retrieved and rechecked by DOI with Crossref. Comparison covers bibliographic fields and deposited abstracts where present. Research turns use bibliographic fields from references bookmarked in the authenticated conversation. The server recomputes grid dispatch evidence from validated scenario inputs and checks conservation before sending it. Responses label interpretation separately. Citation auditing checks supplied identifiers. The reader still needs to verify that each reference supports the claim. Attachments are user-supplied evidence. The app retains their metadata when submitted to an authorized conversation, while file content is transient. [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/)

## Trust boundaries

- Browser writes require the configured origin. Project and research queries scope access to the server session. The database recomputes saved simulations.
- Signed launch assertions are short-lived, consumed atomically in PostgreSQL, and exchanged for independently expiring first-party session cookies. The application stores opaque session fingerprints and refreshes role and batch claims from each launch.
- The research gateway requires a registered application and its own credential. Stream cancellation propagates upstream and supported document formats depend on effective capability discovery. AI output has no tools or administrative actions.
- Schedule and subject lookups are optional server calls bound to the authenticated identity. A consent-denied response ends the local session. Without a live revocation feed, the session otherwise expires after one hour.
- Private contracts and credentials belong outside source control. For registered environments, configure access logs and telemetry to omit query strings on launch boundaries. Configure an exact HTTPS application origin and a dedicated migration connection where applicable.

- Widget publishing uses the dedicated server-side `ALSAF_WIDGET_KEY`, existing `MINI_APP_ID` and `HOST_API_URL`. Only verified Alsaf administrator sessions may queue and flush global, non-personal widgets through same-origin POST requests. Batch publishing and unattended job access are not exposed. The durable outbox preserves validation, deduplication, leasing and bounded retry behavior. No additional widget configuration or job credential is required.

Research chat supports general educational explanations and related study questions without requiring bookmarked sources. For specific scholarly findings, measurements or claims about supplied evidence, it distinguishes verified evidence from general knowledge and does not invent references. No external web-search capability is implied.

The service publishes a fixed, non-personal global discovery widget from its own server on authenticated workspace opening. The caller supplies no widget fields or scope. The same-origin endpoint only queues the fixed template and flushes that single outbox key; durable deduplication and retry rules remain in force. Arbitrary widget publishing remains restricted to verified global administrators. Actual visibility depends on the host accepting the widget credential and global scope.
