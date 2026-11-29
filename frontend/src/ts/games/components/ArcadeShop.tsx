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
import {
  Arcade,
  ARCADE_KEY,
  ArcadeGame,
  arcadeItemsFor,
  buyArcadeItem,
  groupName,
  setArcadeLook,
} from "../shared/arcade-store";

/**
 * Coin shop for one arcade game: looks (pick one, "classic" is free) and
 * upgrades / decor (always on once bought). Upgrades wait for a lesson group.
 */
export function ArcadeShop(props: {
  game: ArcadeGame;
  arcade: Arcade;
  /** lesson group finished */
  groupDone: (groupId: string) => boolean;
  /** name of the free look, e.g. "Candy Tower" */
  classicName: string;
  classicEmoji: string;
}): JSXElement {
  const [busy, setBusy] = createSignal<string | null>(null);
  const items = (): ReturnType<typeof arcadeItemsFor> =>
    arcadeItemsFor(props.game);
  const looks = (): ReturnType<typeof arcadeItemsFor> =>
    items().filter((i) => i.kind === "look");
  const extras = (): ReturnType<typeof arcadeItemsFor> =>
    items().filter((i) => i.kind !== "look");
  const owns = (id: string): boolean =>
    isCurrentUserStaff() || props.arcade.owns(id);
  const buy = (id: string, name: string): void => {
    if (busy() !== null) return;
    setBusy(id);
    void buyArcadeItem(id).then((r) => {
      setBusy(null);
      if (!r.ok) {
        showErrorNotification(r.reason ?? "Couldn't buy that");
        return;
      }
      showSuccessNotification(`${name} is yours!`);
      void queryClient.invalidateQueries({ queryKey: [ARCADE_KEY] });
    });
  };
  const pick = (look: string): void => {
    void setArcadeLook(props.game, look).catch(() => undefined);
  };
  const picked = (): string => props.arcade.look(props.game);

  return (
    <div class="grid gap-2 font-kid">
      <Show when={looks().length > 0}>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class={cn(
              "grid w-24 cursor-pointer justify-items-center gap-1 rounded-xl p-2 text-center text-xs",
              picked() === "classic"
                ? "bg-main text-bg"
                : "bg-sub-alt text-text",
            )}
            onClick={() => pick("classic")}
          >
            <span class="text-2xl">{props.classicEmoji}</span>
            <span class="font-bold">{props.classicName}</span>
            <span>{picked() === "classic" ? "✓ using" : "tap"}</span>
          </button>
          <For each={looks()}>
            {(it) => {
              const mine = (): boolean => owns(it.id);
              return (
                <div
                  class={cn(
                    "grid w-24 justify-items-center gap-1 rounded-xl p-2 text-center text-xs",
                    picked() === it.key
                      ? "bg-main text-bg"
                      : "bg-sub-alt text-text",
                  )}
                >
                  <button
                    type="button"
                    disabled={!mine()}
                    title={it.tip}
                    class="cursor-pointer text-2xl disabled:cursor-default disabled:opacity-60"
                    onClick={() => pick(it.key)}
                  >
                    {it.emoji}
                  </button>
                  <span class="font-bold">{it.name}</span>
                  <Show
                    when={mine()}
                    fallback={
                      <BuyButton
                        price={it.price}
                        coins={props.arcade.state().coins}
                        busy={busy() === it.id}
                        locked={busy() !== null}
                        onBuy={() => buy(it.id, it.name)}
                      />
                    }
                  >
                    <span>{picked() === it.key ? "✓ using" : "tap"}</span>
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
      </Show>
      <Show when={extras().length > 0}>
        <div class="grid gap-1.5 sm:grid-cols-2">
          <For each={extras()}>
            {(it) => {
              const open = (): boolean =>
                it.requires === undefined || props.groupDone(it.requires);
              return (
                <div class="grid gap-1 rounded-xl bg-sub-alt p-2 text-sm text-text">
                  <div class="font-bold">
                    {it.emoji} {it.name}
                    <Show when={it.kind === "upgrade"}>
                      <span class="ml-1 text-xs font-normal text-sub">
                        upgrade
                      </span>
                    </Show>
                  </div>
                  <div class="text-xs text-sub">{it.tip}</div>
                  <Show
                    when={!owns(it.id)}
                    fallback={
                      <div class="font-bold text-main">✓ in your shop</div>
                    }
                  >
                    <Show
                      when={open()}
                      fallback={
                        <div class="text-xs text-sub">
                          <Fa icon="fa-lock" /> Finish{" "}
                          {it.requires !== undefined
                            ? groupName(it.requires)
                            : ""}
                        </div>
                      }
                    >
                      <BuyButton
                        price={it.price}
                        coins={props.arcade.state().coins}
                        busy={busy() === it.id}
                        locked={busy() !== null}
                        onBuy={() => buy(it.id, it.name)}
                      />
                    </Show>
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
}
