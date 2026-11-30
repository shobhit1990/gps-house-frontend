export enum OwnedBy {
  MARKET = "market",
  OWN = "own",
}

export const ownedByLabels: Record<OwnedBy, string> = {
  [OwnedBy.MARKET]: "Market",
  [OwnedBy.OWN]: "Own",
};
