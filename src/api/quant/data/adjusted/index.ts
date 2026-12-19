import request from '@/utils/request';
import type { AxiosPromise } from '@/utils/api-types';
import type { PageResult } from '@/api/types';

/** 复权行情行（对应后端 quantpf_market_bar_adjusted）。 */
export interface AdjustedBarVO {
  pkId: number;
  instrumentId: number;
  instrumentCode: string | null;
  instrumentName: string | null;
  timeframe: string;
  tradeDate: string | null;
  /** qfq 前复权 / hfq 后复权（本表不存 none） */
  adjustFlag: string;
  source: string;
  open: number | string | null;
  high: number | string | null;
  low: number | string | null;
  close: number | string | null;
  volume: number | string | null;
  turnover: number | string | null;
  turnoverRate: number | string | null;
  baseBarPkId: number | null;
  adjustFactor: number | string | null;
  pitVersion: string | null;
  qualityStatus: string | null;
  remark: string | null;
}

export interface AdjustedQuery {
  pageNum: number;
  pageSize: number;
  instrumentCode?: string;
  timeframe?: string;
  adjustFlag?: string;
  source?: string;
  begDate?: string;
  endDate?: string;
}

export interface AdjustedSummaryVO {
  adjustFlag: string;
  source: string;
  timeframe: string;
  barCount: number;
  minBarDate: string | null;
  maxBarDate: string | null;
}

export interface AdjustedCollectForm {
  instrumentCode: string;
  exchangeCode?: string;
  symbol: string;
  adjust: 'qfq' | 'hfq';
  begDate: string;
  endDate: string;
  count?: number;
}

/** 分页查询复权行情。 */
export function listAdjusted(query: AdjustedQuery): AxiosPromise<PageResult<AdjustedBarVO>> {
  return request({ url: '/api/quant/adjusted/list', method: 'get', params: query });
}

/** 复权口径汇总（页面顶部提示用）。 */
export function summaryAdjusted(): AxiosPromise<AdjustedSummaryVO[]> {
  return request({ url: '/api/quant/adjusted/summary', method: 'get' });
}

/** 触发复权采集（qfq/hfq 落复权表，不动不复权主表）。 */
export function collectAdjusted(data: AdjustedCollectForm) {
  return request({ url: '/api/quant/adjusted/collect', method: 'post', data });
}

/** 删除单条复权行。 */
export function delAdjusted(pkId: number | string) {
  return request({ url: '/api/quant/adjusted/' + pkId, method: 'delete' });
}
