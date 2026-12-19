import type { PageResult } from '@/api/types';
import type { AxiosPromise } from '@/utils/api-types';
import request from '@/utils/request';
import type {
  AuthenticityReview, CountryOption, MessageAction, MessageCommand, MessageDetailVO, MessageDictionary, MessageDraft, MessageQuery,
  MessageReceipt, MessageRow, MessageVersion, ProvinceOption, ReferenceOptions
} from './types';

const root = '/api/quant/research/message';
const reference = '/api/quant/research/reference';

export const messageDictionary = (): AxiosPromise<MessageDictionary> => request({ url: `${root}/dictionary`, method: 'get' });
export const listMessages = (params: MessageQuery): AxiosPromise<PageResult<MessageRow>> => request({ url: `${root}/page`, method: 'get', params });
export const getMessage = (id: string, management: boolean): AxiosPromise<MessageDetailVO> => request({ url: `${root}/${id}`, method: 'get', params: { management } });
export const createMessage = (data: MessageDraft): AxiosPromise<MessageReceipt> => request({ url: root, method: 'post', data });
export const updateMessage = (id: string, data: MessageDraft): AxiosPromise<MessageReceipt> => request({ url: `${root}/${id}`, method: 'put', data });
export const reviewMessageAuthenticity = (id: string, data: AuthenticityReview): AxiosPromise<MessageReceipt> =>
  request({ url: `${root}/${id}/authenticity-review`, method: 'post', data });
export const commandMessage = (id: string, action: MessageAction, data: MessageCommand): AxiosPromise<MessageReceipt> =>
  request({ url: `${root}/${id}/${action}`, method: 'post', data });
export const listMessageVersions = (id: string, pageNum: number, pageSize: number): AxiosPromise<PageResult<MessageVersion>> =>
  request({ url: `${root}/${id}/versions`, method: 'get', params: { pageNum, pageSize } });
export const getMessageVersion = (id: string, versionNo: number): AxiosPromise<MessageDetailVO> =>
  request({ url: `${root}/${id}/versions/${versionNo}`, method: 'get' });
export const messageCountries = (): AxiosPromise<ReferenceOptions<CountryOption>> => request({ url: `${reference}/countries`, method: 'get' });
export const messageProvinces = (countryCode: string): AxiosPromise<ReferenceOptions<ProvinceOption>> =>
  request({ url: `${reference}/provinces`, method: 'get', params: { countryCode } });

export function downloadMessageFile(url: string): Promise<Blob> {
  if (!/^\/api\/quant\/research\/message\/[1-9]\d{0,18}\/versions\/[1-9]\d*\/download$/.test(url)) {
    return Promise.reject(new Error('附件路径无效'));
  }
  return request({ url, method: 'get', responseType: 'blob' }) as unknown as Promise<Blob>;
}
