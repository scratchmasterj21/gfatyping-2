import { createSignal, For, JSXElement, Show } from "solid-js";

import { isCurrentUserStaff } from "../../auth";
import { BuyButton } from "../../components/common/BuyButton";
import { Fa } from "../../components/common/Fa";
import { queryClient } from "../../queries";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../states/notifications";
import { cn } from "../../utils/cn";
import { SHIP_ART } from "./ship-art";
import {
  buyHangarItem,
  HANGAR_KEY,
  hangarItem,
  HangarState,
  setShipLook,
} from "./ship-hangar";
import {
  LOOK_INFO,
  lookItem,
  SHIP_LOOKS,
  SHIP_UPGRADES,
  ShipLook,
  UPGRADE_INFO,
  upgradeItem,
} from "./ship-rules";

/** Pick a ship look and buy looks / upgrades with coins. */
export function ShipHangar(props: {
  state: HangarState;
  /** lesson group finished (opens upgrades) */
  groupDone: (groupId: string) => boolean;
}): JSXElement {
  const [busy, setBusy] = createSignal<string | null>(null);
  const owns = (id: string): boolean =>
    isCurrentUserStaff() || props.state.owned.includes(id);
  const buy = (id: string, label: string): void => {
    if (busy() !== null) return;
    setBusy(id);
    void buyHangarItem(id).then((r) => {
      setBusy(null);
      if (!r.ok) {
        showErrorNotification(r.reason ?? "Couldn't buy that");
        return;
      }
      showSuccessNotification(`${label} is in your hangar!`);
      void queryClient.invalidateQueries({ queryKey: [HANGAR_KEY] });
    });
  };
  const pick = (look: ShipLook): void => {
    void setShipLook(look).catch(() => undefined);
  };

  return (
    <div class="grid gap-2 font-kid">
      <div class="flex flex-wrap gap-2">
        <For each={SHIP_LOOKS}>
          {(look) => {
            const id = lookItem(look);
            const free = look === "classic";
            const mine = (): boolean => free || owns(id);
            return (
              <div
                class={cn(
                  "grid w-24 justify-items-center gap-1 rounded-xl p-2 text-center text-xs",
                  props.state.look === look
                    ? "bg-main text-bg"
                    : "bg-sub-alt text-text",
                )}
              >
                <button
                  type="button"
                  disabled={!mine()}
                  class="cursor-pointer disabled:cursor-default"
                  onClick={() => pick(look)}
                >
                  <img
                    src={SHIP_ART}
                    alt=""
                    class={cn(
                      "h-8 w-auto [image-rendering:pixelated]",
                      LOOK_INFO[look].filter,
                      !mine() && "opacity-60",
                    )}
                  />
                </button>
                <span class="font-bold">{LOOK_INFO[look].name}</span>
                <Show
                  when={mine()}
                  fallback={
                    <BuyButton
                      price={hangarItem(id)?.price ?? 0}
                      coins={props.state.coins}
                      busy={busy() === id}
                      locked={busy() !== null}
                      onBuy={() => buy(id, LOOK_INFO[look].name)}
                    />
                  }
                >
                  <span>{props.state.look === look ? "✓ flying" : "tap"}</span>
                </Show>
              </div>
            );
          }}
        </For>
      </div>
      <div class="grid gap-1.5 sm:grid-cols-3">
        <For each={SHIP_UPGRADES}>
          {(u) => {
            const id = upgradeItem(u);
            const item = hangarItem(id);
            const open = (): boolean =>
              item?.requires === undefined || props.groupDone(item.requires);
            return (
              <div class="grid gap-1 rounded-xl bg-sub-alt p-2 text-sm text-text">
                <div class="font-bold">
                  {UPGRADE_INFO[u].emoji} {UPGRADE_INFO[u].name}
                </div>
                <div class="text-xs text-sub">{UPGRADE_INFO[u].tip}</div>
                <Show
                  when={!owns(id)}
                  fallback={<div class="font-bold text-main">✓ installed</div>}
                >
                  <Show
                    when={open()}
                    fallback={
                      <div class="text-xs text-sub">
                        <Fa icon="fa-lock" /> Finish {item?.requiresName}
                      </div>
                    }
                  >
                    <BuyButton
                      price={item?.price ?? 0}
                      coins={props.state.coins}
                      busy={busy() === id}
                      locked={busy() !== null}
                      onBuy={() => buy(id, UPGRADE_INFO[u].name)}
                    />
                  </Show>
                </Show>
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
}
