import request from '@/utils/request';

export interface TaxonomyVO {
  pkId: number | string;
  taxonomyType: 'INDUSTRY' | 'CONCEPT';
  code: string;
  name: string;
  parentCode?: string;
  level: number;
  source?: string;
  status: string;
  remark?: string;
  updateTime?: string;
}

export function listTaxonomy(params?: { taxonomyType?: string; keyword?: string; status?: string }) {
  return request<TaxonomyVO[]>({
    url: '/api/quant/taxonomy/list',
    method: 'get',
    params
  });
}

export function addTaxonomy(data: Partial<TaxonomyVO>) {
  return request<number | string>({
    url: '/api/quant/taxonomy',
    method: 'post',
    data
  });
}

export function updateTaxonomy(data: Partial<TaxonomyVO>) {
  return request<void>({
    url: '/api/quant/taxonomy',
    method: 'put',
    data
  });
}

export function delTaxonomy(pkId: number | string) {
  return request<void>({
    url: `/api/quant/taxonomy/${pkId}`,
    method: 'delete'
  });
}

export function bindInstrumentTaxonomy(data: {
  instrumentId: number | string;
  taxonomyId: number | string;
  isPrimary?: boolean;
  replacePrimary?: boolean;
}) {
  return request<void>({
    url: '/api/quant/taxonomy/bind',
    method: 'post',
    data
  });
}
