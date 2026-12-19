import request from '@/utils/request';
import type { AxiosPromise } from '@/utils/api-types';
import type { PageResult } from '@/api/types';

/** 过渡源覆盖概览。 */
export interface TransitionalOverviewVO {
  sourceCode: string;
  sourceName: string | null;
  status: string | null;
  healthStatus: string | null;
  registered: boolean;
  /** 当前是否已被放行给 TA */
  released: boolean;
  barCount: number;
  instrumentCount: number;
  minBarDate: string | null;
  maxBarDate: string | null;
  snapshotCount: number;
  /** 授权状态分布，如 { PENDING: 110 } */
  authorizationDistribution: Record<string, number>;
}

/** 放行开关状态（只读）。 */
export interface TransitionalReleaseVO {
  active: boolean;
  describe: string;
  editable: boolean;
  howToChange: string;
  warningTag: string;
  prodChecklist: string[];
}

export interface TransitionalSnapshotVO {
  pkId: number;
  snapshotId: string | null;
  sourceId: number | null;
  externalId: string | null;
  authorizationStatus: string | null;
  requestTime: string | null;
}

/** 过渡源覆盖概览。 */
export function overviewTransitional(): AxiosPromise<TransitionalOverviewVO[]> {
  return request({ url: '/api/quant/transitional/overview', method: 'get' });
}

/** 放行开关状态（只读）。 */
export function getTransitionalRelease(): AxiosPromise<TransitionalReleaseVO> {
  return request({ url: '/api/quant/transitional/release', method: 'get' });
}

/** 原始快照授权明细。 */
export function listTransitionalSnapshots(query: {
  pageNum: number;
  pageSize: number;
  sourceCode?: string;
  authorizationStatus?: string;
}): AxiosPromise<PageResult<TransitionalSnapshotVO>> {
  return request({ url: '/api/quant/transitional/snapshots', method: 'get', params: query });
}
