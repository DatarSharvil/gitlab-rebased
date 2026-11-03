import { computed } from 'vue';
import { useChoice } from '../components/composables/useChoice';
import type { FormSelectOption } from '../components/rebased/formSelect';
import { projectLabels } from '../components/utils';
import { type BucketPair, kept, withheld } from '../projections/population';
import type { MergeRequestRole as Role } from './people/mrCollaborators';
import { useShowing } from './useShowing';

const ROLES: readonly FormSelectOption<Role>[] = [
  { value: 'authored', text: 'Authored' },
  { value: 'reviewed', text: 'Reviewed' },
  { value: 'assigned', text: 'Assigned' },
];

export type ProjectPathRecord = { projectFullPath: string };

type Family<Public, Private> = BucketPair<Public, Private> | Public[];

interface RecordFilterOptions<Shown extends Role, Public extends object, Private extends object> {
  byRole: () => Record<Shown, Family<Public, Private>>;
}

const values = <Choice extends string>(options: readonly FormSelectOption<Choice>[]) =>
  options.map(({ value }) => value);

const projectOf = (record: object) => (record as Partial<ProjectPathRecord>).projectFullPath;

export function useRecordFilter<Shown extends Role, Public extends object, Private extends object = never>({
  byRole,
}: RecordFilterOptions<Shown, Public, Private>) {
  const showing = useShowing();

  const roleOptions = computed(() => ROLES.filter(({ value }) => value in byRole()) as FormSelectOption<Shown>[]);
  const role = useChoice(() => values(roleOptions.value), roleOptions.value[0].value);

  const family = computed(() => byRole()[role.value]);
  const shown = computed(() => (Array.isArray(family.value) ? family.value : showing.of(family.value)));

  const projectOptions = computed(() => {
    const paths = [...new Set(shown.value.flatMap((record) => projectOf(record) || []))].sort();
    return [
      { value: '', text: 'All projects' },
      ...[...projectLabels(paths)].map(([value, text]) => ({ value, text })),
    ];
  });
  const project = useChoice(() => values(projectOptions.value), '');
  const inProject = (record: object) => !project.value || projectOf(record) === project.value;

  return {
    role,
    roleOptions,
    project,
    projectOptions,
    includePrivate: showing.includePrivate,
    withheld: computed(() => (Array.isArray(family.value) ? 0 : withheld(kept(family.value, inProject)))),
    records: computed(() => shown.value.filter(inProject)),
  };
}
