import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  APIProvider,
  AdvancedMarker,
  AltitudeMode,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
} from "@vis.gl/react-google-maps";
import { Map3D, MapMode, Marker3D, Popover } from "@vis.gl/react-google-maps/3d";
import { getAqiBand } from "../lib/aqi";
import { API } from "../lib/cities";
import { detectSoftwareGl, hasWebGL2 } from "../lib/webgl";

const ATTRIBUTION_IDS = ["gmp_mcp_codeassist_v1_aistudio"];

const CAMERA_VIEWS = [
  { id: "skyline", label: "Skyline 64°", range: 1850, tilt: 64, heading: 28, altitude: 45 },
  { id: "street", label: "Street 74°", range: 820, tilt: 74, heading: 12, altitude: 25 },
  { id: "aerial", label: "Aerial 42°", range: 4600, tilt: 42, heading: 0, altitude: 120 },
];

const HEATMAP_TYPES = [
  { id: "US_AQI", label: "US AQI Heatmap" },
  { id: "PM25_INDIGO_PERSIAN", label: "PM2.5 Plume" },
];

class Map3DErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    if (this.props.onFallback) this.props.onFallback();
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Overlays Google Maps Platform Air Quality API heatmap tiles via our server-side proxy
 * on the 2D Google Map so users can inspect regional pollution plumes.
 */
function AqiHeatmapLayer({ enabled, heatmapType }) {
  const map = useMap("aqi-2d-map");

  useEffect(() => {
    if (!map || !window.google?.maps) return;
    if (!enabled) {
      map.overlayMapTypes.clear();
      return;
    }

    const tileLayer = new window.google.maps.ImageMapType({
      getTileUrl(coord, zoom) {
        if (zoom < 0 || zoom > 16) return null;
        const numTiles = 1 << zoom;
        if (coord.y < 0 || coord.y >= numTiles) return null;
        const x = ((coord.x % numTiles) + numTiles) % numTiles;
        return `${API}/api/air/heatmap/${heatmapType}/${zoom}/${x}/${coord.y}`;
      },
      tileSize: new window.google.maps.Size(256, 256),
      maxZoom: 16,
      minZoom: 0,
      name: "Air Quality",
      opacity: 0.62,
    });

    map.overlayMapTypes.clear();
    map.overlayMapTypes.insertAt(0, tileLayer);

    return () => {
      map.overlayMapTypes.clear();
    };
  }, [map, enabled, heatmapType]);

  return null;
}

function Map2DCameraSync({ city }) {
  const map = useMap("aqi-2d-map");
  useEffect(() => {
    if (!map || !city) return;
    map.panTo({ lat: city.lat, lng: city.lon });
  }, [map, city]);
  return null;
}

function Photorealistic3DCanvas({
  city,
  air,
  band,
  cameraView,
  mapStyleMode,
  orbiting,
  onStopOrbit,
  onFallbackTo2D,
}) {
  const map3dRef = useRef(null);
  const [popoverOpen, setPopoverOpen] = useState(true);
  const [markerEl, setMarkerEl] = useState(null);

  const handleMarkerRef = useCallback((m) => {
    setMarkerEl(m || null);
  }, []);

  useEffect(() => {
    const inst = map3dRef.current;
    if (!inst || !city) return;
    try {
      inst.stopCameraAnimation?.();
      inst.flyCameraTo?.({
        endCamera: {
          center: { lat: city.lat, lng: city.lon, altitude: cameraView.altitude },
          range: cameraView.range,
          tilt: cameraView.tilt,
          heading: cameraView.heading,
        },
        durationMillis: 1800,
      });
    } catch {
      // Ignore camera animation interruption during mount.
    }
  }, [city, cameraView]);

  useEffect(() => {
    const inst = map3dRef.current;
    if (!inst || !city) return;
    try {
      if (orbiting) {
        inst.flyCameraAround?.({
          camera: {
            center: { lat: city.lat, lng: city.lon, altitude: cameraView.altitude },
            range: cameraView.range,
            tilt: cameraView.tilt,
            heading: cameraView.heading,
          },
          durationMillis: 28000,
          rounds: 1,
        });
      } else {
        inst.stopCameraAnimation?.();
      }
    } catch {
      // Ignore if 3D map is not yet ready.
    }
  }, [orbiting, city, cameraView]);

  const defaultCenter = useMemo(
    () => ({ lat: city.lat, lng: city.lon, altitude: cameraView.altitude }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <Map3D
      ref={map3dRef}
      id="urban-air-map-3d"
      mode={mapStyleMode === "satellite" ? MapMode.SATELLITE : MapMode.HYBRID}
      defaultCenter={defaultCenter}
      defaultRange={cameraView.range}
      defaultTilt={cameraView.tilt}
      defaultHeading={cameraView.heading}
      defaultRoll={0}
      internalUsageAttributionIds={ATTRIBUTION_IDS}
      onAnimationEnd={() => onStopOrbit()}
      onError={() => onFallbackTo2D()}
      style={{ width: "100%", height: "100%" }}
    >
      <Marker3D
        ref={handleMarkerRef}
        position={{ lat: city.lat, lng: city.lon, altitude: 110 }}
        altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
        extruded
        title={`${city.name} · AQI ${air?.us_aqi ?? "—"}`}
        onClick={() => setPopoverOpen((v) => !v)}
      >
        <Pin
          background={band.pinBg}
          borderColor={band.pinBorder}
          glyphColor="#FFFFFF"
          scale={1.25}
        />
      </Marker3D>

      {popoverOpen && markerEl && (
        <Popover open anchor={markerEl} onClose={() => setPopoverOpen(false)}>
          <div style={{ padding: "10px 12px", minWidth: "180px", color: "#0F4C5C" }}>
            <div style={{ fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.12em", opacity: 0.65 }}>
              {city.name}
            </div>
            <div style={{ fontSize: "24px", fontWeight: 600, lineHeight: 1.15, marginTop: "4px" }}>
              AQI {air?.us_aqi ?? "—"}
            </div>
            <div style={{ fontSize: "12px", marginTop: "2px", fontWeight: 500 }}>
              {air?.us_category || band.label}
            </div>
            {air?.pm2_5 != null && (
              <div style={{ fontSize: "11px", marginTop: "6px", opacity: 0.78 }}>
                PM2.5 {Number(air.pm2_5).toFixed(1)} · PM10 {Number(air.pm10 ?? 0).toFixed(1)} µg/m³
              </div>
            )}
          </div>
        </Popover>
      )}
    </Map3D>
  );
}

export default function GoogleMap3DExplorer({ city, air, country, onSelectCity }) {
  const [apiKey, setApiKey] = useState(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "");
  const [configLoaded, setConfigLoaded] = useState(Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY));
  const [viewMode, setViewMode] = useState(() => (hasWebGL2() && !detectSoftwareGl() ? "3d" : "2d"));
  const [mapStyleMode, setMapStyleMode] = useState("hybrid");
  const [cameraViewId, setCameraViewId] = useState("skyline");
  const [orbiting, setOrbiting] = useState(false);
  const [heatmapEnabled, setHeatmapEnabled] = useState(true);
  const [heatmapAvailable, setHeatmapAvailable] = useState(false);
  const [heatmapType, setHeatmapType] = useState("US_AQI");
  const [infoOpen, setInfoOpen] = useState(false);
  const [webglFallbackNote, setWebglFallbackNote] = useState(false);

  // Fetch runtime-provisioned Maps key if not embedded at build time
  useEffect(() => {
    if (apiKey) return;
    let active = true;
    fetch(`${API}/api/maps/config`)
      .then((r) => (r.ok ? r.json() : { apiKey: "" }))
      .then((data) => {
        if (!active) return;
        if (data?.apiKey) setApiKey(data.apiKey);
        setConfigLoaded(true);
      })
      .catch(() => {
        if (active) setConfigLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [apiKey]);

  // Tier 2 quota & Air Quality API availability check before mounting 25+ tile requests
  useEffect(() => {
    if (!apiKey || viewMode !== "2d" || !heatmapEnabled) return;
    let active = true;
    fetch(`${API}/api/air/heatmap/${heatmapType}/2/1/1`)
      .then((res) => {
        if (!active) return;
        if (res.status === 429) {
          window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
          setHeatmapAvailable(false);
          return;
        }
        setHeatmapAvailable(res.ok);
      })
      .catch(() => {
        if (active) setHeatmapAvailable(false);
      });
    return () => {
      active = false;
    };
  }, [apiKey, viewMode, heatmapEnabled, heatmapType]);

  const activeCity = city || country.cities[0];
  const band = getAqiBand(air?.us_aqi);
  const cameraView = CAMERA_VIEWS.find((v) => v.id === cameraViewId) || CAMERA_VIEWS[0];

  const handleFallbackTo2D = useCallback(() => {
    setWebglFallbackNote(true);
    setViewMode("2d");
  }, []);

  return (
    <section
      id="map-3d"
      aria-label="Photorealistic 3D City and Air Quality Map"
      className="mx-auto max-w-[1380px] px-5 py-20 md:px-8"
    >
      <div className="mb-8 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <p className="font-mono text-xs tracking-[0.18em] text-forest/65 uppercase">
            Photorealistic 3D Atlas · Google Maps Platform
          </p>
          <h2 className="mt-3 font-serif text-[clamp(2rem,4vw,3.35rem)] leading-[1.06] tracking-tight text-forest [text-wrap:balance]">
            Fly over {activeCity.name} in 3D and inspect regional air plumes.
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Map projection mode"
            className="inline-flex rounded-xl border border-forest/15 bg-forest/[0.05] p-1"
          >
            <button
              type="button"
              onClick={() => {
                setWebglFallbackNote(false);
                setViewMode("3d");
              }}
              className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
                viewMode === "3d"
                  ? "bg-forest text-canvas shadow-sm"
                  : "text-forest/75 hover:text-forest"
              }`}
            >
              Photorealistic 3D
            </button>
            <button
              type="button"
              onClick={() => setViewMode("2d")}
              className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
                viewMode === "2d"
                  ? "bg-forest text-canvas shadow-sm"
                  : "text-forest/75 hover:text-forest"
              }`}
            >
              Satellite + AQI Heatmap
            </button>
          </div>
        </div>
      </div>

      {/* Explicit container height prevents Google Maps 0x0 collapse (CF2) */}
      <div className="relative h-[560px] w-full overflow-hidden rounded-2xl border border-forest/15 bg-[#0A252E] shadow-lg md:h-[640px]">
        {!configLoaded ? (
          <div className="flex h-full items-center justify-center text-sm text-canvas/80">
            Loading Google Maps 3D viewport…
          </div>
        ) : !apiKey ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-canvas">
            <p className="font-serif text-2xl">Google Maps key pending</p>
            <p className="max-w-md text-sm text-canvas/75">
              Add <code className="font-mono text-coral">VITE_GOOGLE_MAPS_API_KEY</code> to enable
              photorealistic 3D city tiles and live Air Quality heatmap overlays.
            </p>
          </div>
        ) : (
          <APIProvider
            apiKey={apiKey}
            libraries={["maps3d", "marker"]}
            language="en"
            region="US"
          >
            {viewMode === "3d" ? (
              <Map3DErrorBoundary
                onFallback={handleFallbackTo2D}
                fallback={
                  <div className="flex h-full items-center justify-center text-sm text-canvas/80">
                    Switching to Satellite + AQI Heatmap view…
                  </div>
                }
              >
                <Photorealistic3DCanvas
                  city={activeCity}
                  air={air}
                  band={band}
                  cameraView={cameraView}
                  mapStyleMode={mapStyleMode}
                  orbiting={orbiting}
                  onStopOrbit={() => setOrbiting(false)}
                  onFallbackTo2D={handleFallbackTo2D}
                />
              </Map3DErrorBoundary>
            ) : (
              <GoogleMap
                id="aqi-2d-map"
                mapId="DEMO_MAP_ID"
                defaultCenter={{ lat: activeCity.lat, lng: activeCity.lon }}
                defaultZoom={11}
                mapTypeId="hybrid"
                streetViewControl={false}
                gestureHandling="cooperative"
                internalUsageAttributionIds={ATTRIBUTION_IDS}
                style={{ width: "100%", height: "100%" }}
              >
                <Map2DCameraSync city={activeCity} />
                <AqiHeatmapLayer enabled={heatmapEnabled && heatmapAvailable} heatmapType={heatmapType} />

                {country.cities.slice(0, 10).map((c) => {
                  const isCurrent = c.name === activeCity.name;
                  return (
                    <AdvancedMarker
                      key={c.name}
                      position={{ lat: c.lat, lng: c.lon }}
                      title={c.name}
                      onClick={() => {
                        onSelectCity(c);
                        setInfoOpen(true);
                      }}
                    >
                      <Pin
                        background={isCurrent ? band.pinBg : "#0F4C5C"}
                        borderColor={isCurrent ? "#FFB703" : "#F4F7F6"}
                        glyphColor="#FFFFFF"
                        scale={isCurrent ? 1.25 : 0.9}
                      />
                    </AdvancedMarker>
                  );
                })}

                {infoOpen && (
                  <InfoWindow
                    position={{ lat: activeCity.lat, lng: activeCity.lon }}
                    onCloseClick={() => setInfoOpen(false)}
                  >
                    <div className="min-w-[170px] p-1 text-forest">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-forest/65">
                        {activeCity.name}
                      </p>
                      <p className="mt-1 font-serif text-2xl font-semibold tabular-nums">
                        AQI {air?.us_aqi ?? "—"}
                      </p>
                      <p className="text-xs font-medium">{air?.us_category || band.label}</p>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            )}
          </APIProvider>
        )}

        {/* Solid/alpha bottom toolbar raised above Google logo & copyright bar with right clearance for zoom buttons */}
        <div className="pointer-events-none absolute inset-x-4 bottom-8 flex flex-wrap items-end justify-between gap-3 pr-14">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-canvas/15 bg-[#0A252E]/90 px-3 py-2 text-xs text-canvas shadow-md">
            {viewMode === "3d" ? (
              <>
                {CAMERA_VIEWS.map((view) => (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => {
                      setOrbiting(false);
                      setCameraViewId(view.id);
                    }}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-medium transition-colors ${
                      cameraViewId === view.id && !orbiting
                        ? "bg-coral text-forest"
                        : "text-canvas/85 hover:bg-canvas/10"
                    }`}
                  >
                    {view.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setOrbiting((v) => !v)}
                  className={`whitespace-nowrap rounded-lg border px-3 py-1.5 font-medium transition-colors ${
                    orbiting
                      ? "border-coral bg-coral text-forest"
                      : "border-canvas/25 text-canvas/90 hover:border-canvas/60"
                  }`}
                >
                  {orbiting ? "Stop Orbit" : "360° Fly-Around"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMapStyleMode((m) => (m === "hybrid" ? "satellite" : "hybrid"))
                  }
                  className="whitespace-nowrap rounded-lg border border-canvas/25 px-3 py-1.5 font-medium text-canvas/90 transition-colors hover:border-canvas/60"
                >
                  Labels: {mapStyleMode === "hybrid" ? "On" : "Off"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setHeatmapEnabled((v) => !v)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-medium transition-colors ${
                    heatmapEnabled ? "bg-coral text-forest" : "bg-canvas/10 text-canvas/80"
                  }`}
                >
                  AQI Plume: {heatmapEnabled ? "Visible" : "Hidden"}
                </button>
                {HEATMAP_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setHeatmapEnabled(true);
                      setHeatmapType(t.id);
                    }}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-medium transition-colors ${
                      heatmapType === t.id && heatmapEnabled
                        ? "bg-canvas text-forest"
                        : "text-canvas/85 hover:bg-canvas/10"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </>
            )}
          </div>

          <div className="pointer-events-auto rounded-xl border border-canvas/15 bg-[#0A252E]/90 px-3.5 py-2 font-mono text-[11px] tabular-nums text-canvas/90">
            <span>{activeCity.name}</span>
            <span className="mx-2 opacity-40">·</span>
            <span>
              {activeCity.lat.toFixed(2)}°, {activeCity.lon.toFixed(2)}°
            </span>
            <span className="mx-2 opacity-40">·</span>
            <span className="text-coral">
              AQI {air?.us_aqi ?? "—"} ({air?.us_category || band.shortLabel})
            </span>
          </div>
        </div>
      </div>

      {webglFallbackNote && (
        <p className="mt-3 text-xs text-forest/70">
          Hardware WebGL2 acceleration was unavailable for photorealistic 3D tiles on this display, so
          Satellite + Air Quality Heatmap mode is active.
        </p>
      )}
    </section>
  );
}
