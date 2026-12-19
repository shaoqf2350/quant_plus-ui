import request from '@/utils/request';
import type { AxiosPromise } from '@/utils/api-types';

/** 导入模板说明（GET /api/quant/market/bar/import/template）。 */
export interface KlineImportTemplateVO {
  templateVersion: string;
  header: string;
  requiredColumns: string[];
  optionalColumns: string[];
  supportedExtensions: string[];
  blockedExtensions: string[];
  /** 成交额单位：固定「万元」（全系统统一，导入不做换算） */
  turnoverUnit: string;
  maxFileBytes: number;
  maxRows: number;
  requireDryRun: boolean;
  allowedEncodings: string[];
  quarantineDir: string;
}

/** 导入报告（dry-run 与正式提交共用）。 */
export interface KlineImportReportVO {
  /** DRY_RUN / COMMIT */
  mode: string;
  fileName: string;
  extension: string;
  bytes: number;
  /** 文件指纹；提交时必须原样带回 */
  sha256: string;
  archivedPath: string | null;
  metaPath: string | null;
  sourceCode: string;
  timeframe: string;
  adjustFlag: string;
  templateVersion: string;
  turnoverUnit: string;
  encoding: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  truncated: boolean;
  toInsert: number;
  toSkipExisting: number;
  unknownInstrument: number;
  inserted: number;
  skipped: number;
  failed: number;
  errors: string[];
  warnings: string[];
  finishedAt: string;
}

/** 查询导入模板说明。 */
export function getImportTemplate(): AxiosPromise<KlineImportTemplateVO> {
  return request({ url: '/api/quant/market/bar/import/template', method: 'get' });
}

/**
 * 上传文件导入。
 *
 * @param formData 必含 file，以及 sourceCode / timeframe / adjustFlag / dryRun / expectSha256
 */
export function importKlineFile(formData: FormData): AxiosPromise<KlineImportReportVO> {
  return request({
    url: '/api/quant/market/bar/import/file',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 300000
  });
}
