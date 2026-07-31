package analytics;

// ==========================================================================================
// Author:      Feny Dai
// Create Date: 2026-07-17
// Description: CSV parsing helpers. Quote-aware splitter (city names
//              contain commas) plus the lenient double parse the BTS file needs.
//
// Revision History:
//   2026-07-17  Feny Dai  Initial creation.
// ==========================================================================================

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class Csv {

    private Csv() {}

    /** Minimal RFC-4180 field splitter (handles quoted fields with commas). */
    public static List<String> split(String line) {
	List<String> out = new ArrayList<>();
	StringBuilder cur = new StringBuilder();
	boolean inQuotes = false;
	for (int i = 0; i < line.length(); i++) {
	    char ch = line.charAt(i);
	    if (inQuotes) {
		if (ch == '"') {
		    if (i + 1 < line.length() && line.charAt(i + 1) == '"') {
			cur.append('"');
			i++;
		    } else {
			inQuotes = false;
		    }
		} else {
		    cur.append(ch);
		}
	    } else if (ch == '"') {
		inQuotes = true;
	    } else if (ch == ',') {
		out.add(cur.toString());
		cur.setLength(0);
	    } else if (ch != '\r') {
		cur.append(ch);
	    }
	}
	out.add(cur.toString());
	return out;
    }

    /** Empty and null parse as 0; the BTS file leaves blanks for missing values. */
    public static double parseD(String s) {
	if (s == null || s.isEmpty()) {
	    return 0;
	}
	return Double.parseDouble(s);
    }

    /** carrier code -> display name, from the BTS carriers lookup table. */
    public static Map<String, String> readCarrierNames(Path carriersCsv) throws IOException {
	Map<String, String> names = new HashMap<>();
	try (BufferedReader r = Files.newBufferedReader(carriersCsv, StandardCharsets.UTF_8)) {
	    String line = r.readLine(); // header
	    while ((line = r.readLine()) != null) {
		List<String> f = split(line);
		if (f.size() >= 2) {
		    names.put(f.get(0), f.get(1));
		}
	    }
	}
	return names;
    }
}
