/**
 * 新闻研究链类型定义（《详设_1 §10》）
 */

/** 研究任务分页查询 */
export interface ResearchTaskQuery {
  pageNum: number;
  pageSize: number;
  status?: string;
  taskType?: string;
  researchPeriod?: string;
  entryType?: string;
}

/** 研究任务视图对象 */
export interface ResearchTaskVO {
  pkId: number | string;
  taskCode: string;
  taskType?: string;
  status?: string;
  statusText?: string;
  materialIds?: string;
  subjectRefs?: string;
  workflowVersion?: string;
  promptVersion?: string;
  runId?: string;
  errorCode?: string;
  createTime?: string;
  updateTime?: string;
  // —— 模块二新增字段（详设_2 §8/§19.2）——
  researchQuestion?: string;
  researchPeriod?: string;
  researchPeriodText?: string;
  entryType?: string;
  entryTypeText?: string;
  assetType?: string;
  instrumentRefs?: string;
  asOfTime?: string;
  agentRequired?: number;
  executionRoute?: string;
  priority?: number;
  timeoutSeconds?: number;
  maxRetry?: number;
  retryCount?: number;
  queuedAt?: string;
  startedAt?: string;
  finishedAt?: string;
  notifyChannels?: string;
  notifyStatus?: string;
  cancelReason?: string;
  createBy?: number | string;
  updateBy?: number | string;
  remark?: string;
}

/** 研究任务创建表单 */
export interface ResearchTaskForm {
  taskType: string;
  materialIds?: string;
  instrumentRefs?: string;
  subjectRefs?: string;
  snapshotId?: number | string;
  workflowVersion?: string;
  promptVersion?: string;
  idempotencyKey?: string;
  // —— 模块二新增：引导式创建核心输入 + 高级选项 ——
  researchQuestion?: string;
  researchPeriod?: string;
  entryType?: string;
  notifyChannels?: string;
}

/** AI 研究草稿视图对象 */
export interface AiResearchDraftVO {
  pkId: number | string;
  researchTaskId: number | string;
  runId?: string;
  modelVersion?: string;
  summary?: string;
  factCandidates?: string;
  impactScopeCandidate?: string;
  impactLevelCandidate?: string;
  directionCandidate?: string;
  subjectCandidates?: string;
  citations?: string;
  counterQuestions?: string;
  warnings?: string;
  validationStatus?: string;
  validationStatusText?: string;
  createTime?: string;
  // —— 模块二新增字段（详设_2 §9.4 输出保留清单）——
  draftKind?: string;
  draftKindText?: string;
  invocationId?: number | string;
  agentRunId?: number | string;
  workflowVersion?: string;
  promptVersion?: string;
  schemaVersion?: string;
  modelName?: string;
  tokensUsed?: number;
  durationMs?: number | string;
  finishedAt?: string;
  predictionDraft?: string;
  followUpDataRequired?: string;
  validationResult?: string;
  validationErrorCode?: string;
  reviewStatus?: string;
  reviewerId?: number | string;
  reviewedAt?: string;
}

/** 研究事件分页查询 */
export interface ResearchEventQuery {
  pageNum: number;
  pageSize: number;
  status?: string;
  subjectType?: string;
}

/** 研究事件视图对象 */
export interface ResearchEventVO {
  pkId: number | string;
  eventCode: string;
  eventType?: string;
  impactScope?: string;
  impactLevel?: string;
  direction?: string;
  directionText?: string;
  subjectType?: string;
  subjectId?: number | string;
  status?: string;
  statusText?: string;
  sourceRefs?: string;
  createTime?: string;
}

/** 事件证据视图对象 */
export interface EventEvidenceVO {
  pkId: number | string;
  researchEventId: number | string;
  evidenceType?: string;
  evidenceTypeText?: string;
  sourceId?: number | string;
  sourceRef?: string;
  publishedAt?: string;
  contentHash?: string;
  quoteText?: string;
  createTime?: string;
}

/** 研究材料清单分页查询 */
export interface ResearchMaterialQuery {
  pageNum: number;
  pageSize: number;
  keyword?: string;
  publishedAtStart?: string;
  publishedAtEnd?: string;
}

/** 研究材料视图对象（原始快照，供创建研究任务时勾选） */
export interface ResearchMaterialVO {
  pkId: number | string;
  snapshotId?: string;
  externalId?: string;
  sourceId?: number | string;
  sourceCode?: string;
  sourceName?: string;
  sourceGroupId?: number | string;
  publishedAt?: string;
  observedAt?: string;
  authorizationStatus?: string;
  rawContent?: string;
  contentHash?: string;
  availableAt?: string;
  rawContentReference?: string;
}

/* ================================================================================
 * 模块二「研究与候选发现」新增类型（《详设_2》冻结契约）
 * 约定：数字主键/外键一律 number | string 联合类型，防雪花 ID 精度丢失；
 *      VO 字段 = 后端实体 camelCase 镜像 + xxxText 中文描述字段。
 * ================================================================================ */

/** 任务执行/重试记录（quantpf_research_task_run） */
export interface TaskRunVO {
  pkId: number | string;
  runNo?: number;
  runId?: string;
  status?: string;
  statusText?: string;
  startedAt?: string;
  finishedAt?: string;
  durationMs?: number | string;
  errorCode?: string;
  errorMessage?: string;
  executionRoute?: string;
}

/** Dify 调用留痕（quantpf_dify_invocation） */
export interface DifyInvocationVO {
  pkId: number | string;
  invocationId?: string;
  requestId?: string;
  workflowName?: string;
  workflowVersion?: string;
  status?: string;
  statusText?: string;
  tokensUsed?: number;
  durationMs?: number | string;
  sseEventCount?: number;
  startedAt?: string;
  finishedAt?: string;
  errorCode?: string;
}

/** 智能体运行记录（quantpf_agent_run，TradingAgents） */
export interface AgentRunVO {
  pkId: number | string;
  agentRunId?: string;
  researchTaskId?: number | string;
  researchMode?: string;
  researchModeText?: string;
  maxRounds?: number;
  actualRounds?: number;
  status?: string;
  statusText?: string;
  rolesExpected?: string;
  rolesCompleted?: string;
  rolesMissing?: string;
  modelMetadata?: string;
  tokensUsed?: number;
  durationMs?: number | string;
  submittedAt?: string;
  startedAt?: string;
  finishedAt?: string;
  resultSummary?: string;
  warnings?: string;
  createTime?: string;
}

/** 智能体辩论角色发言（quantpf_agent_debate_message，原文不被汇总层篡改） */
export interface AgentDebateMessageVO {
  pkId: number | string;
  agentRunPk?: number | string;
  roundNo?: number;
  roleCode?: string;
  roleCodeText?: string;
  stance?: string;
  stanceText?: string;
  content?: string;
  citations?: string;
  confidenceRaw?: string;
  tokensUsed?: number;
  modelName?: string;
  createOrder?: number;
  createTime?: string;
}

/** 通知发送记录（quantpf_research_notify_record） */
export interface ResearchNotifyRecordVO {
  pkId: number | string;
  bizType?: string;
  bizId?: number | string;
  channel?: string;
  receiverId?: number | string;
  title?: string;
  contentSummary?: string;
  contentRef?: string;
  sendStatus?: string;
  sendStatusText?: string;
  errorMessage?: string;
  sentAt?: string;
}

/** 任务时间线聚合（基本信息 + runs + invocation + agentRun 一次返回） */
export interface TaskTimelineVO {
  task: ResearchTaskVO;
  runs?: TaskRunVO[];
  invocation?: DifyInvocationVO;
  agentRun?: AgentRunVO;
}

/** 智能体运行详情聚合（run + 辩论消息 + 任务信息 + 通知记录） */
export interface AgentRunDetailVO {
  run: AgentRunVO;
  messages?: AgentDebateMessageVO[];
  taskCode?: string;
  taskStatus?: string;
  notifyRecords?: ResearchNotifyRecordVO[];
}

/** 智能体运行分页查询 */
export interface AgentRunQuery {
  pageNum: number;
  pageSize: number;
  status?: string;
  researchMode?: string;
}

/** 智能体任务提交表单（引导式：核心 3 项 + 高级选项） */
export interface AgentTaskSubmitForm {
  materialIds?: string;
  subjectRefs?: string;
  researchQuestion: string;
  researchPeriod: string;
  researchMode: string;
  /** 通知渠道（逗号分隔，如 SSE,EMAIL） */
  notifyChannels?: string;
  idempotencyKey?: string;
}

/** 事实主张分页查询 */
export interface ResearchClaimQuery {
  pageNum: number;
  pageSize: number;
  verificationStatus?: string;
  claimType?: string;
  keyword?: string;
}

/** 主张↔证据关联（quantpf_research_evidence_link） */
export interface ResearchEvidenceLinkVO {
  pkId: number | string;
  claimId?: number | string;
  evidenceType?: string;
  evidenceTypeText?: string;
  eventEvidenceId?: number | string;
  materialId?: number | string;
  materialVersion?: string;
  sourceRef?: string;
  supportLevel?: string;
  supportLevelText?: string;
  /** 是否独立来源（转载不算独立） */
  independenceFlag?: number | boolean;
  createTime?: string;
}

/** 事实主张视图对象（quantpf_research_claim，详情含证据链） */
export interface ResearchClaimVO {
  pkId: number | string;
  claimCode?: string;
  researchTaskId?: number | string;
  draftId?: number | string;
  thesisId?: number | string;
  claimType?: string;
  claimTypeText?: string;
  statement?: string;
  subjectType?: string;
  subjectRef?: number | string;
  materialId?: number | string;
  materialVersion?: string;
  quoteText?: string;
  quoteLocation?: string;
  publishedAt?: string;
  availableAt?: string;
  verificationStatus?: string;
  verificationStatusText?: string;
  verificationMethod?: string;
  verifierId?: number | string;
  reviewReason?: string;
  /** EXPLICIT/INFERRED（AI 候选标记，非核验结论） */
  certainty?: string;
  version?: number;
  createTime?: string;
  evidenceLinks?: ResearchEvidenceLinkVO[];
}

/** 主张人工核验表单（仅允许三态迁移，理由必填） */
export interface ClaimVerifyForm {
  targetVersion: number;
  verificationStatus: 'VERIFIED' | 'CONFLICTED' | 'INVALIDATED';
  reason: string;
}

/** 筛选运行分页查询 */
export interface ScreeningRunQuery {
  pageNum: number;
  pageSize: number;
  entryType?: string;
  status?: string;
}

/** 筛选运行视图对象（quantpf_screening_run，只增不改可回放） */
export interface ScreeningRunVO {
  pkId: number | string;
  runCode?: string;
  entryType?: string;
  entryTypeText?: string;
  assetScope?: string;
  triggerSource?: string;
  triggerSourceText?: string;
  ruleVersion?: string;
  scoreVersion?: string;
  asOfTime?: string;
  candidateCount?: number;
  rejectCount?: number;
  deferCount?: number;
  status?: string;
  statusText?: string;
  startedAt?: string;
  finishedAt?: string;
}

/** 筛选手动触发表单 */
export interface ScreeningTriggerForm {
  entryType: string;
  /** 资产范围（市场/行业/品种池 JSON，可选） */
  assetScope?: string;
  triggerSource: string;
}

/** 候选评估分页查询 */
export interface CandidateQuery {
  pageNum: number;
  pageSize: number;
  screeningRunId?: number | string;
  resultType?: string;
}

/** 候选评估视图对象（quantpf_candidate_assessment） */
export interface CandidateAssessmentVO {
  pkId: number | string;
  screeningRunId?: number | string;
  subjectType?: string;
  subjectRef?: number | string;
  instrumentId?: number | string;
  stage?: string;
  stageText?: string;
  resultType?: string;
  resultTypeText?: string;
  reasonCode?: string;
  reasonCodeText?: string;
  /** 9 项硬门禁逐项结果（JSON 字符串：gate/passed/evidenceRef） */
  hardGateResults?: string;
  /** 研究分（四维合计满分 70，不得当总分） */
  researchScore?: number | string;
  dimensionScores?: string;
  rankWithinRun?: number;
  scoreExplanation?: string;
  validUntil?: string;
  createTime?: string;
}

/** 研究卡分页查询 */
export interface ResearchCardQuery {
  pageNum: number;
  pageSize: number;
  researchStatus?: string;
  opportunityStatus?: string;
  assetType?: string;
}

/** 研究决策卡视图对象（quantpf_research_card，版本化只增不改） */
export interface ResearchCardVO {
  pkId: number | string;
  cardCode?: string;
  cardVersion?: number;
  previousCardId?: number | string;
  assetType?: string;
  subjectRef?: number | string;
  instrumentRef?: number | string;
  direction?: string;
  researchPeriod?: string;
  researchPeriodText?: string;
  /** 普通语言结论（第一层展示） */
  researchConclusion?: string;
  researchStatus?: string;
  researchStatusText?: string;
  messageValidity?: string;
  opportunityStatus?: string;
  opportunityStatusText?: string;
  priceSupportsThesis?: string;
  handoffStatus?: string;
  asOfTime?: string;
  validUntil?: string;
  shortTermExpectation?: string;
  mediumTermExpectation?: string;
  longTermExpectation?: string;
  createTime?: string;
  // —— 第二/三层披露字段（实体镜像，后端未返回时界面降级为 '-'）——
  marketState?: string;
  pricePosition?: string;
  volumeState?: string;
  openInterestState?: string;
  satisfiedConditions?: string;
  unsatisfiedConditions?: string;
  nextCheckConditions?: string;
  unknownItems?: string;
  falsificationConditions?: string;
  newInformation?: string;
  marketExpectation?: string;
  factRefs?: string;
  eventRefs?: string;
  citationRefs?: string;
  supportEvidenceRefs?: string;
  counterEvidenceRefs?: string;
  probabilityStatus?: string;
  expiryAction?: string;
  ruleVersion?: string;
  workflowVersion?: string;
  promptVersion?: string;
  dataSnapshotId?: number | string;
  assessmentId?: number | string;
  researchTaskId?: number | string;
  thesisId?: number | string;
  predictionId?: number | string;
  /** Dify/TA 生成的说明草稿（展示层，醒目标注 AI草稿） */
  aiExplanationDraft?: string;
}

/** 研究解释 / 假设（分页返回完整解释内容） */
export interface ResearchThesisQuery {
  pageNum: number;
  pageSize: number;
  status?: string;
  researchTaskId?: number | string;
}

export interface ResearchThesisVO {
  pkId: number | string;
  thesisCode?: string;
  researchTaskId?: number | string;
  draftId?: number | string;
  impactVariables?: string;
  transmissionChain?: string;
  directBeneficiaries?: string;
  potentialLosers?: string;
  reverseTransmission?: string;
  unknownItems?: string;
  followUpDataRequired?: string;
  status?: string;
  statusText?: string;
  version?: number;
  asOfTime?: string;
  createTime?: string;
  updateTime?: string;
  remark?: string;
}

export interface ThesisActivateForm {
  targetVersion: number;
  reason: string;
}

export interface CounterEvidenceQuery {
  pageNum: number;
  pageSize: number;
  thesisId: number | string;
}

export interface CounterRespondForm {
  expectedStatus: 'UNCHECKED';
  responseStatus: 'CHECKED' | 'UNCHECKABLE' | 'COUNTER_ESTABLISHED';
  reason: string;
}

/** 反方研究（quantpf_research_counter_evidence） */
export interface ResearchCounterEvidenceVO {
  pkId: number | string;
  thesisId?: number | string;
  claimId?: number | string;
  cardId?: number | string;
  counterType?: string;
  counterTypeText?: string;
  content?: string;
  sourceRef?: string;
  agentRunId?: number | string;
  responseStatus?: string;
  responseStatusText?: string;
  respondedBy?: number | string;
  respondedAt?: string;
  responseNote?: string;
  createTime?: string;
}

/** 人工审核/覆盖记录（quantpf_research_review，理由必填留痕） */
export interface ResearchReviewVO {
  pkId: number | string;
  targetType?: string;
  targetId?: number | string;
  /** 审核时对象版本（乐观锁比对，不一致返回版本冲突） */
  targetVersion?: number;
  reviewAction?: string;
  reviewActionText?: string;
  reason?: string;
  overrideFields?: string;
  overrideExpiry?: string;
  deferUntil?: string;
  deferCondition?: string;
  reviewerId?: number | string;
  reviewedAt?: string;
  createTime?: string;
}

/** 研究卡详情聚合（三层披露一次返回） */
export interface ResearchCardDetailVO {
  card: ResearchCardVO;
  claims?: ResearchClaimVO[];
  counterEvidences?: ResearchCounterEvidenceVO[];
  reviews?: ResearchReviewVO[];
  handoff?: CandidateHandoffVO;
}

/** 研究卡审核表单（targetVersion 隐藏携带当前版本，冲突时后端返回 code≠200） */
export interface CardReviewForm {
  reviewAction: 'CONFIRM' | 'REJECT' | 'DEFER' | 'REQUEST_MORE' | 'OVERRIDE' | string;
  reason: string;
  targetVersion: number;
  deferUntil?: string;
  deferCondition?: string;
  overrideFields?: string;
  overrideExpiry?: string;
}

/** 候选交接分页查询 */
export interface CandidateHandoffQuery {
  pageNum: number;
  pageSize: number;
  status?: string;
}

/** 候选交接视图对象（quantpf_candidate_handoff，只传引用不复制内容） */
export interface CandidateHandoffVO {
  pkId: number | string;
  handoffCode?: string;
  cardId?: number | string;
  cardVersion?: number;
  candidateId?: number | string;
  direction?: string;
  researchPeriod?: string;
  opportunityStatus?: string;
  opportunityStatusText?: string;
  researchScore?: number | string;
  status?: string;
  statusText?: string;
  rejectReason?: string;
  receiptAt?: string;
  validUntil?: string;
  /** ResearchCandidateReadyEvent 已发布标记 */
  eventPublished?: number | boolean;
  createTime?: string;
}

/** 研究问答提问表单（SSE 流式返回，事件格式与 streamDifyChat 相同） */
export interface ResearchQaAskForm {
  conversationId?: string;
  question: string;
}

/** 问答审计视图对象（quantpf_research_qa_log） */
export interface ResearchQaLogVO {
  pkId: number | string;
  conversationId?: string;
  question?: string;
  intentType?: string;
  answerDraft?: string;
  answerFinal?: string;
  /** PASSED/FAILED/PENDING：引用是否全部落在授权查询结果内，FAILED 降级为"待补充" */
  citationCheckStatus?: string;
  answeredAt?: string;
  createTime?: string;
}

/** 每日速递分页查询 */
export interface NewsBriefQuery {
  pageNum: number;
  pageSize: number;
  briefDate?: string;
  category?: string;
  publishStatus?: string;
}

/** 参考链接（referenceLinks JSON 数组元素） */
export interface BriefReferenceLink {
  title?: string;
  url?: string;
  sourceLevel?: string;
  publishedAt?: string;
}

/** 每日速递视图对象（quantpf_research_news_brief） */
export interface NewsBriefVO {
  pkId: number | string;
  newsCode?: string;
  briefDate?: string;
  category?: string;
  categoryText?: string;
  title?: string;
  summary?: string;
  background?: string;
  userImpact?: string;
  /** 社区讨论（D级来源线索：仅观点/情绪，非事实） */
  communityDiscussion?: string;
  insight?: string;
  /** 参考链接（JSON 字符串：[{title,url,sourceLevel,publishedAt}]） */
  referenceLinks?: string;
  tags?: string;
  sourceRef?: string;
  materialId?: number | string;
  researchEventId?: number | string;
  generationType?: string;
  validationStatus?: string;
  validationStatusText?: string;
  publishStatus?: string;
  publishStatusText?: string;
  publishedAt?: string;
  createTime?: string;
}
