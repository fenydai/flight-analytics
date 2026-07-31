package analytics;

// ==========================================================================================
// Author:      Feny Dai
// Create Date: 2026-07-17
// Description: Entry point: read the CSVs, feed each row to Aggregates,
//              write the outputs. One pass, constant memory per row.
//
// Usage:       java analytics.BtsAggregator <flights.csv> <carriers.csv> <outDir>
//
// Revision History:
//   2026-07-17  Feny Dai  Initial creation.
// ==========================================================================================

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

public final class BtsAggregator {

    public static void main(String[] args) throws IOException {
	if (args.length < 3) {
	    System.err.println("Usage: java analytics.BtsAggregator <flights.csv> <carriers.csv> <outDir>");
	    System.exit(2);
	}
	Path flightsCsv = Path.of(args[0]);
	Path carriersCsv = Path.of(args[1]);
	Path outDir = Path.of(args[2]);
	Files.createDirectories(outDir);

	Aggregates agg = new Aggregates();
	try (BufferedReader r = Files.newBufferedReader(flightsCsv, StandardCharsets.UTF_8)) {
	    FlightRow.Columns columns = new FlightRow.Columns(r.readLine());
	    String line;
	    while ((line = r.readLine()) != null) {
		if (line.isBlank()) {
		    continue;
		}
		agg.add(new FlightRow(line, columns));
	    }
	}
	agg.writeAll(outDir, Csv.readCarrierNames(carriersCsv));

	System.out.println("rows processed: " + agg.rows());
	System.out.println("carriers: " + agg.carriers() + "  routes: " + agg.routes() + "  airports: " + agg.airports());
    }
}
