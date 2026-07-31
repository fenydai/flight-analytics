# What 582,622 Flights Reveal About Flying Smarter

**[View the live dashboard](https://fenydai.github.io/flight-analytics/)**

A one-page interactive dashboard over the complete US domestic flight record,
September 2024: 15 carriers, 5,537 routes, 340 airports. The page is
`dashboard/FlightsOnePager.jsx`; every number on it comes from a query in
`sql/analysis.sql`.

## Data

Reporting Carrier On-Time Performance table, September 2024, Bureau of
Transportation Statistics:
https://www.transtats.bts.gov/DL_SelectFields.aspx?gnoyr_VQ=FGJ&QO_fu146_anzr=b0-gvzr

`data/raw/` is the official raw download. `data/flights-2024-09.csv` is the
working extract the queries read.

## Method

CSV into SQLite, one query per exhibit in `sql/analysis.sql`. On-time means
within 15 minutes of schedule, the DOT definition. A Java program
(`src/analytics/BtsAggregator.java`) recomputes the core aggregates without
SQL; its outputs byte-match `verification/`.

Route card rules: carriers under 10 flights a month are excluded, a lead
under 1.5 points is a tie, verdicts are fixed rules in
`dashboard/verdict.js`. Night census: an aircraft is counted at its last scheduled
stop of the day; cancelled and diverted legs excluded.

## Reproducing

    sqlite3 flights.db
    .mode csv
    .import data/flights-2024-09.csv raw

then run `sql/analysis.sql`. Java cross-check (JDK 11+):

    cd src
    javac analytics/*.java
    java analytics.BtsAggregator ../data/flights-2024-09.csv ../data/carriers.csv out

Tests:

    node --test dashboard/verdict.test.mjs

Rebuilding the site after editing the dashboard:

    npm install react react-dom
    npx esbuild dashboard/entry.jsx --bundle --minify --jsx=automatic --loader:.jsx=jsx --loader:.js=jsx --define:process.env.NODE_ENV='"production"' --outfile=docs/bundle.js

## Layout

    data/          raw BTS download and the working extract
    dashboard/     the page, its data module, the verdict rules and tests
    docs/          the built page, served by GitHub Pages
    sql/           all queries
    verification/  the Java cross-check's reference outputs
    src/           the Java cross-check

## Author
[Feny Dai](https://www.linkedin.com/in/fenygdai/), July 2026.