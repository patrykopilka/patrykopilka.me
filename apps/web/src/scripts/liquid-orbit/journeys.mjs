import { destinationsFor } from "./destinations.mjs";
export const journeys = [
  ["phase",640],["iris",710],["scan",640],["echo",690],["fold",720],
];
export function chooseJourney(rng=Math.random, destinations=destinationsFor()){
  if(!destinations.length) return null;
  const choice=items=>items[Math.min(items.length-1,Math.max(0,Math.floor(rng()*items.length)))];
  const url=choice(destinations), [mode,ms]=choice(journeys);
  return {url,mode,ms};
}
