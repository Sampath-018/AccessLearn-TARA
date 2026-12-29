export const STAGE_NAMES = Object.freeze({
  "1": "Initial Prototype",
  "2": "Base Version",
  "3": "Account Version",
  "4": "Learning Version",
  "5": "Accessibility Version",
  "6": "Administration Version",
  "7": "Evaluation Version",
  "8": "AccessLearn Studio",
  "9": "AccessLearn Campus"
})
export const stageName = stage => STAGE_NAMES[stage] || "Project Version"
