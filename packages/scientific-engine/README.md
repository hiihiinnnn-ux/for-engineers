# EL Scientific Engine — 0.2.0

Dependency-free deterministic TypeScript models for For Engineers. Educational research and simulation, not certified engineering design. No AI, API credentials, host-specific contracts or network access required.

## Build and test

From this directory, run `npm install` (or use workspace TypeScript), then `npm test`. TypeScript 5.8.3 and Node 22 were used for local verification. `dist/` is generated, not source. Twenty tests cover analytical examples, invalid inputs, and a synthetic 8,760-step simulation. These are software/analytical checks, not field validation.

## Integration

Place `packages/scientific-engine` in the product repository, register it with the existing workspace/package manager if applicable and use its exports. Do not overwrite Codex's existing UI or configuration. Existing `solarEstimate`, `windEstimate`, `batteryEstimate` signatures are preserved. Import `photovoltaicStep`, `simulateMicrogrid`, `layeredWall` and `ENGINE_VERSION` for advanced labs. Use a Web Worker for long runs; UI should display results in the declared units and surface invalid inputs as validation errors. Capture inputs, units, model version, source provenance, assumptions and results when handing an experiment to the research assistant; do not ask the LLM to recompute authoritative numbers.

## Models and scientific references

- Solar daily estimate: nameplate kWp × equivalent sun hours × aggregate performance ratio. Advanced PV: effective irradiance / 1000 × DC nameplate × max(0, 1 + temperature coefficient × (cell temperature − 25°C)) × remaining DC factor, then fixed inverter efficiency and AC clipping. Reference: [pvlib PVWatts DC](https://pvlib-python.readthedocs.io/en/stable/reference/generated/pvlib.pvsystem.pvwatts_dc.html). This is a simplified derivative, not the full PVWatts model. Effective irradiance and cell temperature are inputs, not predicted; avoid double-counting losses.
- Wind: 0.5 × density × swept area × speed³ × Cp; cap at rated power and stop outside cut-in/cut-out. [DOE Small Wind Guidebook](https://www.energy.gov/cmei/systems/windexchange/small-wind-guidebook). Not a measured turbine curve; constant Cp, no wake or electrical efficiency model.
- Battery and microgrid: single ideal AC bus, renewable-first, then battery, then available utility. All step power values in kW, durations in hours, energies in kWh. Charge input × charge efficiency increases stored energy; discharge output / discharge efficiency reduces it. SOC fractions 0–1. [SAM battery dispatch](https://samrepo.nlr.gov/help/battery_dispatch_fom.html) provides context for SOC and power constraints; this is an independent simplified dispatch rule, not SAM. Unlimited grid import when available, no grid charging/export, no topology/voltage/frequency/AC load flow, no degradation or temperature model. Zero-capacity storage returns null SOC. Zero load returns null served-load fraction. Energy residuals should be close to zero within floating-point tolerance.
- Thermal: planar, steady, one-dimensional conduction, R = sum(thickness/conductivity), q = (TA−TB)/R, Q = area × q. [DOE heat transfer training](https://bsesc.energy.gov/training-modules/heat-transfer), [DOE conduction and U/R values](https://bsesc.energy.gov/lecture-notes/conduction-and-u-value-vs-r-value). No convection, radiation, transient thermal mass, thermal bridges, or contact resistance. Heat flow and energy are signed from side A to B.

## Example microgrid

10 kWh storage, 50% initial SOC, 20% minimum, 100% maximum, 90% charge efficiency, 80% discharge efficiency, 4 kW charge/discharge caps. Step 1: 10 kW renewable, 2 kW load, 1 hour → 4 kWh charge input, 8.6 kWh stored, 4 kWh curtailed. Step 2: 0 kW renewable, 5 kW load, 1 hour, grid unavailable → 4 kWh served, 1 kWh unserved, 3.6 kWh stored. Verify with tests and use the output for animated energy flow.

## Acceptance limits

Bounds in advanced models are software domain guardrails, not standards or equipment specifications. Real projects require instructor/engineer review, validated equipment data and comparison with independent tools such as PVWatts/SAM. No claim of validation against real measured data or actual electrical safety. Do not use these results alone to select protection devices or install systems.
