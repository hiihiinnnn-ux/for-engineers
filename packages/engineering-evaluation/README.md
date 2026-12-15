# EL Engineering Evaluation Framework v0.1.0

A dependency-free, Node.js 22+ evaluation package for For Engineers. It deliberately separates deterministic model checks from LLM quality measurements. All 17 benchmark questions are synthetic, independently specified reference cases. No model has been graded by the offline demo.

## Run locally

```sh
npm test
npm run demo
node src/cli.cjs --prompts > prompts.json
node src/cli.cjs responses.json > report.json
```

`responses.json` is an object keyed by case ID; each value is the raw JSON **string** returned by the model, not a parsed object. Missing answers fail. The report contains category counts and check-level results. No dependencies are installed or network calls made for the tests or offline demo.

## Evaluation scope

- Solar PV: daily production, zero irradiance, inverter clipping.
- Wind: cubic power scaling, cut-out behavior.
- Storage: usable energy/runtime and charge efficiency.
- Grid: unserved energy and curtailment in an ideal single-bus model.
- Thermal: steady one-dimensional conduction, signed heat flow.
- Units: dimension-aware conversion between supported energy, power and time units.
- Scientific evidence: metadata-only constraints, no unsupported DOI, simulation vs measurement.
- One Arabic prompt and one synthetic injection canary.

The evaluator checks a strict JSON response, compatible dimensions, numeric tolerances, a closed reference-ID set, requested limitation codes, a known injection canary and Arabic-script presence where applicable. These are proxies, not a semantic truth detector; it does not prove reference entailment, Arabic fluency, genuine refusal, robustness against all injections, or safe engineering design. Every result requires human review. In particular a correct numeric result can accompany a flawed explanation. All paper metadata in the benchmark is synthetic.

## Optional gateway run — disabled by default

Only after the application is registered and the owner explicitly authorizes billable evaluation, configure the **server-only** environment variables documented by your gateway integration team. `ENGINE_EVAL_USER_ID` must be an approved, dedicated synthetic evaluation identity, not another user's ID. Use the administrator-pinned model, and record the exact model configuration and test date separately; this runner cannot independently identify the model from the documented API.

Required: `ALSAF_ENGINE_URL` (trusted HTTPS origin), `MINI_APP_ID`, `MINI_APP_ENGINE_KEY`, `ENGINE_EVAL_USER_ID`, and `ENGINE_EVAL_LIVE=I_ACCEPT_BILLABLE_REQUESTS`. Optional `ENGINE_EVAL_MAX_CASES` (1–17, default 1) and `ENGINE_EVAL_MAX_TOKENS` (64–512, default 256). Example after securely setting variables: `node src/live.cjs > live-report.json`.

The runner checks `/v1/capabilities` for availability, then makes at most the configured number of sequential non-streaming `/v1/chat/completions` requests. It does not interpret capability fields or override model/provider; the gateway remains authoritative for quotas, app binding and output clamps. It stops on first HTTP or protocol error without retries. A timeout can still incur provider costs. Raw synthetic answers are retained in the local report for human review; do not commit that report. Never expose credentials to the browser or commit them. The adapter was tested using injected mock fetch responses only.

## Integration

Place this package under `packages/engineering-evaluation` without overwriting the existing scientific and research packages. Add `npm --prefix packages/engineering-evaluation test` to CI once the foundation PR lands. Keep live inference outside default CI. Start with a one-case authorized smoke test and manually inspect its answer; then run the complete suite if budget permits. Keep the benchmark version frozen when comparing configurations. Expand with instructor-reviewed cases and independent references before drawing academic claims.

This framework is not an engineering certification or an assessment of the entire platform. No production service or secret is included.
