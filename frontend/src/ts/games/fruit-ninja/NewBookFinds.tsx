import { For, JSXElement, Show } from "solid-js";

import { ARCADE_COINS_PER_STAR } from "../shared/arcade-store";
import { fruitImageUrl } from "./art";
import { FRUIT_BOOK } from "./fruit-rules";

/** "New in your book!" row for the result card. */
export function NewBookFinds(props: { finds: number[] }): JSXElement {
  return (
    <Show when={props.finds.length > 0}>
      <div class="grid w-full gap-1 rounded-xl bg-sub-alt p-3">
        <div class="font-bold text-text">📖 New in your book!</div>
        <div class="flex flex-wrap justify-center gap-2">
          <For each={props.finds}>
            {(n) => {
              const k = FRUIT_BOOK[n - 1];
              return (
                <Show when={k}>
                  {(kind) => (
                    <div class="grid justify-items-center text-xs font-bold text-text">
                      <img
                        src={fruitImageUrl(kind().key)}
                        alt={kind().name}
                        class="h-10 w-10"
                      />
                      {kind().name}
                    </div>
                  )}
                </Show>
              );
            }}
          </For>
        </div>
        <div class="text-xs text-sub">
          +{props.finds.length * ARCADE_COINS_PER_STAR} coins
        </div>
      </div>
    </Show>
  );
}
