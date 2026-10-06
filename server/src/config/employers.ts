import type { JobSource } from "../database/models/jobMatch";

export type BoardSource = Exclude<JobSource, "demo">;

export interface Employer {
  company: string;
  source: BoardSource;
  // The company's name in its job board links, e.g. "figma" in job-boards.greenhouse.io/figma.
  board: string;
}

// The companies job search downloads, all with student roles when checked in October 2026.
export const employers: Employer[] = [
  { company: "Affirm", source: "greenhouse", board: "affirm" },
  { company: "Akuna Capital", source: "greenhouse", board: "akunacapital" },
  { company: "Anduril", source: "greenhouse", board: "andurilindustries" },
  { company: "Coinbase", source: "greenhouse", board: "coinbase" },
  { company: "Databricks", source: "greenhouse", board: "databricks" },
  { company: "Datadog", source: "greenhouse", board: "datadog" },
  { company: "DoorDash", source: "greenhouse", board: "doordashusa" },
  { company: "DRW", source: "greenhouse", board: "drweng" },
  { company: "Duolingo", source: "greenhouse", board: "duolingo" },
  { company: "Epic Games", source: "greenhouse", board: "epicgames" },
  { company: "Figma", source: "greenhouse", board: "figma" },
  { company: "Flexport", source: "greenhouse", board: "flexport" },
  { company: "Gusto", source: "greenhouse", board: "gusto" },
  { company: "Hudson River Trading", source: "greenhouse", board: "wehrtyou" },
  { company: "IMC Trading", source: "greenhouse", board: "imc" },
  { company: "Lyft", source: "greenhouse", board: "lyft" },
  { company: "Neuralink", source: "greenhouse", board: "neuralink" },
  { company: "Optiver", source: "greenhouse", board: "optiverus" },
  { company: "Pinterest", source: "greenhouse", board: "pinterest" },
  { company: "Point72", source: "greenhouse", board: "point72" },
  { company: "Riot Games", source: "greenhouse", board: "riotgames" },
  { company: "Roblox", source: "greenhouse", board: "roblox" },
  { company: "Robinhood", source: "greenhouse", board: "robinhood" },
  { company: "Rocket Lab", source: "greenhouse", board: "rocketlab" },
  { company: "Samsara", source: "greenhouse", board: "samsara" },
  { company: "Scale AI", source: "greenhouse", board: "scaleai" },
  { company: "SpaceX", source: "greenhouse", board: "spacex" },
  { company: "Stripe", source: "greenhouse", board: "stripe" },
  { company: "Verkada", source: "greenhouse", board: "verkada" },
  { company: "Waymo", source: "greenhouse", board: "waymo" },
  { company: "xAI", source: "greenhouse", board: "xai" },
  { company: "Kitware", source: "lever", board: "kitware" },
  { company: "Palantir", source: "lever", board: "palantir" },
  { company: "Spotify", source: "lever", board: "spotify" },
  { company: "Cursor", source: "ashby", board: "cursor" },
  { company: "Decagon", source: "ashby", board: "decagon" },
  { company: "Notion", source: "ashby", board: "notion" },
  { company: "Perplexity", source: "ashby", board: "perplexity" },
  { company: "Plaid", source: "ashby", board: "plaid" },
  { company: "Ramp", source: "ashby", board: "ramp" },
  { company: "Replit", source: "ashby", board: "replit" },
];
