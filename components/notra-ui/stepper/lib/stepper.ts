import type {
  StepperNavigation,
  StepperStep,
  StepperStepState,
} from "../types/stepper";

export function getStepState(
  step: StepperStep,
  index: number,
  value: number
): StepperStepState {
  if (step.error && index <= value) {
    return "error";
  }
  if (index < value) {
    return "complete";
  }
  return index === value ? "current" : "upcoming";
}

export function canSelectStep(
  step: StepperStep | undefined,
  index: number,
  value: number,
  navigation: StepperNavigation
): boolean {
  if (!step || step.disabled || navigation === "none" || index === value) {
    return false;
  }
  return navigation === "free" || index < value;
}

export function defaultFormatProgress(step: number, total: number) {
  return `Step ${step} of ${total}`;
}
