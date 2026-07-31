// ==========================================================================================
// Author:      Feny Dai
// Create Date: 2026-07-18
// Description: The route card's rules engine. Pure function, no UI: given the
//              ranked carriers on a route, produce the booking verdict and the
//              reasons. Four branches: only operator, statistical tie,
//              punctual-but-thin, clear winner. Hub context is injected so
//              this module stays dependency-free and testable.
//
// Revision History:
//   2026-07-18  Feny Dai  Initial creation.
// ==========================================================================================

export const shortName = (n) =>
  n.replace(" Inc.", "").replace(" Air Lines", "").replace(" Airlines", "").replace(" Airline", "").replace(" Airways", "");

// comp: carriers on the route, best first: {code, name, ot, avg, n}
// origin: departure airport code
// atOwnHub: (carrierCode, airport) => boolean
export function computeVerdict(comp, origin, atOwnHub) {
  const w = comp[0], ru = comp[1];
  const short = shortName;
  const arr = w.avg < 0 ? `typically arrives ${Math.abs(w.avg)} min early`
            : w.avg < 1 ? "typically arrives on the dot"
            : `still averages ${w.avg} min late`;

  const wHome = atOwnHub(w.code, origin);
  const ruHome = ru && atOwnHub(ru.code, origin);
  let hubNote = "";
  if (ru && !wHome && ruHome)
    hubNote = ` The home-airport pattern at work: ${short(ru.name)} is departing its own ${origin} hub (banked-connection penalty); ${short(w.name)} is just passing through.`;
  else if (wHome)
    hubNote = ` Notably, ${short(w.name)} wins despite departing its own ${origin} hub.`;

  let why;
  if (!ru) {
    why = `${short(w.name)} is the only nonstop operator here (${(w.n/30).toFixed(1)}/day). It runs ${w.ot}% on time.`;
  } else if (w.ot - ru.ot < 1.5) {
    why = `${short(w.name)} edges ${short(ru.name)} by under 1.5 points: statistically a tie. Book on price and schedule; punctuality won't differ meaningfully.`;
  } else if (w.n < ru.n * 0.5) {
    why = `${short(w.name)} wins on punctuality (${w.ot}% vs ${ru.ot}%) and ${arr}. The catch is depth: ~${(w.n/30).toFixed(1)} flights/day vs ${short(ru.name)}'s ${(ru.n/30).toFixed(1)}, so ${short(ru.name)} wins on rebooking flexibility if things go wrong.`;
  } else {
    why = `${short(w.name)}: best on-time rate (${w.ot}% vs ${short(ru.name)}'s ${ru.ot}%), ${arr}, and with ~${(w.n/30).toFixed(1)} flights/day it has the schedule depth to recover you if one leg slips.`;
  }

  return { lead: `Book ${short(w.name)}.`, why, hubNote };
}
