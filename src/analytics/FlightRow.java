package analytics;

// ==========================================================================================
// Author:      Feny Dai
// Create Date: 2026-07-17
// Description: One parsed flight, behind typed accessors. Columns resolves the
//              header once; every row after that is an index lookup. Callers
//              never touch raw field positions.
//
// Revision History:
//   2026-07-17  Feny Dai  Initial creation.
// ==========================================================================================

import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class FlightRow {

    /** Column positions, resolved from the CSV header once per file. */
    public static final class Columns {
	private final int day, carrier, sched, elapsed, origin, dest, dep, arr, cancelled, code, diverted;

	public Columns(String headerLine) {
	    Map<String, Integer> col = new HashMap<>();
	    List<String> h = Csv.split(headerLine);
	    for (int i = 0; i < h.size(); i++) {
		col.put(h.get(i), i);
	    }
	    day = col.get("day_of_month");
	    carrier = col.get("op_unique_carrier");
	    sched = col.get("crs_dep_time");
	    elapsed = col.get("actual_elapsed_time");
	    origin = col.get("origin");
	    dest = col.get("dest");
	    dep = col.get("dep_delay");
	    arr = col.get("arr_delay");
	    cancelled = col.get("cancelled");
	    code = col.get("cancellation_code");
	    diverted = col.get("diverted");
	}
    }

    private final List<String> f;
    private final Columns c;

    public FlightRow(String line, Columns columns) {
	this.f = Csv.split(line);
	this.c = columns;
    }

    public int day()            { return (int) Csv.parseD(f.get(c.day)); }
    public String carrier()     { return f.get(c.carrier); }
    public boolean cancelled()  { return Csv.parseD(f.get(c.cancelled)) == 1.0; }
    public boolean diverted()   { return Csv.parseD(f.get(c.diverted)) == 1.0; }
    /** Scheduled hour of day; crs_dep_time is hhmm and 2400 wraps to 0. */
    public int scheduledHour()  { return (((int) Csv.parseD(f.get(c.sched))) / 100) % 24; }
    public String origin()      { return f.get(c.origin); }
    public String dest()        { return f.get(c.dest); }
    public String cancelCode()  { return f.get(c.code).trim(); }
    public String depDelayRaw() { return f.get(c.dep); }
    public String arrDelayRaw() { return f.get(c.arr); }
    public String elapsedRaw()  { return f.get(c.elapsed); }
}
