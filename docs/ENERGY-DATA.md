# Energy data analysis

The existing Atlas fetches NASA POWER RE daily horizontal irradiation and PVGIS MRcalc monthly horizontal irradiation. The analysis normalizes those already-labelled values to kWh/m² totals without inventing missing data. Daily records are summed; monthly totals are not multiplied by days. UTC calendar dates, leap years, duplicate records, null gaps and incompatible units are checked. Coverage is a fraction of expected source periods, not a measure of measurement accuracy. Missing periods suppress full-month or annual totals and PV estimates; observed partial sums remain available separately.

The optional horizontal PV screening estimate is E(kWh) = P(kWp) × H(kWh/m²) / (1 kW/m²) × PR. It assumes a horizontal array and constant performance ratio; it is not a tilted-array, hourly generation, wind-resource, shading or bankable yield model. Never use daily mean wind speeds as an hourly wind-power series. Preserve source URL, dataset, requested coordinates, retrieval timestamp and stale indicator from Atlas.

Provider reference: https://power.larc.nasa.gov/docs/tutorials/service-data-request/api/ and https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/pvgis-5-tools/monthly-radiation_en

Run `npm test -- --run tests/energy-data.test.ts` and `npm run typecheck`. The API exposes a summary without replacing the existing rows. Before production, independently verify upstream metadata units and missing-value semantics for each provider, and run complete fixture and live integration coverage. The public historical climate source is not real-time weather.
