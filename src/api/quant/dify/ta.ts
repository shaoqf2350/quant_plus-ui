import request from '@/utils/request';

/**
 * TA-2/3/4 后端接口（5C 只建 api 层，页面归阶段 6）。
 */

/** 查询单个批次标的的 TA 状态（TA-2）。 */
export function queryTaBatch(id: number | string, data: { pcode: string; tasCode: string }) {
  return request({
    url: `/api/quant/research/seminar/ta-batches/${id}/query`,
    method: 'post',
    data
  });
}

/** 触发 TA 对账（TA-3）。 */
export function triggerTaReconcile(data?: { dateFrom?: string; dateTo?: string }) {
  return request({
    url: '/api/quant/research/seminar/ta/reconcile',
    method: 'post',
    data
  });
}

/** 异常列表（TA-3）。 */
export function listTaAnomalies(params: {
  pageNum: number;
  pageSize: number;
  status?: string;
  anomalyType?: string;
}) {
  return request({
    url: '/api/quant/research/seminar/ta-anomalies',
    method: 'get',
    params
  });
}

/** 忽略异常（TA-3）。 */
export function ignoreTaAnomaly(id: number | string) {
  return request({
    url: `/api/quant/research/seminar/ta-anomalies/${id}/ignore`,
    method: 'post'
  });
}

/** 修复标的（TA-4，action=recallback/reupload/reanalyze）。 */
export function repairTaItem(
  id: number | string,
  data: { tasCode: string; symbol: string; action: string; anomalyId?: number | string }
) {
  return request({
    url: `/api/quant/research/seminar/ta-batches/${id}/repair`,
    method: 'post',
    data
  });
}