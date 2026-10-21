import { computed } from 'vue';
import { useChoice } from '../components/composables/useChoice';
import type { FormSelectOption } from '../components/rebased/formSelect';
import { projectLabels } from '../components/utils';
import { type BucketPair, kept, withheld } from '../projections/population';
import { useShowing } from './useShowing';

type Role = 'authored' | 'reviewed' | 'assigned';

const ROLES: readonly FormSelectOption<Role>[] = [
  { value: 'authored', text: 'Authored' },
  { value: 'reviewed', text: 'Reviewed' },
  { value: 'assigned', text: 'Assigned' },
];

export type ProjectPathRecord = { projectFullPath: string };

type Family<Public, Private> = BucketPair<Public, Private> | Public[];

interface RecordFilterOptions<
  Shown extends Role,
  Public extends object,
  Private extends object,
  Grouped extends string,
> {
  byRole: () => Record<Shown, Family<Public, Private>>;
  grouping?: {
    offered: () => readonly FormSelectOption<Grouped>[];
    options: (records: (Public | Private)[], by: Grouped) => string[];
    matching: (records: (Public | Private)[], by: Grouped, selected: string) => (Public | Private)[];
  };
}

const values = <Choice extends string>(options: readonly FormSelectOption<Choice>[]) =>
  options.map(({ value }) => value);

const everythingOr = (everything: string, options: [string, string][]): FormSelectOption[] => [
  { value: '', text: everything },
  ...options.map(([value, text]) => ({ value, text })),
];

const projectOf = (record: object) => (record as Partial<ProjectPathRecord>).projectFullPath;

export function useRecordFilter<
  Shown extends Role,
  Public extends object,
  Private extends object = never,
  Grouped extends string = never,
>({ byRole, grouping }: RecordFilterOptions<Shown, Public, Private, Grouped>) {
  const showing = useShowing();

  const roleOptions = computed(() => ROLES.filter(({ value }) => value in byRole()) as FormSelectOption<Shown>[]);
  const role = useChoice(() => values(roleOptions.value), roleOptions.value[0].value);

  const family = computed(() => byRole()[role.value]);
  const shown = computed(() => (Array.isArray(family.value) ? family.value : showing.of(family.value)));

  const projectOptions = computed(() => {
    const paths = [...new Set(shown.value.flatMap((record) => projectOf(record) || []))].sort();
    return everythingOr('All projects', [...projectLabels(paths)]);
  });
  const project = useChoice(() => values(projectOptions.value), '');
  const inProject = (record: object) => !project.value || projectOf(record) === project.value;

  const groupByOptions = computed(() => grouping?.offered() ?? []);
  const groupBy = useChoice(() => values(groupByOptions.value), groupByOptions.value[0]?.value);

  const inChosenProject = computed(() => shown.value.filter(inProject));

  const showOptions = computed(() =>
    everythingOr(
      'All',
      grouping && groupBy.value
        ? grouping.options(inChosenProject.value, groupBy.value).map((option) => [option, option])
        : [],
    ),
  );
  const show = useChoice(() => values(showOptions.value), '');

  return {
    role,
    roleOptions,
    project,
    projectOptions,
    groupBy,
    groupByOptions,
    show,
    showOptions,
    includePrivate: showing.includePrivate,
    withheld: computed(() => (Array.isArray(family.value) ? 0 : withheld(kept(family.value, inProject)))),
    records: computed(() =>
      grouping && groupBy.value && show.value
        ? grouping.matching(inChosenProject.value, groupBy.value, show.value)
        : inChosenProject.value,
    ),
  };
}
