# LifeLane Mumbai

LifeLane is a dispatch simulator for Mumbai and nearby suburbs. Pick an incident on the map, compare travel times, reserve an ambulance and watch the trip from the driver's or hospital's perspective.

**Portfolio demo, not an emergency service.** The road network comes from OpenStreetMap; ambulance positions, hospital slots, traffic and signal priority are simulated. It cannot dispatch real ambulances, check real bed availability or control traffic signals. Keep it local and do not enter patient information.

## Run locally

Requires **JDK 21** and **Maven 3.9+**. From the repository root:

```sh
mvn clean package
java -jar target/lifelane-2.0.jar
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080). No API key, Docker, or live traffic service is required for the standalone demo. Press Ctrl+C to stop. Local H2 state lives in the ignored `data/` directory. The server binds to loopback; trips use wall-clock time and may finish while the app is closed.

## First demonstration

1. Leave Bandra Kurla Complex and busy main roads selected. Compare signal priority on and off. Search for Linking Road or select Airoli Station from the pickup menu. Zoom with + and −, drag the map to pan, and use Fit route to return to the trip. Full map shows the entire network. Clicking a different road snaps the incident to a graph vertex.
2. Choose trauma care and dispatch. A second trauma case is blocked until the first handover. General care can use any open slot.
3. In Hospital, pause a different facility. Return to Dispatch and see the updated recommendation. Each slot is reserved at dispatch and released at handover. Pausing never cancels a trip.
4. In Driver, select the assigned vehicle. The dashboard polls about every 1.4 seconds. A simulated second lasts 100 ms and a vehicle returns to base instantly at completion.
5. Test GPS only on your own device with a test trip. Select Share device location and grant browser permission. The purple GPS marker appears within the map extent. Coordinates outside the map view still appear under Active trips. GPS is a separate overlay and never changes the simulation or dispatch decisions.

### Testing on Android

Use Chrome on a trusted Android phone connected to your own computer by USB. With Android platform-tools installed and USB debugging authorized, run the following on the computer.

    adb reverse tcp:8080 tcp:8080

Open http://localhost:8080/#driver on the phone. Keep the page in the foreground. End sharing before leaving. Afterwards run the following and turn off USB debugging.

    adb reverse --remove tcp:8080

Location updates require a secure browser context such as localhost. GPS readings are held in memory and disappear after 20 seconds without an update or at handover. All clients connected to this instance can see them. The three views are interfaces, not authenticated accounts. Do not expose these demo ports on a public network. No background tracking, authentication or production reliability is provided.

## How routing works

The offline adjacency list contains 179,731 nodes and 333,296 directed edges. The importer keeps the largest strongly connected component, filters common motor access restrictions and interprets basic one-way tags. It omits turn restrictions, real-time closures and actual speed limits. Distances use a local planar approximation. All timing assumptions are experimental.

Dijkstra's algorithm minimizes travel time. The solver caches up to 16 shortest-path trees keyed by origin or destination, traffic model, signal priority and direction. Forward trees start at ambulance bases. Reversed trees start at hospitals and preserve the original arrival-node costs. Each candidate vehicle is evaluated for pickup time. The fastest compatible destination is selected independently from the pickup. Ties use array order. Estimated edge time uses 40 or 25 km/h, with a minimum of one second per edge. Busy main roads multiply arterial travel time by three. Eastern congestion doubles time east of 72.90°. Selected intersections add 32 seconds normally or four seconds with priority. Some signals are synthetic. The baseline reroutes the same vehicle and facility without priority, so the path itself can change.

The service recomputes each dispatch in a synchronized transaction. Unique SQL constraints on unit and facility protect against double booking. The intended topology has one dispatch instance. Trips retain their original plan. Completion and reservation events are written in the same SQL transaction as the corresponding state change.

## Optional multi-service setup

Install Docker with Compose v2. Create a local .env file with DB_PASSWORD set to a new alphanumeric demo password. Stop the standalone app first.

    docker compose up --build

Open the dispatch UI at http://127.0.0.1:8080 and JSON metrics at http://127.0.0.1:8081/metrics/trips. The dispatch service stores reservations and an event outbox in PostgreSQL. The publisher retries unconfirmed records on subsequent scheduled runs. Kafka carries assigned and completed events. A separately deployed Spring Boot consumer counts distinct event IDs using Redis sets, so duplicate delivery does not increment counts. Counters are eventually consistent. No GPS data is sent to Kafka. The history and Redis sets grow until cleared. This is a local single-broker demo.

    docker compose down

Volumes persist. The standalone Maven build does not need Docker. The container stack has not been run in the build environment.

## Tests and benchmark

- Run mvn test for the Java tests. They use an isolated H2 database.
- Run python3 tests/check.py only against a fresh local test server with no active trips. This creates one real simulation trip. The test submits 40 concurrent requests for one cardiac slot and checks invalid-input handling.
- Run the routing benchmark without Maven from the project root.

    java -cp src/main/resources src/main/java/app/Router.java

The included benchmark.txt records one JDK 21 run. After 50 warmups, 500 seeded general-care incidents use the busy-main-roads scenario, priority enabled and an idle fleet. Median computation took 0.609 ms and p95 took 4.683 ms. This is a warm-cache benchmark. The first request for a traffic model can take several seconds. These measurements exclude HTTP, SQL and rendering. The mean 467.6-second difference is a result of simulated penalties, not evidence of emergency response improvements.

Before publishing, the Java 21 sources were rebuilt with the archive's standalone dependencies. The routing check completed 500 seeded plans; the standalone HTTP smoke test accepted one of 40 competing reservations and returned 39 conflicts. The UI entry page and bundled map data were served successfully. Maven packaging and the Docker cluster were not independently verified.

## Data and attribution

Road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived graph (`roads.txt`) and OSM-derived street and landmark lookups (`streets.json`, `places.json`) under `src/main/resources/static/` are distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The first line of `roads.txt` is the node count. Node rows contain latitude, longitude and model signal flag. Remaining rows contain origin index, destination index and model speed.

The graph comes from the [BBBike Bombay extract](https://download.bbbike.org/osm/bbbike/Bombay/) clipped to longitude 72.77–73.02 E and latitude 18.89–19.28 N. It covers much of Mumbai and parts of Thane and Navi Mumbai. Some roads and disconnected areas are absent. The 26 landmark choices are approximate nearby road points. Street search groups 3,608 distinct names and chooses one representative point per name. Zoom in and click to refine a pickup, especially if multiple roads share a name. Street lines show the filtered network. The background does not show surveyed shorelines.

To regenerate the graph and indexes from a fresh PBF, run the following from the project directory. This may change node IDs and benchmark results. Use a clean test database after changing the graph.

    python -m pip install osmium
    python import_map.py Bombay.osm.pbf
    python places.py
    python streets.py Bombay.osm.pbf

Third-party Java libraries are resolved by Maven and retain their respective licenses. See `pom.xml` for dependency declarations. The map-data license does not license the application source.
