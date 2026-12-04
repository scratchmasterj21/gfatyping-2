import { PersonalBest, PersonalBests } from "@monkeytype/schemas/shared";
import {
  RankAndCount,
  UserProfile as UserProfileType,
} from "@monkeytype/schemas/users";
import { useQuery } from "@tanstack/solid-query";
import { formatDate } from "date-fns/format";
import { createMemo, For, JSXElement, onMount, Show } from "solid-js";

import {
  evaluateAchievements,
  getEarnedAchievements,
} from "../../../achievements/achievements";
import { achievements } from "../../../achievements/achievements-data";
import { goalForClass } from "../../../constants/grade-goals";
import * as PbTablesModal from "../../../modals/pb-tables";
import { queryClient } from "../../../queries";
import { getFormatting } from "../../../states/core";
import { getSnapshot } from "../../../states/snapshot";
import { cn } from "../../../utils/cn";
import { formatTopPercentage } from "../../../utils/misc";
import { Bar } from "../../common/Bar";
import { Button } from "../../common/Button";
import { Fa } from "../../common/Fa";
import { ActivityCalendar } from "./ActivityCalendar";
import { UserDetails } from "./UserDetails";

export function UserProfile(props: {
  profile: UserProfileType;
  isAccountPage?: true;
  /**
   * Account page only: "top" = header + practice calendar (the kid
   * dashboard covers goals and achievements); "bests" = leaderboard spots
   * and personal-best tables (under Grown-up stats). Omit for everything.
   */
  part?: "top" | "bests";
}): JSXElement {
  const showTop = (): boolean => props.part !== "bests";
  const showBests = (): boolean => props.part !== "top";
  return (
    <div class="grid w-full gap-8">
      <Show when={showTop()}>
        <UserDetails
          profile={props.profile}
          isAccountPage={props.isAccountPage}
        />
      </Show>
      <Show when={props.isAccountPage && props.part === undefined}>
        <GradeGoal />
      </Show>
      <Show when={props.isAccountPage && props.part === undefined}>
        <AchievementsPanel />
      </Show>
      <Show
        when={showBests() && !props.profile.banned && !props.profile.lbOptOut}
      >
        <LeaderboardPosition
          top15={props.profile.allTimeLbs?.time?.["15"]?.["english"]}
          top60={props.profile.allTimeLbs?.time?.["60"]?.["english"]}
        />
      </Show>
      <Show when={showBests()}>
        <div class="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <PbTable
            mode="time"
            mode2={["15", "30", "60", "120"]}
            pbs={props.profile.personalBests.time}
            isAccountPage={props.isAccountPage}
          />
          <PbTable
            mode="words"
            mode2={["10", "25", "50", "100"]}
            pbs={props.profile.personalBests.words}
            isAccountPage={props.isAccountPage}
          />
        </div>
      </Show>
      <Show when={showBests() && props.profile.lbOptOut}>
        <span class="text-center text-xs text-sub">
          Note: This account has opted out of the leaderboards, meaning their
          results aren&apos;t verified by the anticheat system and may not be
          legitimate.
        </span>
      </Show>

      <Show when={showTop()}>
        <ActivityCalendar
          testActivity={props.profile.testActivity}
          isAccountPage={props.isAccountPage}
        />
      </Show>
    </div>
  );
}

function LeaderboardPosition(props: {
  top15?: RankAndCount;
  top60?: RankAndCount;
}): JSXElement {
  const format = getFormatting;

  return (
    <div class="grid w-full grid-cols-1 items-center gap-4 rounded bg-sub-alt p-4 text-sub md:grid-cols-2 lg:grid-cols-3">
      <span class="text-center md:col-span-2 lg:col-span-1">
        All-Time English Leaderboards
      </span>
      <Show when={props.top15 !== undefined}>
        <div class="grid grid-cols-2 gap-x-4">
          <div class="justify-self-end">15 seconds</div>
          <div class="row-span-2 text-3xl text-text">
            {format().rank(props.top15?.rank)}
          </div>
          <div class="justify-self-end text-xs">
            {formatTopPercentage(props.top15)}
          </div>
        </div>
      </Show>
      <Show when={props.top60 !== undefined}>
        <div class="grid grid-cols-2 gap-x-4">
          <div class="justify-self-end">60 seconds</div>
          <div class="row-span-2 text-3xl text-text">
            {format().rank(props.top60?.rank)}
          </div>
          <div class="justify-self-end text-xs">
            {formatTopPercentage(props.top60)}
          </div>
        </div>
      </Show>
    </div>
  );
}

function PbTable<M extends "time" | "words">(props: {
  mode: M;
  mode2: string[];
  pbs: PersonalBests[M];
  isAccountPage?: true;
}): JSXElement {
  const format = getFormatting;

  const bests = createMemo(() =>
    props.mode2.map((mode) => {
      const pbArray = props.pbs[mode] ?? [];

      const best = pbArray.reduce<PersonalBest | undefined>(
        (max, current) => (current.wpm > (max?.wpm ?? 0) ? current : max),
        undefined,
      );

      return {
        mode2: mode,
        pb: best,
      };
    }),
  );

  return (
    <div class="grid grid-cols-[1fr_minmax(0,2rem)] rounded bg-sub-alt">
      <div class="grid grid-cols-2 gap-8 p-4 md:grid-cols-4">
        <For each={bests()}>
          {(item) => (
            <div class="group grid items-center">
              <div
                class={
                  item.pb !== undefined
                    ? "col-start-1 row-start-1 text-center transition-opacity group-hover:opacity-0"
                    : "col-start-1 row-start-1 text-center"
                }
              >
                <div class="text-xs text-sub">
                  {item.mode2} {props.mode === "time" ? "seconds" : "words"}
                </div>
                <div class="text-4xl">
                  {format().typingSpeed(item.pb?.wpm, {
                    showDecimalPlaces: false,
                  })}
                </div>
                <div class="text-xl opacity-75">
                  {format().accuracy(item.pb?.acc, {
                    showDecimalPlaces: false,
                  })}
                </div>
              </div>

              <Show when={item.pb !== undefined}>
                <div class="col-start-1 row-start-1 grid bg-sub-alt text-center text-xs opacity-0 transition-opacity group-hover:opacity-100">
                  <div class="text-sub">
                    {item.mode2} {props.mode === "time" ? "seconds" : "words"}
                  </div>
                  <div>
                    {format().typingSpeed(item.pb?.wpm)}{" "}
                    {format().typingSpeedUnit}
                  </div>
                  <div>{format().typingSpeed(item.pb?.raw)} raw</div>
                  <div>{format().accuracy(item.pb?.acc)} acc</div>
                  <div>{format().percentage(item.pb?.consistency)} con</div>
                  <div class="text-sub">
                    {formatDate(item.pb?.timestamp ?? 0, "dd MMM yyyy")}
                  </div>
                </div>
              </Show>
            </div>
          )}
        </For>
      </div>
      <Show when={props.isAccountPage}>
        <div class="flex h-full flex-col">
          <Button
            balloon={{ text: "Show all personal bests", position: "left" }}
            class="h-full rounded-none rounded-r text-sub hover:text-bg"
            fa={{ icon: "fa-ellipsis-v" }}
            onClick={() => PbTablesModal.show(props.mode)}
          />
        </div>
      </Show>
    </div>
  );
}

function bestDefaultPb(): { wpm: number; acc: number } {
  const arr = getSnapshot()?.personalBests?.time?.["30"] ?? [];
  let wpm = 0;
  let acc = 0;
  for (const pb of arr) {
    if (pb.language === "english" && pb.wpm > wpm) {
      wpm = pb.wpm;
      acc = pb.acc;
    }
  }
  return { wpm, acc };
}

function GradeGoal(): JSXElement {
  const goal = createMemo(() => goalForClass(getSnapshot()?.classId));
  const best = createMemo(() => bestDefaultPb());
  const wpmPercent = (): number => {
    const g = goal();
    if (g === undefined) return 0;
    return Math.min(100, (best().wpm / Math.max(1, g.meets)) * 100);
  };
  const accPercent = (): number => {
    const g = goal();
    if (g === undefined) return 0;
    return Math.min(100, (best().acc / g.acc) * 100);
  };

  return (
    <Show when={goal()}>
      {(g) => (
        <div class="grid gap-3 rounded bg-sub-alt p-4 text-sub">
          <span class="text-center">Grade goal ({getSnapshot()?.classId})</span>
          <div class="grid grid-cols-[4rem_1fr_5rem] items-center gap-3 text-em-sm">
            <span class="justify-self-end">speed</span>
            <Bar percent={wpmPercent()} fill="main" bg="bg" />
            <span class="justify-self-start text-text">
              {Math.round(best().wpm)} / {g().meets} wpm
            </span>
            <span class="justify-self-end">accuracy</span>
            <Bar percent={accPercent()} fill="main" bg="bg" />
            <span class="justify-self-start text-text">
              {Math.round(best().acc)} / {g().acc}%
            </span>
          </div>
        </div>
      )}
    </Show>
  );
}

function AchievementsPanel(): JSXElement {
  onMount(() => {
    void evaluateAchievements().then(() => {
      void queryClient.invalidateQueries({ queryKey: ["achievements"] });
    });
  });

  const earnedQuery = useQuery(() => ({
    queryKey: ["achievements"],
    queryFn: getEarnedAchievements,
  }));

  const isEarned = (id: string): boolean => earnedQuery.data?.has(id) === true;

  const earnedCount = createMemo(
    () => achievements.filter((a) => isEarned(a.id)).length,
  );

  return (
    <div class="grid gap-3 rounded bg-sub-alt p-4 text-sub">
      <span class="text-center">
        Achievements ({earnedCount()}/{achievements.length})
      </span>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <For each={achievements}>
          {(a) => (
            <div
              class={cn(
                "flex items-start gap-3 rounded bg-bg p-3",
                isEarned(a.id) ? "" : "opacity-40",
              )}
            >
              <Fa
                icon={a.icon}
                fixedWidth
                size={1.25}
                class={cn("mt-0.5", isEarned(a.id) ? "text-main" : "text-sub")}
              />
              <div class="grid gap-0.5">
                <span class="leading-tight text-text">{a.name}</span>
                <span class="text-em-xs leading-tight text-sub">
                  {a.description}
                </span>
              </div>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}
