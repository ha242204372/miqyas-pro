export type GuideStep = { id: number; title: string; body: string; href: string; cta: string };

export type GuideSnapshot = {
  progress: { currentStep: number; completedSteps: number[]; hidden: boolean };
  steps: GuideStep[];
  total: number;
};

export const GUIDE_CHANGE_EVENT = "miqyas-guide-change";

export function publishGuideChange(state: GuideSnapshot) {
  window.dispatchEvent(new CustomEvent<GuideSnapshot>(GUIDE_CHANGE_EVENT, { detail: state }));
}

export function guideResumeVisible(state: GuideSnapshot | null) {
  if (!state) return false;
  if (state.progress.completedSteps.length >= state.total) return false;
  return state.progress.hidden;
}
