import test from "node:test";
import assert from "node:assert/strict";
import { computeAtmosphereParams, getAqiBand, getAqiGuidance, POLLUTANT_SPECS } from "./aqi.js";

test("getAqiBand maps AQI ranges accurately", () => {
  assert.equal(getAqiBand(28).key, "good");
  assert.equal(getAqiBand(75).key, "moderate");
  assert.equal(getAqiBand(132).key, "sensitive");
  assert.equal(getAqiBand(180).key, "unhealthy");
  assert.equal(getAqiBand(245).key, "very-unhealthy");
  assert.equal(getAqiBand(340).key, "hazardous");
  assert.equal(getAqiBand(null).key, "unknown");
});

test("computeAtmosphereParams thickens haze with higher AQI and clears on scroll", () => {
  const cleanStart = computeAtmosphereParams(25, 0);
  const smogStart = computeAtmosphereParams(240, 0);
  const smogScrolled = computeAtmosphereParams(240, 0.8);

  assert.ok(smogStart.fogDensity > cleanStart.fogDensity);
  assert.ok(smogStart.turbidity > cleanStart.turbidity);
  assert.ok(smogStart.particleOpacity > cleanStart.particleOpacity);
  assert.ok(smogScrolled.fogDensity < smogStart.fogDensity);
  assert.ok(smogScrolled.sunElevationDeg > smogStart.sunElevationDeg);
  assert.equal(smogScrolled.windowGlow, 0);
});

test("getAqiGuidance returns 4 structured recommendations for every severity tier", () => {
  for (const aqi of [20, 80, 130, 250]) {
    const items = getAqiGuidance(aqi);
    assert.equal(items.length, 4);
    for (const item of items) {
      assert.ok(item.title.length > 0);
      assert.ok(item.status.length > 0);
      assert.ok(item.copy.length > 10);
    }
  }
});

test("POLLUTANT_SPECS covers all 6 Open-Meteo pollutants with positive orbit radii", () => {
  assert.equal(POLLUTANT_SPECS.length, 6);
  const keys = POLLUTANT_SPECS.map((p) => p.key);
  assert.deepEqual(keys, [
    "pm2_5",
    "pm10",
    "nitrogen_dioxide",
    "ozone",
    "sulphur_dioxide",
    "carbon_monoxide",
  ]);
  for (const spec of POLLUTANT_SPECS) {
    assert.ok(spec.orbitRadius > 1);
  }
});
