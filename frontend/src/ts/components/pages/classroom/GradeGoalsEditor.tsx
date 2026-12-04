import { useQuery } from "@tanstack/solid-query";
import { createSignal, For, JSXElement, Show } from "solid-js";

import { GRADES, Grade } from "../../../constants/classes";
import { GRADE_GOALS, GradeGoal } from "../../../constants/grade-goals";
import {
  getLessonSettingsCached,
  gradeGoalsOf,
  LESSON_SETTINGS_KEY,
  setGradeGoal,
} from "../../../lessons/lesson-settings";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { Button } from "../../common/Button";

const numClass =
  "w-16 rounded border border-sub-alt bg-bg px-2 py-1 text-right text-text outline-none focus:ring-2 focus:ring-sub";

/**
 * Admin: the typing goal per grade used on reports and students' stats
 * (meets / exceeds wpm and minimum accuracy, from the latest 3 timed tests).
 */
export function GradeGoalsEditor(props: { highlight?: string }): JSXElement {
  const settings = useQuery(() => ({
    queryKey: LESSON_SETTINGS_KEY,
    queryFn: getLessonSettingsCached,
    staleTime: 30 * 60 * 1000,
  }));
  return (
    <div class="grid gap-2">
      <div class="text-xs font-semibold tracking-wide text-sub uppercase">
        Grade goals
      </div>
      <div class="grid grid-cols-[3rem_auto_auto_auto_auto] items-center gap-x-3 gap-y-1.5 justify-self-start text-sm text-sub">
        <span></span>
        <span>meets (wpm)</span>
        <span>exceeds (wpm)</span>
        <span>accuracy %</span>
        <span></span>
        <For each={GRADES}>
          {(grade) => (
            <GoalRow
              grade={grade}
              goal={gradeGoalsOf(settings.data)[grade]}
              highlight={props.highlight === grade}
            />
          )}
        </For>
      </div>
      <p class="text-xs text-sub">
        Students meet the goal when the middle of their latest 3 timed tests
        reaches the speed with at least that accuracy. Shown on reports and on
        each student&apos;s stats.
      </p>
    </div>
  );
}

function GoalRow(props: {
  grade: Grade;
  goal: GradeGoal;
  highlight: boolean;
}): JSXElement {
  const [edit, setEdit] = createSignal<GradeGoal | undefined>();
  const [saving, setSaving] = createSignal(false);
  const value = (): GradeGoal => edit() ?? props.goal;
  const set = (key: keyof GradeGoal, raw: string): void => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    setEdit({ ...value(), [key]: Math.round(n) });
  };
  const valid = (): boolean => {
    const v = value();
    return (
      v.meets >= 0 &&
      v.exceeds >= v.meets &&
      v.exceeds <= 200 &&
      v.acc >= 0 &&
      v.acc <= 100
    );
  };
  const changed = (): boolean => {
    const e = edit();
    return (
      e !== undefined &&
      (e.meets !== props.goal.meets ||
        e.exceeds !== props.goal.exceeds ||
        e.acc !== props.goal.acc)
    );
  };
  const save = async (goal: GradeGoal): Promise<void> => {
    setSaving(true);
    try {
      await setGradeGoal(props.grade, goal);
      setEdit(undefined);
      showSuccessNotification(`Saved the ${props.grade} goal`);
    } catch (e) {
      console.error(e);
      showErrorNotification("Failed to save the grade goal");
    } finally {
      setSaving(false);
    }
  };
  const isDefault = (): boolean => {
    const d = GRADE_GOALS[props.grade];
    const v = value();
    return v.meets === d.meets && v.exceeds === d.exceeds && v.acc === d.acc;
  };
  return (
    <>
      <span
        class={cn("font-semibold", props.highlight ? "text-main" : "text-text")}
      >
        {props.grade}
      </span>
      <input
        type="number"
        min="0"
        max="200"
        class={numClass}
        aria-label={`${props.grade} meets wpm`}
        value={value().meets}
        onInput={(e) => set("meets", e.currentTarget.value)}
      />
      <input
        type="number"
        min="0"
        max="200"
        class={numClass}
        aria-label={`${props.grade} exceeds wpm`}
        value={value().exceeds}
        onInput={(e) => set("exceeds", e.currentTarget.value)}
      />
      <input
        type="number"
        min="0"
        max="100"
        class={numClass}
        aria-label={`${props.grade} accuracy percent`}
        value={value().acc}
        onInput={(e) => set("acc", e.currentTarget.value)}
      />
      <div class="flex items-center gap-1">
        <Show when={changed()}>
          <Button
            text={saving() ? "saving…" : "save"}
            disabled={saving() || !valid()}
            onClick={() => void save(value())}
          />
        </Show>
        <Show when={!changed() && !isDefault()}>
          <Button
            variant="text"
            class="text-xs"
            text="reset"
            disabled={saving()}
            onClick={() => void save(GRADE_GOALS[props.grade])}
          />
        </Show>
      </div>
    </>
  );
}
