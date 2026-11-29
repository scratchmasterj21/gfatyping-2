import { For, JSXElement, Show } from "solid-js";

import { cn } from "../../utils/cn";
import { Arcade, ARCADE_COINS_PER_STAR } from "../shared/arcade-store";
import { fruitImageUrl } from "./art";
import { BOOK_SIZE, FRUIT_BOOK, FruitKind } from "./fruit-rules";

const RARITY: Record<FruitKind["rarity"], string> = {
  common: "",
  uncommon: "rare-ish",
  rare: "rare",
  legendary: "super rare",
};

/** Fruit book: 12 fruits, found ones shown, the rest as "?" shadows. */
export function FruitBook(props: { arcade: Arcade }): JSXElement {
  const found = (n: number): boolean => props.arcade.stars("fruit", n) > 0;
  const count = (): number => FRUIT_BOOK.filter((_, i) => found(i + 1)).length;
  return (
    <div class="grid gap-2 font-kid">
      <div class="text-sm text-sub">
        {count()} / {BOOK_SIZE} found · slice a new fruit for +
        {ARCADE_COINS_PER_STAR} coins
      </div>
      <div class="grid grid-cols-4 gap-2 sm:grid-cols-6">
        <For each={FRUIT_BOOK}>
          {(k, i) => {
            const has = (): boolean => found(i() + 1);
            return (
              <div
                class={cn(
                  "grid justify-items-center gap-0.5 rounded-xl p-1.5 text-center",
                  has() ? "bg-sub-alt text-text" : "bg-sub-alt/50 text-sub",
                )}
                title={has() ? k.name : "Not found yet"}
              >
                <img
                  src={fruitImageUrl(k.key)}
                  alt={has() ? k.name : "unknown fruit"}
                  class={cn(
                    "h-10 w-10",
                    has() ? "" : "opacity-30 brightness-0",
                  )}
                />
                <span class="text-xs leading-tight font-bold">
                  {has() ? k.name : "?"}
                </span>
                <Show when={has() && RARITY[k.rarity] !== ""}>
                  <span class="text-[10px] leading-none text-main">
                    {RARITY[k.rarity]}
                  </span>
                </Show>
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
}
