import request from '@/utils/request';
import type { AxiosPromise } from 'axios';
import type { PageResult } from '@/api/types';

const base = '/api/quant/integration/callback-log';

/** 收件箱一行（只读，字段名由后端 RowMapper 固定，不直接暴露表列名）。 */
export interface CallbackLogRow {
  id: number;
  requestId: string;
  eventId: string;
  eventType: string;
  eventSequence?: number;
  tasCode?: string;
  taskId?: number;
  taBatchId?: number;
  status: string;
  processingResult?: string;
  receiptHttpStatus?: number;
  lastErrorCode?: string;
  remark?: string;
  receivedAt?: string;
  processedAt?: string;
  quarantinedAt?: string;
}

export interface CallbackLogDetail extends CallbackLogRow {
  externalRunId?: string;
  environment?: string;
  provider?: string;
  servicePrincipal?: string;
  schemaVersion?: string;
  occurredAt?: string;
  verifiedAt?: string;
  /** 脱敏事件 body（JSON 字符串，前端只做展示，不做业务解析）。 */
  body?: string;
  bodyHash?: string;
  /** 验签密钥版本标识（非密钥材料，仅用于排障定位）。 */
  signatureKeyId?: string;
  /** 首次回执（JSON 字符串）。 */
  receiptBody?: string;
  lastError?: string;
  attemptCount?: number;
  maxAttempts?: number;
  leaseOwner?: string;
  nextRetryAt?: string;
}

export interface CallbackLogQuery {
  pageNum: number;
  pageSize: number;
  status?: string;
  processingResult?: string;
  eventType?: string;
  requestId?: string;
  tasCode?: string;
  keyword?: string;
}

export const pageCallbackLogs = (params: CallbackLogQuery): AxiosPromise<PageResult<CallbackLogRow>> =>
  request({ url: `${base}/page`, method: 'get', params });

export const getCallbackLog = (id: number): AxiosPromise<CallbackLogDetail> =>
  request({ url: `${base}/${id}`, method: 'get' });
