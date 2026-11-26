export interface FormSelectOption<Choice extends string = string> {
  readonly value: Choice;
  readonly text: string;
}
