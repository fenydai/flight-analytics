package analytics;

// ==========================================================================================
// Author:      Feny Dai
// Create Date: 2026-07-17
// Description: The aggregation model. Owns every accumulator privately, takes
//              one FlightRow at a time through add(), and serializes itself
//              with writeAll(). Cell and RouteAgg are private implementation
//              details.
//
// Revision History:
//   2026-07-17  Feny Dai  Initial creation.
// ==========================================================================================

import java.io.IOException;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.TreeMap;

public final class Aggregates {

    /** Per (carrier, day) accumulator. Index meanings documented in writeJson(). */
    private static final class Cell {
	long flights, cancelled, diverted, onTime, arrivedN, depN;
	double sumArr, sumDep;
	// arrival delay buckets: early(<0), 0-15, 15-60, 60-180, 180+
	long b0, b1, b2, b3, b4;
    }

    private static final class RouteAgg {
	// per-carrier: [flights, onTime, arrivedN, sumArrDelay(rounded at output), cancelled]
	final Map<String, long[]> byCarrier = new TreeMap<>();
	long cancelled, onTime, arrivedN, elapsedN;
	double sumArr, sumElapsed;
    }

    private final Map<String, Cell[]> dayCarrier = new TreeMap<>();     // carrier -> Cell[31] (1-indexed by day)
    private final Map<String, long[][]> hourCarrier = new TreeMap<>();  // carrier -> [24][flights,cancelled,onTime,arrivedN,sumDep,depN]
    private final Map<String, RouteAgg> routes = new TreeMap<>();       // "ORG-DST" -> agg
    private final Map<String, Map<String, Long>> airports = new TreeMap<>(); // origin -> carrier -> departures
    private final Map<String, long[]> cancelCodes = new TreeMap<>();    // carrier -> counts for codes A..D
    private long rows = 0;

    /** Fold one flight into every accumulator. Mirrors the DOT definitions used in analysis.sql. */
    public void add(FlightRow row) {
	rows++;
	int day = row.day();
	String car = row.carrier();

	Cell cell = dayCarrier.computeIfAbsent(car, k -> newCells())[day];
	cell.flights++;

	long[] hc = hourCarrier.computeIfAbsent(car, k -> new long[24][6])[row.scheduledHour()];
	hc[0]++;

	RouteAgg ra = routes.computeIfAbsent(row.origin() + "-" + row.dest(), k -> new RouteAgg());
	long[] rc = ra.byCarrier.computeIfAbsent(car, k -> new long[5]);
	rc[0]++;
	airports.computeIfAbsent(row.origin(), k -> new TreeMap<>()).merge(car, 1L, Long::sum);

	if (row.cancelled()) {
	    cell.cancelled++;
	    ra.cancelled++;
	    rc[4]++;
	    hc[1]++;
	    String code = row.cancelCode();
	    if (!code.isEmpty()) {
		int idx = code.charAt(0) - 'A';
		if (idx >= 0 && idx < 4) {
		    cancelCodes.computeIfAbsent(car, k -> new long[4])[idx]++;
		}
	    }
	    return; // no delay stats for cancelled flights
	}
	if (row.diverted()) {
	    cell.diverted++;
	}

	String dep = row.depDelayRaw();
	if (!dep.isEmpty()) {
	    double dd = Csv.parseD(dep);
	    cell.sumDep += dd;
	    cell.depN++;
	    hc[4] += Math.round(dd);
	    hc[5]++;
	}
	String elapsed = row.elapsedRaw();
	if (!elapsed.isEmpty()) {
	    ra.sumElapsed += Csv.parseD(elapsed);
	    ra.elapsedN++;
	}
	String arr = row.arrDelayRaw();
	if (!arr.isEmpty()) {
	    double d = Csv.parseD(arr);
	    cell.sumArr += d;
	    cell.arrivedN++;
	    ra.sumArr += d;
	    ra.arrivedN++;
	    rc[1] += (d <= 15) ? 1 : 0;
	    rc[2]++;
	    rc[3] += Math.round(d);
	    if (d <= 15) { // DOT on-time definition: arrived within 15 minutes
		cell.onTime++;
		ra.onTime++;
		hc[2]++;
	    }
	    hc[3]++;
	    if (d < 0) cell.b0++;
	    else if (d <= 15) cell.b1++;
	    else if (d <= 60) cell.b2++;
	    else if (d <= 180) cell.b3++;
	    else cell.b4++;
	}
    }

    public long rows()     { return rows; }
    public int carriers()  { return dayCarrier.size(); }
    public int routes()    { return routes.size(); }
    public int airports()  { return airports.size(); }

    /** Serialize every aggregate to the output directory. */
    public void writeAll(Path outDir, Map<String, String> carrierNames) throws IOException {
	writeJson(outDir.resolve("aggregates.json"), carrierNames);
	writeHours(outDir.resolve("hours.json"));
	writeRoutes(outDir.resolve("routes.txt"));
	writeAirports(outDir.resolve("airports.txt"));
    }

    private static Cell[] newCells() {
	Cell[] c = new Cell[31];
	for (int i = 0; i < 31; i++) {
	    c[i] = new Cell();
	}
	return c;
    }

    private void writeJson(Path path, Map<String, String> names) throws IOException {
	StringBuilder sb = new StringBuilder(1 << 16);
	sb.append("{\"rows\":").append(rows).append(",\"names\":{");
	boolean first = true;
	for (String car : dayCarrier.keySet()) {
	    if (!first) sb.append(',');
	    first = false;
	    sb.append('"').append(car).append("\":\"").append(names.getOrDefault(car, car).replace("\"", "")).append('"');
	}
	// dayCarrier[carrier][day-1] = [flights,cancelled,onTime,arrivedN,sumArr,sumDep,depN,b0,b1,b2,b3,b4]
	sb.append("},\"dayCarrier\":{");
	first = true;
	for (Map.Entry<String, Cell[]> e : dayCarrier.entrySet()) {
	    if (!first) sb.append(',');
	    first = false;
	    sb.append('"').append(e.getKey()).append("\":[");
	    for (int d = 1; d <= 30; d++) {
		Cell c = e.getValue()[d];
		if (d > 1) sb.append(',');
		sb.append('[').append(c.flights).append(',').append(c.cancelled).append(',').append(c.onTime)
		  .append(',').append(c.arrivedN).append(',').append(Math.round(c.sumArr)).append(',')
		  .append(Math.round(c.sumDep)).append(',').append(c.depN).append(',')
		  .append(c.b0).append(',').append(c.b1).append(',').append(c.b2).append(',')
		  .append(c.b3).append(',').append(c.b4).append(']');
	    }
	    sb.append(']');
	}
	sb.append("},\"cancelCodes\":{");
	first = true;
	for (Map.Entry<String, long[]> e : cancelCodes.entrySet()) {
	    if (!first) sb.append(',');
	    first = false;
	    long[] v = e.getValue();
	    sb.append('"').append(e.getKey()).append("\":[").append(v[0]).append(',').append(v[1])
	      .append(',').append(v[2]).append(',').append(v[3]).append(']');
	}
	sb.append("}}");
	Files.writeString(path, sb.toString(), StandardCharsets.UTF_8);
    }

    /**
     * routes.txt, one line per directional route:
     *   KEY|cancelled|onTime|arrivedN|sumArrDelay|avgElapsedMin|carrier:flights:onTime:arrivedN:sumArr:cancelled,...
     * Per-carrier reliability enables the consumer question "which airline
     * should I pick on this route?".
     */
    private void writeRoutes(Path path) throws IOException {
	try (PrintWriter w = new PrintWriter(Files.newBufferedWriter(path, StandardCharsets.UTF_8))) {
	    for (Map.Entry<String, RouteAgg> e : routes.entrySet()) {
		RouteAgg ra = e.getValue();
		StringBuilder cars = new StringBuilder();
		for (Map.Entry<String, long[]> ce : ra.byCarrier.entrySet()) {
		    long[] v = ce.getValue();
		    if (cars.length() > 0) cars.append(',');
		    cars.append(ce.getKey()).append(':').append(v[0]).append(':').append(v[1])
		        .append(':').append(v[2]).append(':').append(v[3]).append(':').append(v[4]);
		}
		long avgElapsed = ra.elapsedN > 0 ? Math.round(ra.sumElapsed / ra.elapsedN) : 0;
		w.println(e.getKey() + "|" + ra.cancelled + "|" + ra.onTime + "|" + ra.arrivedN + "|"
			+ Math.round(ra.sumArr) + "|" + avgElapsed + "|" + cars);
	    }
	}
    }

    /** hours.json: carrier -> [24 x [flights,cancelled,onTime,arrivedN,sumDep,depN]] */
    private void writeHours(Path path) throws IOException {
	StringBuilder sb = new StringBuilder(1 << 14);
	sb.append('{');
	boolean first = true;
	for (Map.Entry<String, long[][]> e : hourCarrier.entrySet()) {
	    if (!first) sb.append(',');
	    first = false;
	    sb.append('"').append(e.getKey()).append("\":[");
	    for (int h = 0; h < 24; h++) {
		if (h > 0) sb.append(',');
		long[] v = e.getValue()[h];
		sb.append('[').append(v[0]).append(',').append(v[1]).append(',').append(v[2])
		  .append(',').append(v[3]).append(',').append(v[4]).append(',').append(v[5]).append(']');
	    }
	    sb.append(']');
	}
	sb.append('}');
	Files.writeString(path, sb.toString(), StandardCharsets.UTF_8);
    }

    private void writeAirports(Path path) throws IOException {
	try (PrintWriter w = new PrintWriter(Files.newBufferedWriter(path, StandardCharsets.UTF_8))) {
	    for (Map.Entry<String, Map<String, Long>> e : airports.entrySet()) {
		StringBuilder cars = new StringBuilder();
		for (Map.Entry<String, Long> ce : e.getValue().entrySet()) {
		    if (cars.length() > 0) cars.append(',');
		    cars.append(ce.getKey()).append(':').append(ce.getValue());
		}
		w.println(e.getKey() + "|" + cars);
	    }
	}
    }
}
