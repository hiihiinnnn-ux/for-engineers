# Research Intelligence v0.1.0

Independent TypeScript package for For Engineers — Engineer's Research Studio (ابحث يا مهندسنا). No runtime dependencies, no credentials, no live inference. Intended for authenticated server-side integration. Public-facing documentation is host-neutral.

## Run

Node.js 22+ and TypeScript 5.8.3. In this directory run `npm install` (or use the parent workspace's pinned TypeScript), then `npm test`.

## API

- `CrossrefProvider.search(query, limit)` returns bounded, normalized, deduplicated bibliographic metadata from the fixed Crossref endpoint. Optional contact email for the polite pool. No abstracts or full text are fetched. Cache results and apply user rate limits in the host application; respect `Retry-After`. Fetches have an 8-second deadline and a 1 MB decoded body limit.
- `lookup(doi)` checks that Crossref returns the same DOI. A missing Crossref record is not proof that a DOI is invalid (other registries exist). DOI syntax validation is intentionally conservative.
- `gridEvidence(simulateMicrogrid(...))` accepts a result from the scientific engine v0.2.0, validates energy accounting and supplies a compact versioned summary with units and model limitations. Pass only a server-owned, authorized/recomputed simulation, not a client-asserted summary. Balance checks are not independent validation of the model.
- `prepareResearchTurn` produces a normal user message plus source IDs and display links, compatible with the existing server gateway. Keep selected papers and documents server-owned and authorized. User-provided excerpts remain untrusted. Explicitly select sources and excerpts if the context budget is exceeded. Also enforce the gateway's effective message and request limits (character count is not token count).
- `auditCitations` checks bracketed IDs such as `[S1]` and `[D1]` against the turn's allowed IDs. This is a format/identity check, not a semantic entailment or fact check. Render raw model links as untrusted text; use server-returned references for trusted bibliography. Never render generated HTML directly. A recognized ID does not prove a claim is supported.

```ts
const papers = await new CrossrefProvider().search('photovoltaic battery microgrid', 4);
const evidence = gridEvidence(serverAuthorizedSimulationResult);
const turn = prepareResearchTurn({
  question: 'فسر نتائج المحاكاة وحدد حدودها', papers,
  simulation: evidence, language: 'ar',
});
// Call the application's existing authenticated server gateway with turn.message.
// Derive the user ID from the session and use the assigned app credential.
// Persist per-turn reference IDs; audit the completed answer against these IDs.
const ids = [...turn.references.map(r => r.id), ...turn.documentIds];
const audit = auditCitations(completedAnswer, ids);
```

## Integration boundaries

Use server-only search and authenticated endpoints, per-user ownership and quotas, same-origin CSRF protection on writes, server-side secrets and explicit user consent for external research queries. Do not forward personal identifiers or private project contents as scholarly search queries by default. The existing gateway adapter owns streaming, cancellation, capabilities, request limits, provider choice and spending. Do not send unsupported system/model/provider/tools fields. Keep full research histories and paper uploads in the application's authorized data layer. Do not claim a paper was read based only on title or DOI. Prompt instructions are best-effort, not a security boundary. This package cannot execute tools or privileged actions from generated text. OpenAlex, full-text retrieval, PDF parsing, semantic citation verification, live provider and UI tests remain future integration work.

Reference: https://www.crossref.org/documentation/retrieve-metadata/rest-api/ and https://www.crossref.org/documentation/retrieve-metadata/rest-api/tips-for-using-the-crossref-rest-api/.
