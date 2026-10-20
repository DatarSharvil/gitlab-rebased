export interface FormSelectOption<Choice extends string = string> {
  readonly value: Choice;
  readonly text: string;
}

export const FORM_SELECT = [
  'gl-appearance-none gl-w-full gl-h-7 gl-pl-4 gl-pr-8 gl-text-base gl-leading-20 gl-text-default gl-truncate gl-cursor-pointer',
  'peer gl-border-1 gl-border-control gl-rounded-lg gl-bg-control-default focus-visible:gl-focus',
  'disabled:gl-bg-control-disabled disabled:gl-text-disabled disabled:gl-cursor-not-allowed',
  'gl-transition-colors gl-duration-medium gl-ease',
].join(' ');
