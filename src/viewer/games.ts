/** The recorded games on the site, from data/replays/. `run` is the experiment whose first game it is.
 *  data/replays/balanced-blocker.json is not on the site: tests and check pictures use it. */
export const REPLAYS: { name: string; players: number; label: string; run: string }[] = [
  { name: "master-expert", players: 2, label: "Master and expert", run: "master-2" },
  { name: "experts-3", players: 3, label: "Expert, loner and spender", run: "experts-3" },
  { name: "experts-4", players: 4, label: "Expert, loner, spender and instinct", run: "experts-4" },
  { name: "experts-5", players: 5, label: "Expert to balanced, all five", run: "experts-5" },
];

/** The game the replay page opens with, also pictured on the overview. */
export const FIRST_GAME = "experts-4";
