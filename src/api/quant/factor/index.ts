import request from '@/utils/request';

export function listDailyFactor(params: {
  pageNum: number;
  pageSize: number;
  instrumentId?: number | string;
  tradeDateStart?: string;
  tradeDateEnd?: string;
}) {
  return request({ url: '/api/quant/factor/daily/list', method: 'get', params });
}

export function recomputeDailyFactor(data?: { instrumentIds?: (number | string)[] }) {
  return request({ url: '/api/quant/factor/daily/recompute', method: 'post', data: data ?? {} });
}

export function runMarginOfSafetyScreen(data?: {
  tradeDate?: string;
  pePercentileMax?: number;
  dvRatioMin?: number;
  minHistoryDays?: number;
  minIndustryPeers?: number;
}) {
  return request({ url: '/api/quant/research/candidate/margin-of-safety', method: 'post', data: data ?? {} });
}
