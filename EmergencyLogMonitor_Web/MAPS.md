# Hyderabad map data

Data © OpenStreetMap contributors under ODbL 1.0. Source tiles by OpenFreeMap with the OpenMapTiles schema. The derived regional map database in hyderabad/ is available under ODbL 1.0, including when distributed with the Android app. Use the .json.gz files directly, or run node build-city-map.mjs in EmergencyLogMonitor_Web after npm ci to build missing tiles. The bundled database is the preferred copy of this snapshot. No emergency records are used to build it.

- https://www.openstreetmap.org/copyright
- https://opendatacommons.org/licenses/odbl/1-0/
- https://openfreemap.org/
- https://openmaptiles.org/

The converted OpenFreeMap release 20261214_190122_pt contains a subset of features for a fixed rectangle around Hyderabad at zooms 12 and 13. Higher zooms enlarge the local geometry. It is a context map. For turn-by-turn navigation, verify the destination and use the external directions action. Leaflet's original license is in node_modules/leaflet/LICENSE and in the APK assets.
