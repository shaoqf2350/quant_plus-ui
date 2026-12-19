import request from '@/utils/request';
import type { AxiosPromise } from '@/utils/api-types';
import type { PageResult } from '@/api/types';

/** 加权序列行（source=DERIVED_WEIGHTED，由本系统按持仓量合成）。 */
export interface WeightedBarVO {
  pkId: number;
  instrumentId: number;
  instrumentCode: string | null;
  instrumentName: string | null;
  timeframe: string;
  tradeDate: string | null;
  open: number | string | null;
  high: number | string | null;
  low: number | string | null;
  close: number | string | null;
  volume: number | string | null;
  openInterest: number | string | null;
  /** 成交额，单位「万元」（全系统统一口径，前端不再换算） */
  turnover: number | string | null;
  /** 算法版本，如 weighted-oi-v1 */
  algorithmVersion: string | null;
  source: string;
}

export interface WeightedQuery {
  pageNum: number;
  pageSize: number;
  instrumentCode?: string;
  timeframe?: string;
  begDate?: string;
  endDate?: string;
}

/** 算法说明（避免使用者误以为是平台原生加权值）。 */
export interface WeightedAlgorithmVO {
  version: string;
  source: string;
  weight: string;
  formula: string;
  excludes: string;
  notLinked: string;
  turnoverUnit: string;
  productExchange: Record<string, string>;
}

export interface WeightedRebuildForm {
  productCode: string;
  tradeDate: string;
}

export interface WeightedRebuildRangeForm {
  productCode: string;
  begDate: string;
  endDate: string;
}

export interface WeightedRebuildResultVO {
  productCode: string;
  instrumentCode: string;
  timeframe: string;
  tradeDate: string;
  usedContracts: number;
  excludedContracts: number;
  minContract: string | null;
  maxContract: string | null;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
  volume: number | string;
  openInterest: number | string;
  /** 成交额，单位「万元」 */
  turnover: number | string;
  /** INSERTED / REBUILT / UNCHANGED */
  writeAction: string;
  algorithmVersion: string;
  source: string;
  minContractNote: string;
}

export interface WeightedBatchResultVO {
  productCode: string;
  begDate: string;
  endDate: string;
  inserted: number;
  rebuilt: number;
  unchanged: number;
  noTradingDay: number;
  failed: number;
  failedDetails: string[];
  algorithmVersion: string;
}

export interface WeightedVerifyVO {
  productCode: string;
  tradeDate: string;
  algorithmVersion: string;
  usedContracts: number;
  excludedContracts: number;
  minContract: string | null;
  maxContract: string | null;
  storedClose: number | string | null;
  recomputedClose: number | string | null;
  consistent: boolean;
  detail: string;
  maxRelativeError: number | string | null;
  note: string;
}

/** 分页查询加权序列。 */
export function listWeighted(query: WeightedQuery): AxiosPromise<PageResult<WeightedBarVO>> {
  return request({ url: '/api/quant/weighted/list', method: 'get', params: query });
}

/** 加权算法说明。 */
export function getWeightedAlgorithm(): AxiosPromise<WeightedAlgorithmVO> {
  return request({ url: '/api/quant/weighted/algorithm', method: 'get' });
}

/** 单品种单日重算。 */
export function rebuildWeighted(data: WeightedRebuildForm): AxiosPromise<WeightedRebuildResultVO> {
  return request({ url: '/api/quant/weighted/rebuild', method: 'post', data });
}

/** 区间逐交易日重算（可能耗时较长）。 */
export function rebuildWeightedRange(data: WeightedRebuildRangeForm): AxiosPromise<WeightedBatchResultVO> {
  return request({ url: '/api/quant/weighted/rebuild-range', method: 'post', data, timeout: 600000 });
}

/** 加权校验：复算当日并与库内值比对。 */
export function verifyWeighted(data: {
  productCode: string;
  tradeDate: string;
  tolerance?: string;
}): AxiosPromise<WeightedVerifyVO> {
  return request({ url: '/api/quant/weighted/verify', method: 'post', data, timeout: 180000 });
}
