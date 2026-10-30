// Class recipes adapted from Neo-Brutalism UI Library by marieooq (MIT):
// https://github.com/marieooq/neo-brutalism-ui-library

export type NbColor = "violet" | "pink" | "red" | "orange" | "yellow" | "lime" | "cyan" | "white";

/** Interactive fill: 200 at rest, 300 on hover, 400 when pressed. */
export const fill: Record<NbColor, string> = {
  violet: "bg-violet-200 hover:bg-violet-300 active:bg-violet-400",
  pink: "bg-pink-200 hover:bg-pink-300 active:bg-pink-400",
  red: "bg-red-200 hover:bg-red-300 active:bg-red-400",
  orange: "bg-orange-200 hover:bg-orange-300 active:bg-orange-400",
  yellow: "bg-yellow-200 hover:bg-yellow-300 active:bg-yellow-400",
  lime: "bg-lime-200 hover:bg-lime-300 active:bg-lime-400",
  cyan: "bg-cyan-200 hover:bg-cyan-300 active:bg-cyan-400",
  white: "bg-white hover:bg-yellow-200 active:bg-yellow-300",
};

export const disabled =
  "disabled:cursor-not-allowed disabled:border-[#727272] disabled:bg-[#D4D4D4] disabled:text-[#676767] disabled:shadow-none disabled:hover:bg-[#D4D4D4] disabled:active:bg-[#D4D4D4]";

/** A raised white panel. */
export const card = "border-2 border-black rounded-md bg-white shadow-[4px_4px_0px_#000]";

/** The heavier Dialog frame for the one thing on screen that matters. */
export const dialog = "border-4 border-black rounded-md bg-white shadow-[8px_8px_0px_#000]";

export const input =
  "w-full border-2 border-black rounded-md bg-white p-2.5 text-sm outline-none transition-shadow placeholder:text-zinc-500 focus:bg-pink-200 focus:shadow-[2px_2px_0px_#000] disabled:border-[#727272] disabled:bg-[#D4D4D4]";
