import { clamp, lerp, range } from "./math.js";

/**
 * Pure AQI domain model: category bands, semantic colors (paired with explicit labels),
 * atmospheric optics for 3D rendering, pollutant metadata, and outdoor health guidance.
 */

export const AQI_BANDS = [
  {
    max: 50,
    key: "good",
    label: "Good",
    shortLabel: "Clean Air",
    pinBg: "#15803D",
    pinBorder: "#052E16",
    accentHex: "#22C55E",
    summary: "Air quality is satisfactory with minimal respiratory risk for outdoor routines.",
  },
  {
    max: 100,
    key: "moderate",
    label: "Moderate",
    shortLabel: "Acceptable",
    pinBg: "#CA8A04",
    pinBorder: "#422006",
    accentHex: "#EAB308",
    summary: "Acceptable air for most residents; unusually sensitive people should pace vigorous runs.",
  },
  {
    max: 150,
    key: "sensitive",
    label: "Unhealthy for Sensitive Groups",
    shortLabel: "Sensitive Risk",
    pinBg: "#EA580C",
    pinBorder: "#431407",
    accentHex: "#F97316",
    summary: "Children, older adults, and people with asthma should shorten prolonged outdoor exertion.",
  },
  {
    max: 200,
    key: "unhealthy",
    label: "Unhealthy",
    shortLabel: "Unhealthy",
    pinBg: "#DC2626",
    pinBorder: "#450A0A",
    accentHex: "#EF4444",
    summary: "Everyone may feel respiratory irritation; shift intense exercise indoors with filtration.",
  },
  {
    max: 300,
    key: "very-unhealthy",
    label: "Very Unhealthy",
    shortLabel: "Very Unhealthy",
    pinBg: "#9333EA",
    pinBorder: "#3B0764",
    accentHex: "#A855F7",
    summary: "Health alert across the metro area. Avoid outdoor exertion and keep windows sealed.",
  },
  {
    max: Infinity,
    key: "hazardous",
    label: "Hazardous",
    shortLabel: "Hazardous",
    pinBg: "#881337",
    pinBorder: "#4C0519",
    accentHex: "#BE123C",
    summary: "Emergency air conditions. Stay indoors with HEPA filtration and wear an N95 if travel is unavoidable.",
  },
];

export function getAqiBand(aqi) {
  if (aqi == null || !Number.isFinite(Number(aqi))) {
    return {
      max: 0,
      key: "unknown",
      label: "Reading air",
      shortLabel: "Pending",
      pinBg: "#0F4C5C",
      pinBorder: "#072A33",
      accentHex: "#FFB703",
      summary: "Waiting for live atmospheric sensor telemetry.",
    };
  }
  const n = Math.max(0, Number(aqi));
  return AQI_BANDS.find((b) => n <= b.max) || AQI_BANDS[AQI_BANDS.length - 1];
}

export function computeAtmosphereParams(aqi, scrollP = 0) {
  const safeAqi = Number.isFinite(Number(aqi)) ? Math.max(0, Number(aqi)) : 80;
  const p = clamp(scrollP, 0, 1);
  const pollution = clamp(safeAqi / 260, 0.08, 1);
  const clear = range(p, 0, 0.55);
  const dawn = range(p, 0.42, 0.85);

  return {
    pollution,
    clear,
    dawn,
    fogDensity: lerp(0.0014, 0.0056, pollution) * (1 - 0.32 * clear),
    turbidity: lerp(2.2, 13.5, pollution) * (1 - 0.35 * clear),
    rayleigh: lerp(2.6, 0.85, pollution) + dawn * 0.6,
    mieCoefficient: lerp(0.004, 0.032, pollution) * (1 - 0.25 * clear),
    mieDirectionalG: lerp(0.72, 0.92, pollution),
    sunElevationDeg: lerp(7, 26, dawn) - pollution * 3.5,
    particleOpacity: clamp(lerp(0.16, 0.68, pollution) * (1 - 0.45 * clear), 0.08, 0.72),
    windowGlow: clamp((1 - range(p, 0.12, 0.55)) * 1.15, 0, 1.15),
  };
}

export const POLLUTANT_SPECS = [
  {
    key: "pm2_5",
    label: "PM2.5",
    name: "Fine Particulate",
    unit: "µg/m³",
    guideline: 15,
    maxScale: 120,
    orbitRadius: 1.55,
    orbitTilt: 0.35,
    color: "#FFB703",
    detail: "Microscopic combustion and dust particles under 2.5 µm that penetrate deep into lung tissue.",
  },
  {
    key: "pm10",
    label: "PM10",
    name: "Coarse Particulate",
    unit: "µg/m³",
    guideline: 45,
    maxScale: 200,
    orbitRadius: 1.85,
    orbitTilt: -0.45,
    color: "#F97316",
    detail: "Road dust, construction debris, and airborne mineral grit that irritate upper airways.",
  },
  {
    key: "nitrogen_dioxide",
    label: "NO₂",
    name: "Nitrogen Dioxide",
    unit: "µg/m³",
    guideline: 25,
    maxScale: 120,
    orbitRadius: 2.12,
    orbitTilt: 0.75,
    color: "#38BDF8",
    detail: "Traffic exhaust and power-generation gas that amplifies urban ozone and asthma triggers.",
  },
  {
    key: "ozone",
    label: "O₃",
    name: "Ground Ozone",
    unit: "µg/m³",
    guideline: 100,
    maxScale: 220,
    orbitRadius: 2.38,
    orbitTilt: -0.82,
    color: "#2DD4BF",
    detail: "Photochemical oxidant formed when sunlight reacts with tailpipe emissions during afternoon heat.",
  },
  {
    key: "sulphur_dioxide",
    label: "SO₂",
    name: "Sulphur Dioxide",
    unit: "µg/m³",
    guideline: 40,
    maxScale: 120,
    orbitRadius: 2.6,
    orbitTilt: 0.18,
    color: "#A78BFA",
    detail: "Industrial and heavy-fuel emission that narrows bronchial airways in sensitive individuals.",
  },
  {
    key: "carbon_monoxide",
    label: "CO",
    name: "Carbon Monoxide",
    unit: "µg/m³",
    guideline: 4000,
    maxScale: 2500,
    orbitRadius: 2.82,
    orbitTilt: -0.22,
    color: "#94A3B8",
    detail: "Odorless incomplete-combustion gas concentrated along dense urban traffic corridors.",
  },
];

export function getAqiGuidance(aqi) {
  const n = aqi == null || !Number.isFinite(Number(aqi)) ? 80 : Number(aqi);
  if (n <= 50) {
    return [
      { title: "Outdoor Activity", status: "Recommended", copy: "Ideal window for running, cycling, and open-air commutes across the city." },
      { title: "Indoor Ventilation", status: "Open Windows", copy: "Cross-ventilate living spaces for 20 to 30 minutes to flush indoor CO₂." },
      { title: "Respiratory Mask", status: "Not Needed", copy: "No particulate respirator required for general or sensitive groups." },
      { title: "Sensitive Households", status: "Normal Routine", copy: "Infants, older adults, and asthma-prone residents can keep standard outdoor schedules." },
    ];
  }
  if (n <= 100) {
    return [
      { title: "Outdoor Activity", status: "Moderate", copy: "Fine for most commutes; prefer parks or tree-lined routes away from arterial traffic." },
      { title: "Indoor Ventilation", status: "Midday Only", copy: "Air out rooms briefly during mid-afternoon when wind dispersion peaks." },
      { title: "Respiratory Mask", status: "Optional", copy: "Sensitive cyclists or commuters along heavy highways may wear a light particulate mask." },
      { title: "Sensitive Households", status: "Monitor Symptoms", copy: "Watch for mild coughing or throat dryness during prolonged outdoor exercise." },
    ];
  }
  if (n <= 150) {
    return [
      { title: "Outdoor Activity", status: "Reduce Intensity", copy: "Shorten vigorous outdoor workouts and move cardio sessions indoors when possible." },
      { title: "Indoor Ventilation", status: "Keep Closed", copy: "Close street-facing windows during rush hour and run indoor air recirculation." },
      { title: "Respiratory Mask", status: "Advised Outdoors", copy: "Use a snug N95/FFP2 respirator for prolonged walking, cycling, or transit waits." },
      { title: "Sensitive Households", status: "Take Precaution", copy: "Children, seniors, and anyone with respiratory or cardiac sensitivity should stay indoors." },
    ];
  }
  return [
    { title: "Outdoor Activity", status: "Avoid Exertion", copy: "Postpone outdoor runs and strenuous errands until AQI falls below 100." },
    { title: "Indoor Ventilation", status: "Seal & Filter", copy: "Seal windows and run a HEPA purifier continuously in bedrooms and living areas." },
    { title: "Respiratory Mask", status: "N95 Essential", copy: "Wear a properly fitted N95 or KN95 mask whenever stepping outside." },
    { title: "Sensitive Households", status: "Stay Indoors", copy: "Keep infants, older adults, and sensitive members indoors; consult a clinician if symptoms worsen." },
  ];
}
