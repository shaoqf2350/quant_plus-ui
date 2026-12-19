import request from '@/utils/request';
import type { AxiosPromise } from '@/utils/api-types';

/** 临时多源采集源配置 + 健康快照（阶段1只读展示）。 */
export interface CollectorSourceVO {
  sourceCode: string;
  displayName: string;
  marketCode: string;
  contentKind: string;
  scopeType: string;
  routeTier: string;
  endpointTemplate: string;
  paramsJson?: string | null;
  scheduleIntervalSec: number;
  staleAfterSec: number;
  rateLimitPerMin: number;
  maxRetries: number;
  parserKey: string;
  parserVersion: string;
  egressProfile: string;
  enabled: boolean;
  priority: number;
  nextDueAt?: string | null;
  healthStatus: string;
  consecutiveFailures: number;
  lastSuccessAt?: string | null;
  lastItemAt?: string | null;
  lastErrorCode?: string | null;
  lastErrorAt?: string | null;
  muteUntil?: string | null;
  rowVersion: number;
}

export interface CollectorWatchlistVO {
  marketCode: string;
  symbol: string;
  enabled: boolean;
  addedBy?: number | string | null;
  createTime?: string;
  updateTime?: string;
}

export interface CollectorAlertVO {
  alertId: number | string;
  sourceCode: string;
  event: string;
  alertType: string;
  healthStatus: string;
  message: string;
  published: number | boolean;
  resolvedAt?: string | null;
  createTime?: string;
}

export interface CollectorRunVO {
  runId: number | string;
  sourceCode: string;
  startedAt?: string;
  finishedAt?: string;
  status: string;
  fetchedCount: number;
  createdCount: number;
  duplicateCount: number;
  failedCount: number;
  attempts: number;
  errorCode?: string | null;
  errorMessage?: string | null;
}

export function listCollectorSources(): AxiosPromise<CollectorSourceVO[]> {
  return request({ url: '/api/quant/collector/sources', method: 'get' });
}

export function listCollectorWatchlist(): AxiosPromise<CollectorWatchlistVO[]> {
  return request({ url: '/api/quant/collector/watchlist', method: 'get' });
}

export function addCollectorWatchlist(data: { marketCode: string; symbol: string }): AxiosPromise<void> {
  return request({ url: '/api/quant/collector/watchlist', method: 'post', data });
}

export function removeCollectorWatchlist(params: { marketCode: string; symbol: string }): AxiosPromise<void> {
  return request({ url: '/api/quant/collector/watchlist', method: 'delete', params });
}

export function listCollectorAlerts(limit = 50): AxiosPromise<CollectorAlertVO[]> {
  return request({ url: '/api/quant/collector/alerts', method: 'get', params: { limit } });
}

export function listCollectorRuns(limit = 50): AxiosPromise<CollectorRunVO[]> {
  return request({ url: '/api/quant/collector/runs', method: 'get', params: { limit } });
}
