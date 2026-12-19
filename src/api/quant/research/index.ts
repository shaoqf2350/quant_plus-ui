import type { StreamHandlers } from '@/api/quant/dify';
import type { PageResult } from '@/api/types';
import type { AxiosPromise } from '@/utils/api-types';
import { getToken } from '@/utils/auth';
import request from '@/utils/request';
import type {
  AgentRunDetailVO,
  AgentRunQuery,
  AgentRunVO,
  AgentTaskSubmitForm,
  AiResearchDraftVO,
  CandidateAssessmentVO,
  CandidateHandoffQuery,
  CandidateHandoffVO,
  CandidateQuery,
  CardReviewForm,
  ClaimVerifyForm,
  CounterEvidenceQuery,
  CounterRespondForm,
  ResearchCounterEvidenceVO,
  ResearchThesisQuery,
  ResearchThesisVO,
  ThesisActivateForm,
  EventEvidenceVO,
  NewsBriefQuery,
  NewsBriefVO,
  ResearchCardDetailVO,
  ResearchCardQuery,
  ResearchCardVO,
  ResearchClaimQuery,
  ResearchClaimVO,
  ResearchEventQuery,
  ResearchEventVO,
  ResearchMaterialQuery,
  ResearchMaterialVO,
  ResearchQaLogVO,
  ResearchTaskForm,
  ResearchTaskQuery,
  ResearchTaskVO,
  ScreeningRunQuery,
  ScreeningRunVO,
  ScreeningTriggerForm,
  TaskTimelineVO
} from './types';

// 分页查询研究任务
export function listResearchTask(query: ResearchTaskQuery): AxiosPromise<PageResult<ResearchTaskVO>> {
  return request({ url: '/api/quant/research/task/page', method: 'get', params: query });
}

// 创建研究任务
export function createResearchTask(data: ResearchTaskForm): AxiosPromise<number | string> {
  return request({ url: '/api/quant/research/task', method: 'post', data });
}

// 查询研究任务详情
export function getResearchTask(pkId: number | string): AxiosPromise<ResearchTaskVO> {
  return request({ url: '/api/quant/research/task/' + pkId, method: 'get' });
}

// 提交任务给 Dify/TradingAgents 分析
export function submitResearchTask(pkId: number | string) {
  return request({ url: '/api/quant/research/task/' + pkId + '/submit', method: 'post' });
}

// 查询任务下的 AI 草稿列表
export function listResearchDraft(pkId: number | string): AxiosPromise<AiResearchDraftVO[]> {
  return request({ url: '/api/quant/research/task/' + pkId + '/draft', method: 'get' });
}

// 分页查询研究事件
export function listResearchEvent(query: ResearchEventQuery): AxiosPromise<PageResult<ResearchEventVO>> {
  return request({ url: '/api/quant/research/event/page', method: 'get', params: query });
}

// 查询研究事件详情
export function getResearchEvent(pkId: number | string): AxiosPromise<ResearchEventVO> {
  return request({ url: '/api/quant/research/event/' + pkId, method: 'get' });
}

// 查询事件证据链
export function listResearchEvidence(pkId: number | string): AxiosPromise<EventEvidenceVO[]> {
  return request({ url: '/api/quant/research/event/' + pkId + '/evidence', method: 'get' });
}

// 分页查询研究材料清单（原始快照）
export function listResearchMaterial(query: ResearchMaterialQuery): AxiosPromise<PageResult<ResearchMaterialVO>> {
  return request({ url: '/api/quant/research/material/page', method: 'get', params: query });
}

// 查询授权范围内的材料原文及来源信息
export function getResearchMaterial(pkId: number | string): AxiosPromise<ResearchMaterialVO> {
  return request({ url: '/api/quant/research/material/' + pkId, method: 'get' });
}

/* ================================================================================
 * 模块二「研究与候选发现」新增 API（《详设_2》冻结契约，统一挂 /api/quant/research/**）
 * ================================================================================ */

// ---- 研究任务：时间线 / 重试 / 取消 ----

// 查询任务时间线聚合（task + runs + invocation + agentRun 一次返回）
export function getTaskTimeline(pkId: number | string): AxiosPromise<TaskTimelineVO> {
  return request({ url: '/api/quant/research/task/' + pkId + '/timeline', method: 'get' });
}

// 重试失败任务（有界重试，新建 run 不覆盖旧记录）
export function retryResearchTask(pkId: number | string) {
  return request({ url: '/api/quant/research/task/' + pkId + '/retry', method: 'post' });
}

// 取消任务（理由必填，留痕 cancelReason）
export function cancelResearchTask(pkId: number | string, data: { reason: string }) {
  return request({ url: '/api/quant/research/task/' + pkId + '/cancel', method: 'post', data });
}

// ---- 智能体分析（TradingAgents，经 Dify 链路） ----

// 分页查询智能体运行记录
export function listAgentRun(query: AgentRunQuery): AxiosPromise<PageResult<AgentRunVO>> {
  return request({ url: '/api/quant/research/agent/page', method: 'get', params: query });
}

// 提交多智能体分析任务（返回研究任务 pkId）
export function submitAgentTask(data: AgentTaskSubmitForm): AxiosPromise<number | string> {
  return request({ url: '/api/quant/research/agent/submit', method: 'post', data });
}

// 查询智能体运行详情（run + 辩论消息 + 任务信息 + 通知记录）
export function getAgentRunDetail(pkId: number | string): AxiosPromise<AgentRunDetailVO> {
  return request({ url: '/api/quant/research/agent/' + pkId, method: 'get' });
}

// 取消智能体运行
export function cancelAgentRun(pkId: number | string) {
  return request({ url: '/api/quant/research/agent/' + pkId + '/cancel', method: 'post' });
}

// ---- 事实与证据 ----

// 分页查询事实主张
export function listResearchClaim(query: ResearchClaimQuery): AxiosPromise<PageResult<ResearchClaimVO>> {
  return request({ url: '/api/quant/research/claim/page', method: 'get', params: query });
}

// 查询主张详情（含证据链 evidenceLinks）
export function getResearchClaim(pkId: number | string): AxiosPromise<ResearchClaimVO> {
  return request({ url: '/api/quant/research/claim/' + pkId, method: 'get' });
}

// 人工核验主张（VERIFIED/CONFLICTED/INVALIDATED，理由必填）
export function verifyResearchClaim(pkId: number | string, data: ClaimVerifyForm) {
  return request({ url: '/api/quant/research/claim/' + pkId + '/verify', method: 'post', data });
}

// 研究解释列表（返回完整解释内容）
export function listResearchThesis(query: ResearchThesisQuery): AxiosPromise<PageResult<ResearchThesisVO>> {
  return request({ url: '/api/quant/research/claim/thesis/page', method: 'get', params: query });
}

export function activateResearchThesis(pkId: number | string, data: ThesisActivateForm) {
  return request({ url: '/api/quant/research/claim/thesis/' + pkId + '/activate', method: 'post', data });
}

export function listResearchCounterEvidence(
  query: CounterEvidenceQuery
): AxiosPromise<PageResult<ResearchCounterEvidenceVO>> {
  return request({ url: '/api/quant/research/claim/counter/page', method: 'get', params: query });
}

export function respondResearchCounterEvidence(pkId: number | string, data: CounterRespondForm) {
  return request({ url: '/api/quant/research/claim/counter/' + pkId + '/respond', method: 'post', data });
}

// ---- 筛选运行与候选池 ----

// 分页查询筛选运行
export function listScreeningRun(query: ScreeningRunQuery): AxiosPromise<PageResult<ScreeningRunVO>> {
  return request({ url: '/api/quant/research/screening/page', method: 'get', params: query });
}

// 手动触发筛选（返回 runId）
export function triggerScreening(data: ScreeningTriggerForm): AxiosPromise<number | string> {
  return request({ url: '/api/quant/research/screening/trigger', method: 'post', data });
}

// 分页查询候选评估明细
export function listCandidate(query: CandidateQuery): AxiosPromise<PageResult<CandidateAssessmentVO>> {
  return request({ url: '/api/quant/research/candidate/page', method: 'get', params: query });
}

// 查询候选评估详情
export function getCandidate(pkId: number | string): AxiosPromise<CandidateAssessmentVO> {
  return request({ url: '/api/quant/research/candidate/' + pkId, method: 'get' });
}

// ---- 研究卡 ----

// 分页查询研究卡
export function listResearchCard(query: ResearchCardQuery): AxiosPromise<PageResult<ResearchCardVO>> {
  return request({ url: '/api/quant/research/card/page', method: 'get', params: query });
}

// 查询研究卡详情聚合（card + claims + counterEvidences + reviews + handoff）
export function getResearchCardDetail(pkId: number | string): AxiosPromise<ResearchCardDetailVO> {
  return request({ url: '/api/quant/research/card/' + pkId, method: 'get' });
}

// 研究卡审核（targetVersion 乐观锁；版本冲突后端返回 code≠200，需刷新详情）
export function reviewResearchCard(pkId: number | string, data: CardReviewForm) {
  return request({ url: '/api/quant/research/card/' + pkId + '/review', method: 'post', data });
}

// 查询研究卡版本历史（card_version 链）
export function listResearchCardVersions(pkId: number | string): AxiosPromise<ResearchCardVO[]> {
  return request({ url: '/api/quant/research/card/' + pkId + '/versions', method: 'get' });
}

// ---- 候选交接 ----

// 分页查询交接记录
export function listCandidateHandoff(query: CandidateHandoffQuery): AxiosPromise<PageResult<CandidateHandoffVO>> {
  return request({ url: '/api/quant/research/handoff/page', method: 'get', params: query });
}

// 查询交接详情
export function getCandidateHandoff(pkId: number | string): AxiosPromise<CandidateHandoffVO> {
  return request({ url: '/api/quant/research/handoff/' + pkId, method: 'get' });
}

// ---- 每日速递 ----

// 分页查询每日速递
export function listNewsBrief(query: NewsBriefQuery): AxiosPromise<PageResult<NewsBriefVO>> {
  return request({ url: '/api/quant/research/brief/page', method: 'get', params: query });
}

// 查询速递详情
export function getNewsBrief(pkId: number | string): AxiosPromise<NewsBriefVO> {
  return request({ url: '/api/quant/research/brief/' + pkId, method: 'get' });
}

// 发布速递（校验通过后 AI草稿 → PUBLISHED）
export function publishNewsBrief(pkId: number | string) {
  return request({ url: '/api/quant/research/brief/' + pkId + '/publish', method: 'post' });
}

// 撤回速递（理由必填，留痕）
export function withdrawNewsBrief(pkId: number | string, data: { reason: string }) {
  return request({ url: '/api/quant/research/brief/' + pkId + '/withdraw', method: 'post', data });
}

// ---- 研究问答（SSE 流式） ----

/** SSE 分片（事件格式与 streamDifyChat 相同：answer/done/error） */
export interface ResearchQaChunk {
  type: 'answer' | 'done' | 'error';
  content?: string;
  conversationId?: string;
}

/**
 * 发起研究问答流式请求。
 * SSE 无法用 axios 的 JSON 封装优雅消费，沿用 @/api/quant/dify 的 fetch + ReadableStream 模式。
 *
 * @param question       用户提问
 * @param conversationId 会话 ID（多轮续聊，首次为空）
 * @param handlers       分片回调（onAnswer 增量 / onDone 结束 / onError 异常）
 * @param signal         取消信号
 */
export async function streamResearchQa(
  question: string,
  conversationId: string | undefined,
  handlers: StreamHandlers,
  signal?: AbortSignal
): Promise<void> {
  const resp = await fetch(`${import.meta.env.VITE_APP_BASE_API}/api/quant/research/qa/ask`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + getToken(),
      clientid: import.meta.env.VITE_APP_CLIENT_ID
    },
    body: JSON.stringify({ question, conversationId }),
    signal
  });

  if (!resp.ok) {
    let message = `请求失败：HTTP ${resp.status}`;
    try {
      const data = await resp.json();
      message = data.msg || data.message || message;
    } catch {
      // 非 JSON 错误体，保留默认提示
    }
    handlers.onError?.(message);
    return;
  }

  if (!resp.body) {
    handlers.onError?.('当前浏览器不支持流式响应');
    return;
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      // SSE 事件以空行分隔
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        const raw = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        handleQaSseEvent(raw, handlers);
      }
    }
    // 处理末尾可能没有空行结尾的事件
    if (buffer.trim()) {
      handleQaSseEvent(buffer, handlers);
    }
  } finally {
    reader.releaseLock();
  }
}

// 解析单条 SSE 事件（多行 data: 拼接后 JSON.parse，失败静默忽略心跳/注释帧）
function handleQaSseEvent(raw: string, handlers: StreamHandlers) {
  let data = '';
  for (const line of raw.split('\n')) {
    if (line.startsWith('data:')) {
      data += line.slice(5).replace(/^\s/, '');
      data += '\n';
    }
  }
  data = data.trim();
  if (!data) return;

  let chunk: ResearchQaChunk;
  try {
    chunk = JSON.parse(data);
  } catch {
    return;
  }

  if (chunk.type === 'answer' && chunk.content) {
    handlers.onAnswer?.(chunk.content);
  } else if (chunk.type === 'done') {
    handlers.onDone?.(chunk.conversationId);
  } else if (chunk.type === 'error') {
    handlers.onError?.(chunk.content || '研究问答出错');
  }
}

// 查询会话问答历史（引用校验 FAILED 的记录降级为"待补充"）
export function listResearchQaHistory(conversationId: string): AxiosPromise<ResearchQaLogVO[]> {
  return request({ url: '/api/quant/research/qa/history', method: 'get', params: { conversationId } });
}
