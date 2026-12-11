import { useQuery } from "@tanstack/solid-query";
import { createMemo, createSignal, For, JSXElement, Show } from "solid-js";

import {
  listAllStudents,
  setRankHidden,
  setStudentClass,
  setTeacherRole,
  Student,
} from "../../../classroom/classroom";
import {
  applyRollover,
  lastRolloverAt,
  planRollover,
  restoreGraduate,
  studentsInRollover,
  undoRollover,
} from "../../../classroom/rollover";
import { CLASS_IDS } from "../../../constants/classes";
import { queryClient } from "../../../queries";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { showSimpleModal } from "../../../states/simple-modal";
import { cn } from "../../../utils/cn";
import { Button } from "../../common/Button";
import { EmptyState } from "../../common/EmptyState";
import { Fa } from "../../common/Fa";

const studentsQueryKey = ["classroom", "students"];
const UNASSIGNED = "unassigned";
const GRADUATED = "graduated";
const CLASS_FILTER_ALL = "all";

const selectClass =
  "rounded bg-sub-alt px-2 py-1 text-text outline-none focus:ring-2 focus:ring-sub";

export function StudentsTab(): JSXElement {
  const studentsQuery = useQuery(() => ({
    queryKey: studentsQueryKey,
    queryFn: listAllStudents,
    staleTime: 1000 * 60 * 5, // 5 min — student rosters don't change mid-session
  }));

  const [search, setSearch] = createSignal("");
  const [classFilter, setClassFilter] = createSignal<string>(CLASS_FILTER_ALL);
  const [selected, setSelected] = createSignal(new Set<string>());
  const [bulkTarget, setBulkTarget] = createSignal<string>(CLASS_IDS[0]);
  const [busy, setBusy] = createSignal(false);
  const [savingUid, setSavingUid] = createSignal<string | null>(null);
  const [savedUid, setSavedUid] = createSignal<string | null>(null);

  const everyone = createMemo(() => studentsQuery.data ?? []);
  /** current students (graduates are kept but hidden unless asked for) */
  const students = createMemo(() =>
    everyone().filter((s) => s.graduated !== true),
  );
  const graduates = createMemo(() =>
    everyone().filter((s) => s.graduated === true),
  );
  const unassignedCount = createMemo(
    () => students().filter((student) => student.classId === undefined).length,
  );
  const rolloverAt = createMemo(() => lastRolloverAt(everyone()));

  const invalidate = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: studentsQueryKey });
  };

  const filtered = createMemo<Student[]>(() => {
    const term = search().trim().toLowerCase();
    const cf = classFilter();
    let list = (cf === GRADUATED ? graduates() : students())
      .slice()
      .sort((a, b) => {
        const ca = a.classId ?? "";
        const cb = b.classId ?? "";
        if (ca !== cb) return ca.localeCompare(cb);
        return a.name.localeCompare(b.name);
      });
    if (cf === GRADUATED) {
      // already the graduates
    } else if (cf === UNASSIGNED) {
      list = list.filter((s) => (s.classId ?? UNASSIGNED) === UNASSIGNED);
    } else if (cf !== CLASS_FILTER_ALL) {
      list = list.filter((s) => s.classId === cf);
    }
    if (term === "") return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        (s.email?.toLowerCase().includes(term) ?? false),
    );
  });

  const toggle = (uid: string): void => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const allFilteredSelected = createMemo(() => {
    const list = filtered();
    return list.length > 0 && list.every((s) => selected().has(s.uid));
  });

  const toggleAll = (): void => {
    const list = filtered();
    setSelected((prev) => {
      const next = new Set(prev);
      if (list.every((s) => next.has(s.uid))) {
        for (const s of list) next.delete(s.uid);
      } else {
        for (const s of list) next.add(s.uid);
      }
      return next;
    });
  };

  const assignOne = async (uid: string, value: string): Promise<void> => {
    if (savingUid() !== null) return;
    setSavingUid(uid);
    setSavedUid(null);
    try {
      const target = value === UNASSIGNED ? null : value;
      if (everyone().find((s) => s.uid === uid)?.graduated === true) {
        if (value === GRADUATED) return;
        await restoreGraduate(uid, target);
      } else {
        await setStudentClass(uid, target);
      }
      await invalidate();
      setSavedUid(uid);
      window.setTimeout(() => {
        setSavedUid(null);
      }, 2000);
    } catch (e) {
      showErrorNotification("Failed to update class", { error: e });
    } finally {
      setSavingUid(null);
    }
  };

  const toggleTeacher = async (student: Student): Promise<void> => {
    if (savingUid() !== null) return;
    setSavingUid(student.uid);
    try {
      await setTeacherRole(student.uid, student.teacher !== true);
      await invalidate();
      showSuccessNotification(
        student.teacher === true
          ? `${student.name} is a student again`
          : `${student.name} is now a teacher 🍎`,
      );
    } catch (e) {
      showErrorNotification("Failed to change role", { error: e });
    } finally {
      setSavingUid(null);
    }
  };

  /** finger placement: take a student off every ranking, or put them back */
  const toggleRankHidden = async (student: Student): Promise<void> => {
    if (savingUid() !== null) return;
    const hide = student.rankHidden !== true;
    setSavingUid(student.uid);
    try {
      await setRankHidden(student.uid, hide);
      await invalidate();
      showSuccessNotification(
        hide
          ? `${student.name} is off the rankings until you undo it`
          : `${student.name} is back on the rankings`,
      );
    } catch (e) {
      showErrorNotification("Failed to change rankings", { error: e });
    } finally {
      setSavingUid(null);
    }
  };

  const assignBulk = async (): Promise<void> => {
    const uids = [...selected()];
    if (uids.length === 0) return;
    if (uids.length >= 5) {
      const target = bulkTarget();
      showSimpleModal({
        title: `Assign ${uids.length} students?`,
        text: `Their class will be changed to ${target}.`,
        buttonText: "assign students",
        execFn: async () => {
          const success = await applyBulkAssignment(uids, false);
          return {
            status: success ? "success" : "error",
            message: success
              ? `Updated ${uids.length} students`
              : "Failed to update every student",
          };
        },
      });
      return;
    }
    await applyBulkAssignment(uids);
  };

  const applyBulkAssignment = async (
    uids: string[],
    notify = true,
  ): Promise<boolean> => {
    const target = bulkTarget() === UNASSIGNED ? null : bulkTarget();
    setBusy(true);
    try {
      for (const uid of uids) {
        await setStudentClass(uid, target);
      }
      await invalidate();
      setSelected(new Set<string>());
      if (notify) {
        showSuccessNotification(`Updated ${uids.length} student(s)`);
      }
      return true;
    } catch (e) {
      if (notify) {
        showErrorNotification("Failed to update classes", { error: e });
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  const startNewYear = (): void => {
    const plan = planRollover(students());
    if (plan.moves.length === 0) {
      showErrorNotification("No students in classes to move up");
      return;
    }
    const lines = plan.byClass
      .map(
        (c) =>
          `${c.from} → ${c.to ?? "graduated 🎓"}: ${c.count} student${c.count === 1 ? "" : "s"}`,
      )
      .join("<br>");
    showSimpleModal({
      title: "Start the new school year?",
      text: `Every student moves up one grade and keeps their class letter:<br><br>${lines}<br><br>G6 students graduate: they're hidden from classes and rankings, but their account, coins, house and lessons stay. You can undo this for 30 days.`,
      textAllowHtml: true,
      buttonText: `move ${plan.moves.length} students up`,
      execFn: async () => {
        try {
          await applyRollover(plan);
          await invalidate();
          return {
            status: "success",
            message: `Moved ${plan.moves.length} students up a grade`,
          };
        } catch (e) {
          await invalidate();
          return {
            status: "error",
            message: `Something went wrong - check the class list (${String(e)})`,
          };
        }
      },
    });
  };

  const undoNewYear = (): void => {
    const at = rolloverAt();
    if (at === undefined) return;
    const count = studentsInRollover(everyone(), at).length;
    showSimpleModal({
      title: "Undo the new school year?",
      text: `${count} students go back to the class they were in on ${new Date(at).toLocaleDateString()}, and graduates come back. Class changes you made since then for these students will be replaced.`,
      buttonText: "undo move-up",
      execFn: async () => {
        try {
          const n = await undoRollover(everyone(), at);
          await invalidate();
          return { status: "success", message: `Put ${n} students back` };
        } catch (e) {
          await invalidate();
          return {
            status: "error",
            message: `Could not undo every student (${String(e)})`,
          };
        }
      },
    });
  };

  return (
    <section class="grid gap-4 rounded bg-sub-alt p-4 md:p-6">
      <div>
        <h3 class="text-xl text-text">students and classes</h3>
        <p class="mt-1 text-sm text-sub">
          Assign students to G1A–G6B. Filter unassigned students or select
          several students to update them together.
        </p>
      </div>
      <Show when={unassignedCount() > 0}>
        <button
          type="button"
          class="flex cursor-pointer items-center gap-2 rounded bg-bg px-3 py-2 text-left text-sm text-error"
          onClick={() => setClassFilter(UNASSIGNED)}
        >
          <Fa icon="fa-exclamation-triangle" />
          {unassignedCount()} student
          {unassignedCount() === 1 ? " has" : "s have"} no class. Without a
          class they get default lesson star goals instead of their grade goals.
          Tap to see them.
        </button>
      </Show>
      <div class="grid gap-3">
        <div class="flex flex-wrap gap-2 text-sm">
          <Button
            variant="text"
            active={classFilter() === CLASS_FILTER_ALL}
            text={`All ${students().length}`}
            onClick={() => setClassFilter(CLASS_FILTER_ALL)}
          />
          <Button
            variant="text"
            active={classFilter() === UNASSIGNED}
            text={`Unassigned ${unassignedCount()}`}
            onClick={() => setClassFilter(UNASSIGNED)}
          />
          <Show when={graduates().length > 0}>
            <Button
              variant="text"
              active={classFilter() === GRADUATED}
              text={`Graduated ${graduates().length}`}
              onClick={() => setClassFilter(GRADUATED)}
            />
          </Show>
        </div>
        <div class="flex gap-2">
          <input
            type="text"
            class="w-full rounded bg-bg px-3 py-2 text-text outline-none focus:ring-2 focus:ring-sub"
            placeholder="search name or email..."
            value={search()}
            onInput={(e) => setSearch(e.currentTarget.value)}
          />
          <select
            class={selectClass}
            value={classFilter()}
            onChange={(e) => setClassFilter(e.currentTarget.value)}
          >
            <option value={CLASS_FILTER_ALL}>all classes</option>
            <option value={UNASSIGNED}>unassigned</option>
            <For each={CLASS_IDS}>{(c) => <option value={c}>{c}</option>}</For>
            <Show when={graduates().length > 0}>
              <option value={GRADUATED}>graduated</option>
            </Show>
          </select>
        </div>

        <Show when={selected().size > 0}>
          <div class="flex flex-wrap items-center gap-2 rounded bg-bg p-2">
            <span class="text-sub">{selected().size} selected</span>
            <select
              class={selectClass}
              value={bulkTarget()}
              onChange={(e) => setBulkTarget(e.currentTarget.value)}
            >
              <For each={CLASS_IDS}>
                {(c) => <option value={c}>{c}</option>}
              </For>
              <option value={UNASSIGNED}>unassigned</option>
            </select>
            <Button
              text={busy() ? "assigning..." : "assign"}
              onClick={() => void assignBulk()}
              disabled={busy()}
            />
            <Button
              variant="text"
              text="clear selection"
              onClick={() => setSelected(new Set<string>())}
            />
          </div>
        </Show>

        <Show when={studentsQuery.isLoading}>
          <div class="text-sub">loading students...</div>
        </Show>
        <Show when={!studentsQuery.isLoading && !studentsQuery.isError}>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="text-sub">
                <tr>
                  <th class="p-2">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected()}
                      onChange={toggleAll}
                    />
                  </th>
                  <th class="p-2">name</th>
                  <th class="p-2">email</th>
                  <th class="p-2">class</th>
                  <th class="p-2">role</th>
                  <th class="p-2">rankings</th>
                </tr>
              </thead>
              <tbody>
                <For each={filtered()}>
                  {(student) => (
                    <tr
                      class={
                        student.classId === undefined
                          ? "border-t border-sub bg-bg"
                          : "border-t border-sub-alt"
                      }
                    >
                      <td class="p-2">
                        <input
                          type="checkbox"
                          checked={selected().has(student.uid)}
                          onChange={() => toggle(student.uid)}
                        />
                      </td>
                      <td class="p-2 text-text">
                        {student.name}
                        <Show when={student.teacher === true}>
                          <span class="ml-1" title="Teacher">
                            🍎
                          </span>
                        </Show>
                      </td>
                      <td class="p-2 text-sub">{student.email ?? "—"}</td>
                      <td class="p-2">
                        <div class="flex items-center gap-2">
                          <select
                            class={selectClass}
                            value={
                              student.graduated === true
                                ? GRADUATED
                                : (student.classId ?? UNASSIGNED)
                            }
                            disabled={savingUid() !== null || busy()}
                            onChange={(e) =>
                              void assignOne(student.uid, e.currentTarget.value)
                            }
                          >
                            <option value={UNASSIGNED}>unassigned</option>
                            <For each={CLASS_IDS}>
                              {(c) => <option value={c}>{c}</option>}
                            </For>
                            <Show when={student.graduated === true}>
                              <option value={GRADUATED}>graduated 🎓</option>
                            </Show>
                          </select>
                          <Show when={savingUid() === student.uid}>
                            <Fa icon="fa-spinner" spin class="text-sub" />
                          </Show>
                          <Show when={savedUid() === student.uid}>
                            <Fa icon="fa-check" class="text-main" />
                          </Show>
                        </div>
                      </td>
                      <td class="p-2">
                        <button
                          type="button"
                          class={
                            student.teacher === true
                              ? "cursor-pointer rounded-full bg-main px-3 py-1 text-xs font-bold text-bg"
                              : "cursor-pointer rounded-full bg-sub-alt px-3 py-1 text-xs text-sub hover:text-text"
                          }
                          title={
                            student.teacher === true
                              ? "Teacher: skips student rules, left out of class stats. Click to make a student."
                              : "Make this account a teacher"
                          }
                          disabled={savingUid() !== null || busy()}
                          onClick={() => void toggleTeacher(student)}
                        >
                          {student.teacher === true ? "🍎 teacher" : "student"}
                        </button>
                      </td>
                      <td class="p-2">
                        <Show when={student.teacher !== true}>
                          <button
                            type="button"
                            class={cn(
                              "cursor-pointer rounded-full px-3 py-1 text-xs",
                              student.rankHidden === true
                                ? "bg-error font-bold text-bg"
                                : "bg-sub-alt text-sub hover:text-text",
                            )}
                            title={
                              student.rankHidden === true
                                ? `Hidden from every leaderboard${
                                    student.rankHiddenAt !== undefined
                                      ? ` since ${new Date(student.rankHiddenAt).toLocaleDateString()}`
                                      : ""
                                  }. Click to put back.`
                                : "Hide from every leaderboard (class, grade, school, global) until you undo it, e.g. not using home row fingers"
                            }
                            disabled={savingUid() !== null || busy()}
                            onClick={() => void toggleRankHidden(student)}
                          >
                            <Fa
                              icon={
                                student.rankHidden === true
                                  ? "fa-eye-slash"
                                  : "fa-trophy"
                              }
                              class="mr-1"
                            />
                            {student.rankHidden === true ? "hidden" : "shown"}
                          </button>
                        </Show>
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
            <Show when={filtered().length === 0}>
              <EmptyState
                icon="fa-search"
                title="No students found"
                hint="Try a different name or class filter."
              />
            </Show>
          </div>
        </Show>
        <Show when={studentsQuery.isError}>
          <div class="flex flex-wrap items-center gap-3 rounded bg-bg p-4 text-error">
            <span>Could not load students.</span>
            <Button
              text={studentsQuery.isFetching ? "retrying..." : "retry"}
              disabled={studentsQuery.isFetching}
              onClick={() => void studentsQuery.refetch()}
            />
          </div>
        </Show>
      </div>

      <div class="grid gap-2 rounded bg-bg p-4">
        <h4 class="flex items-center gap-2 text-lg text-text">
          <Fa icon="fa-graduation-cap" />
          new school year
        </h4>
        <p class="text-sm text-sub">
          At the start of the year, move every student up one grade (G3A → G4A).
          G6 students graduate. Coins, houses, avatars and lessons all stay.
        </p>
        <div class="flex flex-wrap gap-2">
          <Button
            text="move everyone up a grade..."
            disabled={busy() || studentsQuery.isLoading}
            onClick={startNewYear}
          />
          <Show when={rolloverAt()}>
            {(at) => (
              <Button
                variant="text"
                text={`undo move-up from ${new Date(at()).toLocaleDateString()}`}
                onClick={undoNewYear}
              />
            )}
          </Show>
        </div>
      </div>
    </section>
  );
}
