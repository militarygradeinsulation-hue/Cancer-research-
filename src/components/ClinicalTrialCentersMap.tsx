import { useCallback, useEffect, useRef, useState } from "react";
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import {
  ExternalLink,
  Hospital,
  MapPin,
  Search,
  Star,
} from "lucide-react";

interface OncologyCenterPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  ratingCount?: number;
  googleMapsUri?: string;
}

const REGION_PRESETS: Array<{ label: string; query: string; center: { lat: number; lng: number } }> = [
  {
    label: "Boston / Dana-Farber Hub",
    query: "NCI cancer research center oncology hospital Boston",
    center: { lat: 42.3375, lng: -71.1066 },
  },
  {
    label: "New York / MSK Hub",
    query: "cancer research center clinical trial hospital Manhattan New York",
    center: { lat: 40.7641, lng: -73.9562 },
  },
  {
    label: "Houston / MD Anderson Hub",
    query: "comprehensive cancer center oncology trial Texas Medical Center Houston",
    center: { lat: 29.707, lng: -95.3988 },
  },
  {
    label: "San Francisco / UCSF Hub",
    query: "comprehensive cancer research center San Francisco",
    center: { lat: 37.7631, lng: -122.4586 },
  },
];

function PlaceAutocompleteInput({
  onPlacePicked,
  onError,
}: {
  onPlacePicked: (center: OncologyCenterPlace) => void;
  onError: (msg: string) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary("places");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pickedRef = useRef(onPlacePicked);
  const errRef = useRef(onError);
  pickedRef.current = onPlacePicked;
  errRef.current = onError;

  useEffect(() => {
    if (!map || !placesLib || !containerRef.current) return;

    const autocomplete = new placesLib.PlaceAutocompleteElement();
    autocomplete.style.width = "100%";
    containerRef.current.innerHTML = "";
    containerRef.current.appendChild(autocomplete);

    const syncBounds = () => {
      const bounds = map.getBounds();
      if (bounds) {
        autocomplete.locationBias = bounds.toJSON();
      }
    };
    syncBounds();
    const boundsListener = map.addListener("bounds_changed", syncBounds);

    const handleSelect = (e: Event) => {
      const ev = e as google.maps.places.PlacePredictionSelectEvent;
      if (!ev.placePrediction) return;
      const place = ev.placePrediction.toPlace();
      void place
        .fetchFields({
          fields: [
            "id",
            "location",
            "viewport",
            "displayName",
            "formattedAddress",
            "rating",
            "userRatingCount",
            "googleMapsURI",
          ],
        })
        .then(() => {
          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else if (place.location) {
            map.setCenter(place.location);
            map.setZoom(13);
          }
          if (place.location) {
            pickedRef.current({
              id: place.id || `picked-${Date.now()}`,
              name: place.displayName || "Selected Cancer Center",
              address: place.formattedAddress || "",
              lat: place.location.lat(),
              lng: place.location.lng(),
              rating: typeof place.rating === "number" ? place.rating : undefined,
              ratingCount:
                typeof place.userRatingCount === "number"
                  ? place.userRatingCount
                  : undefined,
              googleMapsUri: place.googleMapsURI || undefined,
            });
          }
        })
        .catch((err: unknown) => {
          errRef.current(
            err instanceof Error
              ? err.message
              : "Unable to load place details. Please check your network or API quota."
          );
        });
    };

    autocomplete.addEventListener("gmp-select", handleSelect);
    return () => {
      google.maps.event.removeListener(boundsListener);
      autocomplete.removeEventListener("gmp-select", handleSelect);
      if (containerRef.current) {
        containerRef.current.innerHTML = "";
      }
    };
  }, [map, placesLib]);

  return (
    <div
      ref={containerRef}
      className="min-w-[260px] flex-1 rounded-lg bg-[#e5ebe7] text-slate-950 p-0.5"
    />
  );
}

function OncologyCentersMapCanvas({
  searchRequestKey,
  searchQuery,
  biasLat,
  biasLng,
  onSelectForChat,
}: {
  searchRequestKey: string;
  searchQuery: string;
  biasLat: number;
  biasLng: number;
  onSelectForChat?: (centerName: string, address: string) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary("places");

  const [centers, setCenters] = useState<OncologyCenterPlace[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const lastFetchedKeyRef = useRef<string>("");
  const inFlightRef = useRef<{
    key: string;
    promise: Promise<void>;
  } | null>(null);
  const markerMapRef = useRef<Record<string, google.maps.marker.AdvancedMarkerElement | null>>({});

  const runSearch = useCallback(
    (reqKey: string, query: string, lat: number, lng: number) => {
      if (!placesLib || !query.trim()) return;
      if (lastFetchedKeyRef.current === reqKey) return;
      if (inFlightRef.current?.key === reqKey) return;

      setLoading(true);
      setErrorMsg(null);

      const promise = placesLib.Place.searchByText({
        textQuery: query.trim(),
        fields: [
          "id",
          "displayName",
          "formattedAddress",
          "location",
          "rating",
          "userRatingCount",
          "googleMapsURI",
        ],
        locationBias: { lat, lng },
        maxResultCount: 10,
      })
        .then(({ places }) => {
          lastFetchedKeyRef.current = reqKey;
          const mapped: OncologyCenterPlace[] = [];
          for (const p of places) {
            if (!p.location) continue;
            mapped.push({
              id: p.id,
              name: p.displayName || "Oncology Research Facility",
              address: p.formattedAddress || "",
              lat: p.location.lat(),
              lng: p.location.lng(),
              rating: typeof p.rating === "number" ? p.rating : undefined,
              ratingCount:
                typeof p.userRatingCount === "number"
                  ? p.userRatingCount
                  : undefined,
              googleMapsUri: p.googleMapsURI || undefined,
            });
          }
          setCenters(mapped);
          setSelectedId(mapped[0]?.id ?? null);
          if (map && mapped.length > 0) {
            void google.maps.importLibrary("core").then((coreLib) => {
              const { LatLngBounds } = coreLib as google.maps.CoreLibrary;
              const bounds = new LatLngBounds();
              mapped.forEach((c) => bounds.extend({ lat: c.lat, lng: c.lng }));
              map.fitBounds(bounds, 56);
            });
          }
        })
        .catch((err: unknown) => {
          // Latch error key so failed/rate-limited requests never auto-retry
          lastFetchedKeyRef.current = reqKey;
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Unable to load oncology site search results. Please verify network or API settings."
          );
        })
        .finally(() => {
          inFlightRef.current = null;
          setLoading(false);
        });

      inFlightRef.current = { key: reqKey, promise };
    },
    [map, placesLib]
  );

  useEffect(() => {
    if (!placesLib) return;
    runSearch(searchRequestKey, searchQuery, biasLat, biasLng);
  }, [placesLib, searchRequestKey, searchQuery, biasLat, biasLng, runSearch]);

  const selectedCenter =
    centers.find((c) => c.id === selectedId) ?? null;

  const handlePickedPlace = (picked: OncologyCenterPlace) => {
    setCenters((prev) => {
      const exists = prev.some((x) => x.id === picked.id);
      return exists ? prev : [picked, ...prev];
    });
    setSelectedId(picked.id);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
        <PlaceAutocompleteInput
          onPlacePicked={handlePickedPlace}
          onError={setErrorMsg}
        />
        <span className="text-xs font-mono text-slate-500 whitespace-nowrap px-2">
          {loading
            ? "Querying Places API (New)…"
            : `${centers.length} verified facilities mapped`}
        </span>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl overflow-hidden border border-slate-200 bg-[#0b0e0d] h-[460px]">
          <GoogleMap
            defaultCenter={{ lat: biasLat, lng: biasLng }}
            defaultZoom={12}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
            gestureHandling="greedy"
            colorScheme="DARK"
            className="w-full h-full"
          >
            {centers.map((center, index) => (
              <AdvancedMarker
                key={center.id}
                ref={(el) => {
                  markerMapRef.current[center.id] = el;
                }}
                position={{ lat: center.lat, lng: center.lng }}
                title={center.name}
                onClick={() => {
                  setSelectedId(center.id);
                  map?.panTo({ lat: center.lat, lng: center.lng });
                }}
              >
                <Pin
                  background={selectedId === center.id ? "#5cf08a" : "#7a9cff"}
                  borderColor="#0b0e0d"
                  glyphColor="#0b0e0d"
                  glyphText={String(index + 1)}
                />
              </AdvancedMarker>
            ))}

            {selectedCenter && markerMapRef.current[selectedCenter.id] && (
              <InfoWindow
                anchor={markerMapRef.current[selectedCenter.id]}
                onCloseClick={() => setSelectedId(null)}
              >
                <div className="p-1 max-w-[240px] text-[#0b0e0d] space-y-1">
                  <div className="font-bold text-sm leading-snug">
                    {selectedCenter.name}
                  </div>
                  {selectedCenter.address && (
                    <div className="text-xs text-[#333d39]">
                      {selectedCenter.address}
                    </div>
                  )}
                  {typeof selectedCenter.rating === "number" && (
                    <div className="text-xs font-medium text-[#193422] flex items-center gap-1">
                      <Star size={12} className="fill-current" />
                      {selectedCenter.rating.toFixed(1)}
                      {selectedCenter.ratingCount
                        ? ` (${selectedCenter.ratingCount})`
                        : ""}
                    </div>
                  )}
                  {selectedCenter.googleMapsUri && (
                    <a
                      href={selectedCenter.googleMapsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1e2636] underline mt-1"
                    >
                      Open in Google Maps <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col h-[460px]">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Hospital size={15} className="text-sky-600" /> Research Centers
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              Places API (New)
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 mt-2 pr-1">
            {centers.map((center, index) => {
              const active = center.id === selectedId;
              return (
                <div
                  key={center.id}
                  className={
                    "py-2.5 px-2 rounded-lg transition-colors cursor-pointer " +
                    (active ? "bg-slate-100" : "hover:bg-slate-50")
                  }
                  onClick={() => {
                    setSelectedId(center.id);
                    map?.panTo({ lat: center.lat, lng: center.lng });
                    map?.setZoom(14);
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900 leading-snug">
                      <span className="font-mono text-sky-600 mr-1.5">
                        #{index + 1}
                      </span>
                      {center.name}
                    </div>
                    {typeof center.rating === "number" && (
                      <span className="text-[11px] font-mono text-amber-600 shrink-0">
                        ★ {center.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                    {center.address}
                  </p>
                  <div className="flex items-center gap-3 mt-1.5">
                    {center.googleMapsUri && (
                      <a
                        href={center.googleMapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-[11px] font-medium text-cyan-600 hover:underline inline-flex items-center gap-1"
                      >
                        Maps Profile <ExternalLink size={10} />
                      </a>
                    )}
                    {onSelectForChat && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectForChat(center.name, center.address);
                        }}
                        className="text-[11px] font-medium text-sky-600 hover:underline"
                      >
                        Ask AI about Trials
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {!loading && centers.length === 0 && (
              <p className="text-xs text-slate-500 py-6 text-center">
                No verified facilities matched that search. Try a metropolitan oncology hub or type an institution above.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ClinicalTrialCentersMap({
  onSelectCenterForChat,
}: {
  onSelectCenterForChat?: (centerName: string, address: string) => void;
}) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  const [queryInput, setQueryInput] = useState<string>(REGION_PRESETS[0].query);
  const [submittedSearch, setSubmittedSearch] = useState<{
    key: string;
    query: string;
    lat: number;
    lng: number;
  }>({
    key: `init-${REGION_PRESETS[0].query}`,
    query: REGION_PRESETS[0].query,
    lat: REGION_PRESETS[0].center.lat,
    lng: REGION_PRESETS[0].center.lng,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryInput.trim()) return;
    setSubmittedSearch({
      key: `custom-${queryInput.trim()}-${Date.now()}`,
      query: queryInput.trim(),
      lat: submittedSearch.lat,
      lng: submittedSearch.lng,
    });
  };

  return (
    <section id="clinical-centers-map" className="space-y-4 scroll-mt-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600">
            <MapPin size={15} /> Google Maps Platform · Oncology Centers & Trial Hubs
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
            Translational Research Hospitals & Trial Site Explorer
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Locate NCI-designated comprehensive cancer centers, immunotherapy trial hospitals, and phase I–III research facilities using live Google Maps Places API (New).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {REGION_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setQueryInput(preset.query);
                setSubmittedSearch({
                  key: `preset-${preset.label}-${Date.now()}`,
                  query: preset.query,
                  lat: preset.center.lat,
                  lng: preset.center.lng,
                });
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-sky-500 text-xs font-medium text-slate-800"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
        <input
          value={queryInput}
          onChange={(e) => setQueryInput(e.target.value)}
          placeholder="Search oncology centers, translational labs, or hospital trial hubs…"
          aria-label="Search oncology research centers"
          className="flex-1 min-w-[260px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Search size={14} /> Search Map
        </button>
      </form>

      {!apiKey ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">
          Google Maps Platform API key (<code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code>) is not present in this runtime bundle yet. Restart the dev server or verify Secrets configuration.
        </div>
      ) : (
        <APIProvider apiKey={apiKey} language="en" region="US">
          <OncologyCentersMapCanvas
            searchRequestKey={submittedSearch.key}
            searchQuery={submittedSearch.query}
            biasLat={submittedSearch.lat}
            biasLng={submittedSearch.lng}
            onSelectForChat={onSelectCenterForChat}
          />
        </APIProvider>
      )}
    </section>
  );
}
