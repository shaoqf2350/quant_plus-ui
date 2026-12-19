import type { PageResult } from '@/api/types';
import type { AxiosPromise } from '@/utils/api-types';
import request, { extractErrorMessage } from '@/utils/request';

const base = '/api/quant/research/seminar';

export interface SeminarInput {
  schemaVersion: 'qpf.seminar-input.v1';
  markets: string[];
  selectionMode: 'SYMBOLS' | 'SCREENING';
  symbolInputs: string[];
  filters: { logic: 'AND' | 'OR'; conditions: SeminarCondition[] };
  patternFilters: unknown[];
  messageRefs: { messageId: string; versionNo: number }[];
  researchQuestion: string;
  researchPeriod: 'SHORT' | 'MEDIUM' | 'LONG';
  profile: string;
  options: { maxSubjects: number; maxRounds: number };
}

export interface SeminarCondition {
  factorCode: string;
  operator: string;
  values: number[];
  timeframe: string;
  ruleVersion: string;
}

export interface ScreeningRow {
  input: string;
  result: 'PASS' | 'REJECT' | 'DEFER';
  factorValue: string | null;
  missingReason: string | null;
}

export interface SeminarMarketOption { marketCode: string; available: boolean }

export const seminarMarketOptions = (capabilityCode: 'SCREEN' | 'EXTERNAL_RESEARCH'): AxiosPromise<{ items: SeminarMarketOption[] }> =>
  request({ url: '/api/quant/research/reference/markets', method: 'get', params: { capabilityCode } });

export interface SeminarRow {
  id: string;
  code: string;
  /** PCode：本系统生成，正常情况下等于 code；验收合成批次可能不等，缺省为 null。 */
  pcode?: string | null;
  /** TASCode：TA 生成、本系统只保存；一个任务可能有多个标的，逗号分隔。 */
  tasCodes?: string | null;
  taPushed?: number;
  taWritten?: number;
  taFailed?: number;
  taReportDone?: number;
  title: string;
  status: 'DRAFT' | 'PREPARING' | 'DISCUSSING' | 'FINISHED' | 'ARCHIVED';
  preparationStatus: 'PENDING' | 'RUNNING' | 'READY' | 'FAILED';
  outcome?: string;
  rowVersion: number;
  deleted: boolean;
  createTime: string;
  updateTime: string;
}

export interface SeminarDetail extends SeminarRow {
  input: SeminarInput;
  frozenInputHash?: string;
  currentSnapshotId?: string;
  externalDispatchGrant?: boolean;
  missingReason?: string;
  resultSummary?: string;
  deleteReason?: string;
}

export interface SeminarAttempt {
  id: string;
  attemptNo: number;
  status: string;
  failureStage?: string;
  failureCode?: string;
  failureSummary?: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface SeminarExecution {
  id: string;
  subjectId: string | null;
  status: string;
  deadlineAt?: string;
  acceptedAt?: string;
  errorCode?: string;
}

export const listSeminarExecutions = (id: string, pageNum: number, pageSize: number): AxiosPromise<PageResult<SeminarExecution>> =>
  request({ url: `${base}/${encodeURIComponent(id)}/executions`, method: 'get', params: { pageNum, pageSize } });

export interface SeminarArtifact {
  id: string;
  executionId: string;
  kind: 'REPORT' | 'BRIEF';
  externalReportId: string | null;
  artifactVersion: string;
  state: 'PENDING_UPLOAD' | 'AVAILABLE' | 'FAILED' | 'QUARANTINED';
  validationState: 'PENDING' | 'PASSED' | 'NEEDS_REVIEW' | 'REJECTED';
  briefMessageId: string | null;
  receivedAt: string;
  availableAt: string | null;
  humanReviewState?: 'PENDING' | 'APPROVED' | 'REJECTED';
  tasCode?: string | null;
}

export const reviewSeminarBrief = (id: string, decision: 'APPROVE' | 'REJECT', reason: string): AxiosPromise<void> =>
  request({ url: `${base}/artifact/${encodeURIComponent(id)}/review`, method: 'post', data: { decision, reason } });

export const previewSeminarScreening = (input: SeminarInput): AxiosPromise<ScreeningRow[]> =>
  request({ url: `${base}/preview-screening`, method: 'post', data: { input } });

export interface SymbolResolution {
  input: string;
  status: string;
  reason?: string;
  candidates: { instrumentId: string; symbol: string; displayName: string; venue: string; currency: string }[];
}

export interface SeminarDraft {
  title: string;
  input: SeminarInput;
  expectedVersion?: number;
}

export type SeminarAction = 'prepare' | 'dispatch' | 'cancel' | 'archive' | 'copy' | 'delete' | 'restore';

export const listSeminars = (params: { pageNum: number; pageSize: number; keyword?: string; taskCode?: string; status?: string; deleted?: boolean }): AxiosPromise<PageResult<SeminarRow>> =>
  request({ url: `${base}/page`, method: 'get', params });

export const getSeminar = (id: string, deleted: boolean): AxiosPromise<SeminarDetail> =>
  request({ url: `${base}/${id}`, method: 'get', params: { deleted } });

export const saveSeminar = (data: SeminarDraft, id?: string): AxiosPromise<SeminarDetail> =>
  request({ url: id ? `${base}/${id}` : base, method: id ? 'put' : 'post', data });

export const performSeminarAction = (id: string, action: SeminarAction, expectedVersion: number, reason?: string): AxiosPromise<SeminarDetail> =>
  request({ url: `${base}/${id}/${action}`, method: 'post', data: { expectedVersion, reason } });

export const listPreparationAttempts = (id: string, pageNum: number, pageSize: number): AxiosPromise<PageResult<SeminarAttempt>> =>
  request({ url: `${base}/${id}/preparation-attempts`, method: 'get', params: { pageNum, pageSize } });

export const listSeminarArtifacts = (id: string, pageNum: number, pageSize: number): AxiosPromise<PageResult<SeminarArtifact>> =>
  request({ url: `${base}/${encodeURIComponent(id)}/artifacts`, method: 'get', params: { pageNum, pageSize } });

export const previewSeminarArtifact = (id: string): AxiosPromise<string> =>
  request({ url: `${base}/artifact/${encodeURIComponent(id)}/preview`, method: 'get' });

function artifactFileName(disposition: string, id: string): string {
  const encoded = /;\s*filename\*\s*=\s*UTF-8'[^']*'([^;\s]+)/i.exec(disposition)?.[1];
  const plain = /;\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/i.exec(disposition);
  let name = plain?.[1] ?? plain?.[2] ?? '';
  if (encoded) {
    try {
      name = decodeURIComponent(encoded);
    } catch {
      // Fall back to the plain filename when filename* is malformed.
    }
  }
  const basename = name.split(/[\\/]/).pop()?.trim();
  return basename && basename !== '.' && basename !== '..' ? basename : `seminar-artifact-${id}`;
}

// The shared interceptor returns only the Blob for binary requests. Preserve its attachment
// header on success; leave HTTP error bodies untouched for the interceptor's error parser.
function captureAttachment(blob: unknown, headers: { get(name: string): unknown }, status?: number) {
  if (status === undefined || status < 200 || status >= 300) return blob;
  const disposition = headers.get('content-disposition');
  return { blob, disposition: typeof disposition === 'string' ? disposition : undefined };
}

export async function downloadSeminarArtifact(id: string): Promise<{ blob: Blob; fileName: string }> {
  const { blob, disposition }: { blob: unknown; disposition?: string } = await request({
    url: `${base}/artifact/${encodeURIComponent(id)}/download`,
    method: 'get',
    responseType: 'blob',
    transformResponse: [captureAttachment]
  });
  if (!(blob instanceof Blob) || !disposition || !/^\s*attachment\s*(?:;|$)/i.test(disposition)) {
    const message =
      blob instanceof Blob && /[/+]json(?:\s*;|$)/i.test(blob.type) ? await extractErrorMessage({ response: { data: blob } }) : undefined;
    throw new Error(message || '研讨产物下载未返回附件');
  }
  return { blob, fileName: artifactFileName(disposition, id) };
}

export const resolveSeminarSymbols = (input: Pick<SeminarInput, 'markets' | 'symbolInputs'>): AxiosPromise<SymbolResolution[]> =>
  request({ url: `${base}/resolve-symbols`, method: 'post', data: input });
