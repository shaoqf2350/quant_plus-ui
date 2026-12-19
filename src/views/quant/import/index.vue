<template>
  <div class="app-container">
    <!-- 口径提示：万元是全系统统一口径，导入不做换算，必须显著标明 -->
    <el-alert type="warning" :closable="false" show-icon class="page-alert">
      <template #title>
        <strong>成交额单位统一为「万元」</strong>——文件里的 <code>turnover</code> 请按万元填写，系统
        <strong>不会</strong>自动换算。填「元」会导致数值放大约 10000 倍。
      </template>
    </el-alert>

    <!-- 模板说明 -->
    <el-card shadow="never" class="page-card">
      <template #header>
        <div class="card-header">
          <span>导入模板</span>
          <el-tag size="small" type="info">版本 {{ template?.templateVersion }}</el-tag>
        </div>
      </template>
      <el-descriptions :column="2" border size="small">
        <el-descriptions-item label="表头">{{ template?.header }}</el-descriptions-item>
        <el-descriptions-item label="必填列">{{ (template?.requiredColumns || []).join(' / ') }}</el-descriptions-item>
        <el-descriptions-item label="选填列">{{ (template?.optionalColumns || []).join(' / ') }}</el-descriptions-item>
        <el-descriptions-item label="支持格式">{{ (template?.supportedExtensions || []).join(' / ') }}</el-descriptions-item>
        <el-descriptions-item label="拒绝格式">
          <span class="danger">{{ (template?.blockedExtensions || []).join(' / ') }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="成交额单位">{{ template?.turnoverUnit }}</el-descriptions-item>
        <el-descriptions-item label="大小上限">{{ maxMB }} MB</el-descriptions-item>
        <el-descriptions-item label="行数上限">{{ template?.maxRows }}</el-descriptions-item>
      </el-descriptions>
    </el-card>

    <!-- 上传与元数据 -->
    <el-card shadow="never" class="page-card">
      <template #header><span>上传文件</span></template>
      <el-form :model="form" label-width="110px">
        <el-form-item label="文件" required>
          <el-upload
            :auto-upload="false"
            :limit="1"
            :on-change="onFileChange"
            :on-remove="onFileRemove"
            :file-list="fileList"
            drag
            style="width: 100%"
          >
            <el-icon class="el-icon--upload"><upload-filled /></el-icon>
            <div class="el-upload__text">拖入文件或 <em>点击选择</em></div>
            <template #tip>
              <div class="unit-hint">支持 .csv / .json / .jsonl / .txt / .xlsx；压缩包与 .xlsm/.xls 一律拒绝</div>
            </template>
          </el-upload>
        </el-form-item>
        <el-form-item label="来源编码" required>
          <el-input v-model="form.sourceCode" placeholder="如 BROKER_CSV / WIND_EXPORT，会写入 source 字段" style="width: 320px" />
        </el-form-item>
        <el-form-item label="周期" required>
          <el-select v-model="form.timeframe" style="width: 160px">
            <el-option label="日线 DAY" value="DAY" />
            <el-option label="周线 WEEK" value="WEEK" />
            <el-option label="月线 MONTH" value="MONTH" />
          </el-select>
        </el-form-item>
        <el-form-item label="复权口径" required>
          <el-select v-model="form.adjustFlag" style="width: 160px">
            <el-option label="不复权 none" value="none" />
            <el-option label="前复权 qfq" value="qfq" />
            <el-option label="后复权 hfq" value="hfq" />
          </el-select>
        </el-form-item>
        <el-form-item label="字符编码">
          <el-select v-model="form.encoding" style="width: 160px">
            <el-option label="UTF-8" value="UTF-8" />
            <el-option label="GBK" value="GBK" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="View" :loading="loading" @click="doDryRun">试运行（只看报告）</el-button>
          <el-button
            type="success"
            :icon="Upload"
            :disabled="!canCommit"
            :loading="loading"
            @click="doCommit"
          >
            确认入库
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 报告 -->
    <el-card v-if="report" shadow="never" class="page-card">
      <template #header>
        <div class="card-header">
          <span>导入报告</span>
          <el-tag :type="report.mode === 'COMMIT' ? 'success' : 'warning'" size="small">
            {{ report.mode === 'COMMIT' ? '已入库' : '试运行' }}
          </el-tag>
        </div>
      </template>
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="文件">{{ report.fileName }}</el-descriptions-item>
        <el-descriptions-item label="总行数">{{ report.totalRows }}</el-descriptions-item>
        <el-descriptions-item label="合法 / 非法">
          <span class="ok">{{ report.validRows }}</span> / <span class="danger">{{ report.invalidRows }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="将新增">{{ report.toInsert }}</el-descriptions-item>
        <el-descriptions-item label="已存在(跳过)">{{ report.toSkipExisting }}</el-descriptions-item>
        <el-descriptions-item label="标的未登记">{{ report.unknownInstrument }}</el-descriptions-item>
        <el-descriptions-item label="实际新增">{{ report.inserted }}</el-descriptions-item>
        <el-descriptions-item label="失败">{{ report.failed }}</el-descriptions-item>
        <el-descriptions-item label="是否截断">{{ report.truncated ? '是（超行数上限）' : '否' }}</el-descriptions-item>
        <el-descriptions-item label="sha256" :span="2">
          <code class="sha">{{ report.sha256 }}</code>
        </el-descriptions-item>
        <el-descriptions-item label="归档">{{ report.archivedPath || '未归档' }}</el-descriptions-item>
      </el-descriptions>

      <el-alert
        v-if="report.warnings?.length"
        type="info"
        :closable="false"
        show-icon
        class="report-block"
        title="提示"
      >
        <div v-for="(w, i) in report.warnings" :key="i">· {{ w }}</div>
      </el-alert>

      <el-alert
        v-if="report.errors?.length"
        type="error"
        :closable="false"
        show-icon
        class="report-block"
        :title="`错误明细（最多显示 ${report.errors.length} 条）`"
      >
        <div v-for="(e, i) in report.errors" :key="i">· {{ e }}</div>
      </el-alert>

      <el-alert
        v-if="report.mode === 'DRY_RUN' && canCommit"
        type="success"
        :closable="false"
        show-icon
        class="report-block"
        title="报告无阻塞问题，可以点上方「确认入库」正式写入"
      />
    </el-card>
  </div>
</template>

<script setup name="QuantImport" lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Upload, UploadFilled, View } from '@element-plus/icons-vue';
import { getImportTemplate, importKlineFile } from '@/api/quant/data/import';
import type { KlineImportReportVO, KlineImportTemplateVO } from '@/api/quant/data/import';

const template = ref<KlineImportTemplateVO>();
const report = ref<KlineImportReportVO>();
const loading = ref(false);
const fileList = ref<any[]>([]);
const selectedFile = ref<File | null>(null);

const form = reactive({
  sourceCode: '',
  timeframe: 'DAY',
  adjustFlag: 'none',
  encoding: 'UTF-8'
});

const maxMB = computed(() => Math.round(((template.value?.maxFileBytes || 0) / 1024 / 1024) * 10) / 10);

/** 只有「试运行通过且本次未提交」时才允许确认入库。 */
const canCommit = computed(() => {
  const r = report.value;
  return !!r && r.mode === 'DRY_RUN' && r.validRows > 0 && r.invalidRows === 0
    && r.unknownInstrument === 0 && !r.truncated;
});

function onFileChange(file: any) {
  selectedFile.value = file.raw;
  fileList.value = [file];
  report.value = undefined;
}

function onFileRemove() {
  selectedFile.value = null;
  fileList.value = [];
  report.value = undefined;
}

function buildFormData(dryRun: boolean, expectSha256?: string): FormData {
  const fd = new FormData();
  fd.append('file', selectedFile.value as File);
  fd.append('sourceCode', form.sourceCode);
  fd.append('timeframe', form.timeframe);
  fd.append('adjustFlag', form.adjustFlag);
  fd.append('encoding', form.encoding);
  fd.append('dryRun', String(dryRun));
  if (expectSha256) {
    fd.append('expectSha256', expectSha256);
  }
  return fd;
}

function checkBeforeUpload() {
  if (!selectedFile.value) {
    ElMessage.warning('请先选择文件');
    return false;
  }
  if (!form.sourceCode.trim()) {
    ElMessage.warning('请填写来源编码');
    return false;
  }
  return true;
}

/** 第一步：试运行，只解析不入库。 */
async function doDryRun() {
  if (!checkBeforeUpload()) return;
  loading.value = true;
  try {
    const res = await importKlineFile(buildFormData(true));
    report.value = res.data;
    ElMessage.success(`试运行完成：合法 ${res.data.validRows} 行，将新增 ${res.data.toInsert} 行`);
  } catch (e: any) {
    ElMessage.error(e?.message || '试运行失败');
  } finally {
    loading.value = false;
  }
}

/** 第二步：带 sha256 正式入库。 */
async function doCommit() {
  if (!checkBeforeUpload() || !report.value) return;
  await ElMessageBox.confirm(
    `将向库内写入 ${report.value.toInsert} 行（已存在的 ${report.value.toSkipExisting} 行会跳过）。确认继续？`,
    '确认入库',
    { type: 'warning' }
  );
  loading.value = true;
  try {
    const res = await importKlineFile(buildFormData(false, report.value.sha256));
    report.value = res.data;
    ElMessage.success(`入库完成：新增 ${res.data.inserted} 行，失败 ${res.data.failed} 行`);
  } catch (e: any) {
    ElMessage.error(e?.message || '入库失败');
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  try {
    const res = await getImportTemplate();
    template.value = res.data;
  } catch {
    // 模板加载失败不阻断页面，使用者仍可上传
  }
});
</script>

<style scoped>
.page-alert {
  margin-bottom: 12px;
}

.page-card {
  margin-bottom: 12px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.unit-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.danger {
  color: var(--el-color-danger);
}

.ok {
  color: var(--el-color-success);
}

.sha {
  font-size: 12px;
  word-break: break-all;
}

.report-block {
  margin-top: 12px;
}
</style>
