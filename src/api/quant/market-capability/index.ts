import request from '@/utils/request';
import type { AxiosPromise } from '@/utils/api-types';

export interface MarketCapabilityVO {
  pkId: number | string;
  marketCode: string;
  marketName: string;
  assetCategory: string;
  screenEnabled: number;
  externalResearchEnabled: number;
  status: string;
  remark?: string;
  updateTime?: string;
}

/**
 * 研究取数能力白名单行（quantpf_research_market_capability）。
 * adapterSupported 由服务端根据已注册适配器实时计算；只做展示提示，不是授权本身。
 */
export interface ResearchCapabilityVO {
  pkId: number | string;
  marketCode: string;
  marketName: string;
  assetClass: string;
  assetName: string;
  capabilityCode: string;
  capabilityName: string;
  enabled: number;
  policyVersion?: string;
  disabledReason?: string;
  /** true=适配器支持；false=未配置/不支持；null=未知 */
  adapterSupported?: boolean | null;
}

export function listMarketCapability(params?: { marketCode?: string; status?: string }): AxiosPromise<MarketCapabilityVO[]> {
  return request({
    url: '/api/quant/market-capability/list',
    method: 'get',
    params
  });
}

export function updateMarketCapability(data: Partial<MarketCapabilityVO>): AxiosPromise<void> {
  return request({
    url: '/api/quant/market-capability',
    method: 'put',
    data
  });
}

export function listResearchCapability(params?: { marketCode?: string }): AxiosPromise<ResearchCapabilityVO[]> {
  return request({
    url: '/api/quant/market-capability/research-capabilities',
    method: 'get',
    params
  });
}

/** 只允许按 pkId 启停已有白名单行（不能新增市场/资产/用途组合）。 */
export function updateResearchCapability(data: { pkId: number | string; enabled: number }): AxiosPromise<void> {
  return request({
    url: '/api/quant/market-capability/research-capabilities',
    method: 'put',
    data
  });
}
