-- ==========================================================================================
-- Author:      Feny Dai
-- Create Date: 2026-07-18
-- Description: One query per exhibit on the one-pager, in page order. Each
--              comment carries the card's title and the figures it produces.
--              BtsAggregator.java recomputes the core aggregates as a
--              cross-check.
--
-- Input:       data/flights-2024-09.csv (BTS On-Time table, 582,622 rows)
-- Output:      one result set per exhibit
--
-- Revision History:
--   2026-07-18  Feny Dai  Initial creation.
-- ==========================================================================================

-- ------------------------------------------------------------------------------------------
-- 0) Load. Download the BTS On-Time table from transtats.bts.gov, then:
--
--      sqlite3 flights.db
--      .mode csv
--      .import data/flights-2024-09.csv raw
--
--    The view renames the BTS columns to the short names used below.
CREATE VIEW flights AS
SELECT op_unique_carrier AS carrier,
       tail_num, day_of_month, day_of_week,
       origin, dest,
       CAST(crs_dep_time AS INT)  AS crs_dep_time,
       CASE WHEN arr_delay='' THEN NULL ELSE CAST(arr_delay AS REAL) END AS arr_delay,
       CAST(cancelled AS INT)     AS cancelled,
       cancellation_code,
       CAST(diverted AS INT)      AS diverted,
       CASE WHEN actual_elapsed_time='' THEN NULL
            ELSE CAST(actual_elapsed_time AS REAL) END AS elapsed
FROM raw;

-- ------------------------------------------------------------------------------------------
-- Banner: 5,537 routes, 15 carriers, 340 airports.
SELECT COUNT(DISTINCT origin||'-'||dest) AS routes,
       COUNT(DISTINCT carrier)           AS carriers,
       COUNT(DISTINCT origin)            AS airports
FROM flights;

-- ------------------------------------------------------------------------------------------
-- Map: Where is the network busiest?
-- Top corridors, both directions combined. LAX-SFO leads the nation.
SELECT CASE WHEN origin<dest THEN origin ELSE dest END AS a,
       CASE WHEN origin<dest THEN dest ELSE origin END AS b,
       COUNT(*) AS flights
FROM flights
GROUP BY a, b
ORDER BY flights DESC
LIMIT 30;

-- ------------------------------------------------------------------------------------------
-- 1) What causes flights to be canceled?
-- Weather 73.7%, carrier 18.2%, national airspace 8.1%. Zero security
-- cancellations in 582,622 flights.
SELECT CASE cancellation_code WHEN 'A' THEN 'carrier' WHEN 'B' THEN 'weather'
            WHEN 'C' THEN 'national airspace' WHEN 'D' THEN 'security' END AS cause,
       COUNT(*) AS n,
       ROUND(100.0*COUNT(*)/(SELECT COUNT(*) FROM flights WHERE cancelled=1),1) AS pct
FROM flights WHERE cancelled=1
GROUP BY cause ORDER BY n DESC
;

-- ------------------------------------------------------------------------------------------
-- 2) Do delays follow crowding?
-- One row per calendar date: the share of arrivals more than 15 min late.
-- The candles draw min / median / max per weekday; r = +0.88 against
-- average flights per day.
SELECT day_of_month, day_of_week,
       COUNT(*) AS flights,
       ROUND(100.0*SUM(CASE WHEN cancelled=0 AND arr_delay>15 THEN 1 ELSE 0 END)
             /NULLIF(SUM(CASE WHEN cancelled=0 AND arr_delay IS NOT NULL THEN 1 END),0),1) AS pct_late
FROM flights
GROUP BY day_of_month ORDER BY CAST(day_of_month AS INT)
;

-- ------------------------------------------------------------------------------------------
-- 3) What time of day are delays most common?
-- On-time peaks at 94.0% for 5 AM departures and falls to 78.0% by 8 PM.
SELECT (crs_dep_time/100)%24 AS hour,
       COUNT(*) AS flights,
       ROUND(100.0 * SUM(CASE WHEN cancelled=0 AND arr_delay<=15 THEN 1 ELSE 0 END)
             / NULLIF(SUM(CASE WHEN cancelled=0 AND arr_delay IS NOT NULL THEN 1 END),0), 1) AS on_time_pct
FROM flights
GROUP BY hour
ORDER BY hour
;

-- ------------------------------------------------------------------------------------------
-- 4) Do airlines perform better at their home airports?
-- Mostly no. LEFT JOIN a hand-maintained hub table; FILTER on join success
-- splits each carrier's on-time rate into at-hub and everywhere-else.
-- Spirit loses 5.3 points at its bases, American 3.3, Southwest 3.2;
-- Hawaiian and Frontier run better at home.
WITH hubs(carrier, airport) AS (VALUES
  ('AA','CLT'),('AA','DFW'),('AA','PHX'),('AA','MIA'),
  ('AA','ORD'),('AA','PHL'),('AA','DCA'),('UA','ORD'),
  ('UA','DEN'),('UA','IAH'),('UA','EWR'),('UA','SFO'),
  ('UA','LAX'),('UA','IAD'),('DL','ATL'),('DL','MSP'),
  ('DL','DTW'),('DL','SLC'),('DL','LGA'),('DL','JFK'),
  ('DL','BOS'),('DL','SEA'),('AS','SEA'),('AS','PDX'),
  ('AS','ANC'),('B6','JFK'),('B6','BOS'),('B6','FLL'),
  ('F9','DEN'),('NK','FLL'),('NK','DTW'),('WN','MDW'),
  ('WN','DAL'),('WN','DEN'),('WN','LAS'),('WN','PHX'),
  ('WN','BWI'),('HA','HNL'),('HA','OGG'))
SELECT f.carrier,
       ROUND(100.0*AVG(CASE WHEN arr_delay<=15 THEN 1.0 ELSE 0 END)
             FILTER (WHERE h.airport IS NOT NULL),1) AS at_own_hubs,
       ROUND(100.0*AVG(CASE WHEN arr_delay<=15 THEN 1.0 ELSE 0 END)
             FILTER (WHERE h.airport IS NULL),1)     AS elsewhere
FROM flights f
LEFT JOIN hubs h ON h.carrier = f.carrier AND h.airport = f.origin
WHERE f.cancelled = 0 AND f.diverted = 0 AND f.arr_delay IS NOT NULL
  AND f.carrier IN (SELECT carrier FROM hubs)
GROUP BY f.carrier
ORDER BY elsewhere - at_own_hubs DESC;

-- ------------------------------------------------------------------------------------------
-- 5) Who is quietly early, and who is reliably late?
-- avg_arr ranks all 15 airlines; pct_1h_late is the risk the average hides
-- (strictly more than 60 min late). Spirit: +1.0 avg but 5.9% risk.
-- Republic: -6.1 avg, 2.7% risk, 25,425 flights.
SELECT carrier,
       ROUND(AVG(CASE WHEN cancelled=0 THEN arr_delay END),1) AS avg_arr,
       ROUND(100.0*SUM(CASE WHEN cancelled=0 AND arr_delay>60 THEN 1 ELSE 0 END)
             /NULLIF(SUM(CASE WHEN cancelled=0 AND arr_delay IS NOT NULL THEN 1 END),0),1) AS pct_1h_late,
       COUNT(*) AS flights
FROM flights
GROUP BY carrier ORDER BY avg_arr
;

-- ------------------------------------------------------------------------------------------
-- 6) On your route, which airline should you actually book, and why?
-- The picker's database: every route x carrier (5,537 routes). The 10-flight
-- floor and 1.5-point tie band are applied by dashboard/verdict.js.
SELECT origin, dest, carrier,
       COUNT(*) AS flights,
       ROUND(100.0*SUM(CASE WHEN cancelled=0 AND arr_delay<=15 THEN 1 ELSE 0 END)
             /NULLIF(SUM(CASE WHEN cancelled=0 AND arr_delay IS NOT NULL THEN 1 END),0),1) AS on_time_pct,
       ROUND(AVG(CASE WHEN cancelled=0 THEN arr_delay END),1) AS avg_arr,
       ROUND(AVG(elapsed)) AS gate_to_gate_min
FROM flights
GROUP BY origin, dest, carrier
;

-- 6b) The number line's airport benchmark: on-time share of departures from
--     every origin. No volume floor; the month is a census.
SELECT origin,
       ROUND(100.0*SUM(CASE WHEN arr_delay<=15 THEN 1 ELSE 0 END)
             /SUM(CASE WHEN arr_delay IS NOT NULL THEN 1 END),1) AS on_time_pct,
       COUNT(*) AS departures
FROM flights WHERE cancelled=0 AND diverted=0
GROUP BY origin ORDER BY origin
;

-- ------------------------------------------------------------------------------------------
-- Night: ...and at 2 a.m., where does the fleet sleep?
-- Each tail's last scheduled departure of the day says where it spends the
-- night; diverted legs excluded. ORD averages 140 a night, ATL 139, BOS 138.
WITH last_leg AS (
  SELECT tail_num, day_of_month, dest, carrier,
         ROW_NUMBER() OVER (PARTITION BY tail_num, day_of_month
                            ORDER BY crs_dep_time DESC) AS rn
  FROM flights
  WHERE cancelled=0 AND diverted=0 AND tail_num<>''
)
SELECT dest,
       CAST(ROUND(COUNT(*)/30.0) AS INT) AS avg_per_night
FROM last_leg WHERE rn=1
GROUP BY dest
ORDER BY COUNT(*) DESC LIMIT 26;

-- Top tenant per city: same CTE, group by (dest, carrier), take the leader.
