import { useQuery } from "@tanstack/solid-query";
import { collection, doc, setDoc } from "firebase/firestore";

import { callApi } from "../../api-client";
import { getDb } from "../../firebase";
import { queryClient } from "../../queries";
import { invalidateCoinQueries } from "../../queries/coins";
import { getUserId, isAuthenticated } from "../../states/core";
import { getUserDocShared } from "../../utils/shared-user-doc";
import {
  lookItem,
  SHIP_LOOKS,
  SHIP_UPGRADES,
  ShipLook,
  ShipUpgrade,
  upgradeItem,
} from "./ship-rules";

/**
 * Rescue Ship hangar: ship looks and small upgrades bought with coins.
 * Prices / lesson unlocks mirror api/_lib/catalogs.ts (shipHangar) - the
 * server decides. Owned parts: ownedShipParts (economy); the chosen look:
 * shipLook (cosmetic, written by the client).
 */
export type HangarItem = {
  id: string;
  price: number;
  /** lesson group to finish first */
  requires?: "home-row" | "top-row" | "bottom-row";
  requiresName?: string;
};

export const HANGAR_ITEMS: HangarItem[] = [
  { id: lookItem("ruby"), price: 30 },
  { id: lookItem("mint"), price: 30 },
  { id: lookItem("gold"), price: 50 },
  { id: lookItem("shadow"), price: 50 },
  {
    id: upgradeItem("cell"),
    price: 80,
    requires: "home-row",
    requiresName: "Home Row",
  },
  {
    id: upgradeItem("hull"),
    price: 80,
    requires: "top-row",
    requiresName: "Top Row",
  },
  {
    id: upgradeItem("magnet"),
    price: 80,
    requires: "bottom-row",
    requiresName: "Bottom Row",
  },
];
export const hangarItem = (id: string): HangarItem | undefined =>
  HANGAR_ITEMS.find((i) => i.id === id);

/** TanStack query key (also in COIN_QUERY_KEYS). */
export const HANGAR_KEY = "shipHangarState";

export type HangarState = {
  coins: number;
  owned: string[];
  look: ShipLook;
};

export function hangarStateFromDoc(
  data: Record<string, unknown> | undefined,
): HangarState {
  const raw = (data?.["ownedShipParts"] ?? {}) as Record<string, unknown>;
  const owned = HANGAR_ITEMS.filter((i) => raw[i.id] === true).map((i) => i.id);
  const look = data?.["shipLook"];
  return {
    coins: (data?.["coins"] as number | undefined) ?? 0,
    owned,
    look:
      typeof look === "string" &&
      (SHIP_LOOKS as string[]).includes(look) &&
      (look === "classic" || owned.includes(lookItem(look as ShipLook)))
        ? (look as ShipLook)
        : "classic",
  };
}

/** Upgrades this player owns (they ride along in their runs and rooms). */
export const ownedUpgrades = (owned: readonly string[]): ShipUpgrade[] =>
  SHIP_UPGRADES.filter((u) => owned.includes(upgradeItem(u)));

export function useHangar(enabled: () => boolean): {
  state: () => HangarState;
  ready: () => boolean;
} {
  const query = useQuery(() => ({
    queryKey: [HANGAR_KEY, getUserId()],
    queryFn: async (): Promise<HangarState> => {
      const uid = getUserId();
      if (uid === null) return { coins: 0, owned: [], look: "classic" };
      const snap = await getUserDocShared(uid);
      return hangarStateFromDoc(snap.exists() ? snap.data() : undefined);
    },
    enabled: enabled() && isAuthenticated(),
    staleTime: 5 * 60 * 1000,
  }));
  return {
    state: () => query.data ?? { coins: 0, owned: [], look: "classic" },
    ready: () => !isAuthenticated() || query.data !== undefined,
  };
}

export async function buyHangarItem(
  itemId: string,
): Promise<{ ok: boolean; reason?: string }> {
  try {
    const result = await callApi<{ ok: boolean; reason?: string }>(
      "/api/buy-item",
      { shop: "shipHangar", itemId },
    );
    if (result.ok) invalidateCoinQueries();
    return result;
  } catch (e) {
    console.error("Failed to buy a hangar item:", e);
    return { ok: false, reason: "Something went wrong" };
  }
}

/** Pick the ship's look (own doc, cosmetic). */
export async function setShipLook(look: ShipLook): Promise<void> {
  const uid = getUserId();
  if (uid === null) return;
  queryClient.setQueryData<HangarState>([HANGAR_KEY, uid], (old) =>
    old === undefined ? old : { ...old, look },
  );
  await setDoc(
    doc(collection(getDb(), "users"), uid),
    { shipLook: look },
    { merge: true },
  );
}
