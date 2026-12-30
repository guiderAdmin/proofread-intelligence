export type EducationalStage = "Foundational" | "Preparatory" | "Middle";

export type AuditStatus = "Correct" | "Incorrect" | "Missing" | "Needs Review";

export type ReviewDecision = "pending" | "approved" | "flagged" | "dismissed";

export type TaggingWorkflowStep = "upload" | "extract" | "tagging" | "review" | "export";

export type TaggingGranularity = "block" | "whole_page";

export type PositionAnchor = "top" | "middle" | "end" | "full_sheet";

export type ActivityLabelKind = "include_activity" | "exclude_noise";

export type ActivityMatchStrategy = "format" | "theme" | "hybrid";

export type ActivityFormatType =
  | "fill_in_blanks"
  | "mcq"
  | "true_false"
  | "match_columns"
  | "short_qa"
  | "draw_colour_paste"
  | "hands_on_steps"
  | "discussion_roleplay"
  | "table_grid"
  | "worksheet_box"
  | "custom_activity";

export interface ActivityFormatSignature {
  formatType: ActivityFormatType;
  hasNumberedItems: boolean;
  hasBlanks: boolean;
  hasOptionMarkers: boolean;
  hasQuestionMarks: boolean;
  imperativeClass:
    | "visual_creative"
    | "write_fill"
    | "select_match"
    | "observe_experiment"
    | "discuss_share"
    | null;
  lineCount: number;
}

export interface ActivityLabelRuleRecord {
  id: string;
  title: string;
  labelKind: ActivityLabelKind;
  matchStrategy: ActivityMatchStrategy;
  stage?: EducationalStage | "";
  subject?: string;
  activityFormat: string;
  formatSignature?: ActivityFormatSignature;
  headingPattern: string;
  triggerKeywords: string[];
  themeKeywords: string[];
  sampleExcerpt: string;
  typicalZone: PositionAnchor;
  sampleBox?: ActivityBoundingBox;
  enabled: boolean;
  matchCount: number;
  confirmCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AgentDecisionStep {
  step: number;
  agent: string;
  decision: string;
  reasoning: string;
  latencyMs: number;
  metrics?: Record<string, number | string | boolean>;
  timestamp?: string;
}

export interface TagMemoryRuleRecord {
  id: string;
  title: string;
  stage: EducationalStage;
  subject: string;
  activityFormat?: string;
  triggerKeywords: string[];
  sampleExcerpts: string[];
  curricularGoalCode: string;
  competencyCode: string;
  competencyText?: string;
  skillName: string;
  sdgGoals: string[];
  rationale?: string;
  autoApply: boolean;
  source: "approved" | "corrected" | "manual";
  correctedFromCode?: string;
  matchCount: number;
  approvalCount: number;
  dismissCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExtractedActivityBlock {
  id: string;
  pageNumber: number;
  title: string;
  activityFormat: string;
  positionAnchor: PositionAnchor;
  lineStart: number;
  lineEnd: number;
  excerpt: string;
  rawText: string;
  printedTags: { curricularGoals: string[]; competencies: string[]; sdgs: string[] };
  box?: ActivityBoundingBox;
  detectionSource?: "heuristic" | "supervised_label" | "reviewer_mapped";
  matchedLabelTitle?: string;
  matchedByStrategy?: ActivityMatchStrategy;
  labelRuleId?: string;
  memoryMatch?: {
    ruleId: string;
    ruleTitle: string;
    curricularGoalCode: string;
    competencyCode: string;
    competencyText?: string;
    skillName: string;
    sdgGoals: string[];
    rationale?: string;
    confidence: number;
  } | null;
}

export interface ExtractionSummaryStats {
  totalBlocks: number;
  skippedNoise: number;
  midCount: number;
  endCount: number;
  fullSheetCount: number;
  topCount: number;
  memoryMatchedCount: number;
  pendingAiCount: number;
}

export interface ActivityBoundingBox {
  ymin: number; // 0-1000 normalized
  xmin: number; // 0-1000 normalized
  ymax: number; // 0-1000 normalized
  xmax: number; // 0-1000 normalized
}

export interface TaggingConfig {
  enabled: boolean;
  stage?: EducationalStage | "";
  subject?: string;
  targetSdgs?: string[];
  granularity?: TaggingGranularity;
}

export interface ActivityAuditItem {
  id: string;
  activityName: string;
  pageNumber: string;
  pageNum?: number;
  competencyCode: string;
  competencyText?: string;
  curricularGoalCode?: string;
  curricularGoalName?: string;
  whatStudentAchieved: string;
  whyNcfGuidelineFits: string;
  whyCurricularGoalFits?: string;
  whyCompetencyFits?: string;
  whySkillFits?: string;
  sdgGoals: string[];
  whySdgGuidelineFits: string;
  skillName: string;
  auditStatus: AuditStatus;
  reviewDecision?: ReviewDecision;
  printedCompetency?: string;
  printedCurricularGoal?: string;
  printedSkill?: string;
  rawTaskText?: string;
  standard?: string;
  activityFormat?: string;
  sourceExcerpt?: string;
  confidence?: number;
  validationWarnings?: string[];
  box?: ActivityBoundingBox;
  boxSource?: "ai" | "pdf_text" | "ocr_text" | "unverified";
  tagSource?: "ai" | "memory" | "author";
  memoryRuleId?: string;
  positionAnchor?: PositionAnchor;
  lineStart?: number;
  lineEnd?: number;
}

export interface TaggingChatMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  createdAt?: string;
}

export interface TaggingSessionRecord {
  id: string;
  title: string;
  filename: string;
  proofreaderBookId?: string | null;
  stage: EducationalStage;
  subject: string;
  language: "English" | "Hindi";
  taggingGranularity?: TaggingGranularity;
  targetSdgs: string[];
  pageCount: number;
  structuredMarkdown?: string;
  mappedBlocks?: ExtractedActivityBlock[];
  activities: ActivityAuditItem[];
  omittedCount?: number;
  chatHistory: TaggingChatMessage[];
  lastActivePage: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaggingSessionSummary {
  id: string;
  title: string;
  filename: string;
  proofreaderBookId?: string | null;
  stage: EducationalStage;
  subject: string;
  language: "English" | "Hindi";
  taggingGranularity?: TaggingGranularity;
  targetSdgs: string[];
  pageCount: number;
  activityCount: number;
  messageCount: number;
  lastActivePage: number;
  createdAt: string;
  updatedAt: string;
}

export interface NcfGoalCatalogItem {
  goal_id: string;
  goal_name: string;
  description?: string;
  competencies: Array<{
    code: string;
    text: string;
  }>;
}

export interface SdgCatalogItem {
  code: string;
  number?: number;
  title: string;
  description: string;
}

export interface SkillCatalogCategory {
  category_id: string;
  category_name: string;
  items: Array<{
    code: string;
    name: string;
    description: string;
  }>;
}

export interface KnowledgeCatalogResponse {
  stage: EducationalStage;
  subject: string;
  standard?: string;
  goals: NcfGoalCatalogItem[];
  skills: SkillCatalogCategory[];
  sdgs: SdgCatalogItem[];
  stageOptions: EducationalStage[];
  stageSubjectMap: Record<EducationalStage, string[]>;
}
