// Kept as a thin compatibility layer: the old two-pose pictograms were
// replaced in Dec. 2026 by the articulated animations (exerciseRig.ts +
// exerciseMotions.ts). Anything still importing from here gets the new clips.
export { getExerciseClip as getPictogramShape } from './exerciseMotions';
