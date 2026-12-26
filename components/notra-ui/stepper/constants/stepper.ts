import type { StepperStepState } from "../types/stepper";

export const STEPPER_EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";

export const STEPPER_STATE_LABELS: Record<StepperStepState, string | null> = {
  complete: "Selesai",
  current: "Langkah saat ini",
  error: "Perlu diperbaiki",
  upcoming: null,
};

export const STEPPER_SWEEP_KEYFRAMES: Keyframe[] = [
  { maskPosition: "-60% 0" },
  { maskPosition: "160% 0" },
];

export const STEPPER_SWEEP_MS = 900;
export const STEPPER_SWEEP_LOOP_MS = 1600;

/** Rail geometry the fit check adds up: circle, title gap, connector, gaps. */
export const STEPPER_RAIL_INDICATOR_PX = 28;
export const STEPPER_RAIL_TITLE_GAP_PX = 10;
export const STEPPER_RAIL_MIN_CONNECTOR_PX = 24;
export const STEPPER_RAIL_GAP_PX = 12;
