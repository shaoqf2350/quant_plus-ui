import request from '@/utils/request';
import type { AxiosPromise } from 'axios';

/** Dify 应用配置出参（永不包含明文 KEY） */
export interface DifyAppVO {
  pkId: number;
  appCode: string;
  appName: string;
  appMode: string;
  baseUrl: string;
  apiKeyRef: string;
  apiKeyHint?: string;
  enabled: string;
  timeoutMs?: number;
  usageScope?: string;
  direction?: string;
  lastProbeAt?: string;
  lastProbeStatus?: string;
  lastProbeMessage?: string;
  remark?: string;
  createTime?: string;
  updateTime?: string;
}

export interface DifyAppForm {
  pkId?: number;
  appCode: string;
  appName: string;
  appMode: string;
  baseUrl: string;
  apiKeyRef: string;
  apiKeyHint?: string;
  enabled: string;
  timeoutMs?: number;
  usageScope?: string;
  direction?: string;
  remark?: string;
}

export interface DifyProbeResult {
  ok: boolean;
  httpStatus: number;
  latencyMs: number;
  name?: string;
  mode?: string;
  replyPreview?: string;
  errorCode?: string;
  message?: string;
}

/** 列表 */
export function listDifyApp(query?: { appCode?: string; appName?: string }): AxiosPromise<DifyAppVO[]> {
  return request({ url: '/api/quant/dify/app/list', method: 'get', params: query });
}

/** 详情 */
export function getDifyApp(id: number): AxiosPromise<DifyAppVO> {
  return request({ url: `/api/quant/dify/app/${id}`, method: 'get' });
}

/** 新增 */
export function addDifyApp(data: DifyAppForm): AxiosPromise<number> {
  return request({ url: '/api/quant/dify/app', method: 'post', data });
}

/** 修改 */
export function updateDifyApp(data: DifyAppForm): AxiosPromise<void> {
  return request({ url: '/api/quant/dify/app', method: 'put', data });
}

/** 删除 */
export function delDifyApp(ids: number | number[]): AxiosPromise<void> {
  return request({ url: `/api/quant/dify/app/${ids}`, method: 'delete' });
}

/** 连通性测试（GET /info） */
export function testDifyApp(id: number): AxiosPromise<DifyProbeResult> {
  return request({ url: `/api/quant/dify/app/${id}/test`, method: 'post' });
}

/** 最小对话探测（ping） */
export function probeChatDifyApp(id: number): AxiosPromise<DifyProbeResult> {
  return request({ url: `/api/quant/dify/app/${id}/probe-chat`, method: 'post' });
}

/** 刷新缓存 */
export function refreshDifyAppCache(): AxiosPromise<void> {
  return request({ url: '/api/quant/dify/app/refresh-cache', method: 'post' });
}
