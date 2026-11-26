/** Browser-safe labels and protocol for subchecks of the existing B stage. */
export const SCRIPT_QUALITY_CHECKS=['naturalness','nonRedundancy','contextRelevance','informationValue'] as const;
export const QUALITY_PARENT={naturalness:'coherence',nonRedundancy:'coherence',contextRelevance:'coverage',informationValue:'coverage'} as const;
export const SCRIPT_QUALITY_PROTOCOL='substantive-narrative-v2: complete independent reading; only substantive misunderstanding, unfairness or misleading material omission blocks. Stylistic preferences and repetition without a material effect are advisory, not reasons to withhold the edition.';
export const SCRIPT_QUALITY_LABELS={naturalness:'Naturalezza del parlato',nonRedundancy:'Ripetizioni informative',contextRelevance:'Pertinenza del contesto',informationValue:'Contributo informativo'} as const;
