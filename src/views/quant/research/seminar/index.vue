<template>
  <div class="p-2">
    <el-card shadow="never">
      <template #header>智能投研室</template>
      <el-alert title="当前可保存研究意图、预览标的并查看准备记录；未配置的市场、数据或执行能力不会被标为已就绪。" type="info" :closable="false" />
      <el-form inline class="mt-4" @submit.prevent="search">
        <el-form-item label="标题"><el-input v-model="keyword" clearable maxlength="255" @keyup.enter="search" /></el-form-item>
        <el-form-item label="任务编号"><el-input v-model="taskCode" clearable maxlength="64" placeholder="任务编号 / PCode / TASCode，任一匹配即可" @keyup.enter="search" /></el-form-item>
        <el-form-item label="状态">
          <el-select v-model="status" clearable style="width: 140px" @change="search">
            <el-option v-for="(label, value) in statuses" :key="value" :label="label" :value="value" />
          </el-select>
        </el-form-item>
        <el-form-item v-hasPermi="[permission('restore')]" label="回收站"><el-switch v-model="deleted" @change="search" /></el-form-item>
        <el-form-item><el-button native-type="submit">查询</el-button></el-form-item>
        <el-form-item><el-button v-hasPermi="[permission('create')]" type="primary" @click="newDraft">新建任务</el-button></el-form-item>
      </el-form>
      <el-table v-loading="loading" :data="rows" row-key="id">
        <el-table-column prop="title" label="任务名称" min-width="200" show-overflow-tooltip />
        <el-table-column label="当前进度" width="110">
          <template #default="{ row }">
            <el-tag :type="row.status === 'FINISHED' ? 'success' : row.status === 'DISCUSSING' ? 'primary' : row.status === 'PENDING' ? 'warning' : 'info'" size="small">
              {{ statuses[row.status as SeminarRow['status']] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="outcome" label="分析结论" width="120" />
        <el-table-column prop="code" label="任务编号" min-width="175" />
        <el-table-column label="TASCode" min-width="165">
          <template #default="{ row }"><copy-text v-if="row.tasCodes" :text="row.tasCodes" label="TASCode" truncate /><span v-else>—</span></template>
        </el-table-column>
        <el-table-column label="TA 回填（事件·报告）" width="215" align="center">
          <template #default="{ row }">
            <el-tooltip placement="top" :content="`事件：已回写 ${row.taWritten ?? 0} ／ 推送 ${row.taPushed ?? 0} ／ 失败 ${row.taFailed ?? 0}；报告：齐全 ${row.taReportDone ?? 0} ／ 推送 ${row.taPushed ?? 0}（报告齐全=可用且校验通过；作废标的不阻塞）`">
              <span>
                <el-tag v-if="!(row.taPushed ?? 0)" size="small" type="info" effect="plain">未推送</el-tag>
                <template v-else>
                  <el-tag size="small" effect="plain" :type="(row.taFailed ?? 0) > 0 ? 'warning' : (row.taReportDone ?? 0) >= row.taPushed ? 'success' : (row.taWritten ?? 0) > 0 ? 'primary' : 'warning'">
                    事件 {{ row.taWritten ?? 0 }}/{{ row.taPushed }} · 报告 {{ row.taReportDone ?? 0 }}/{{ row.taPushed }}
                  </el-tag>
                  <el-tag v-if="(row.taFailed ?? 0) > 0" size="small" type="danger" effect="plain" style="margin-left:4px">失败 {{ row.taFailed }}</el-tag>
                </template>
              </span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="110"><template #default="{ row }">
          <el-button v-hasPermi="[permission('view')]" link type="primary" @click="show(row.id, row.deleted)">查看报告</el-button>
        </template></el-table-column>
      </el-table>
      <el-pagination v-model:current-page="page" :page-size="pageSize" :total="total" layout="total, prev, pager, next" class="mt-4" @current-change="load" />
    </el-card>
    <el-drawer v-model="visible" title="研讨任务" size="min(780px, 95vw)" @close="resetArtifacts" @closed="resetPanel">
      <div v-loading="panelBusy">
        <el-alert v-if="detail && detail.status !== 'DRAFT'" title="研究输入已冻结，需调整时请复制为新草稿。" type="info" :closable="false" class="mb-3" />
        <el-alert v-if="detail?.preparationStatus === 'READY' && !canDispatch" title="本地点时快照已就绪；当前无可用的市场外发许可或快照授权。" type="info" :closable="false" class="mb-3" />
        <el-alert v-if="detail?.missingReason" :title="detail.missingReason" type="warning" :closable="false" class="mb-3" />
        <el-alert v-if="detail?.deleteReason" :title="`删除原因：${detail.deleteReason}`" type="info" :closable="false" class="mb-3" />
        <el-form label-width="90px" :disabled="!!detail && (detail.status !== 'DRAFT' || detail.deleted)">
          <el-form-item label="任务名称"><el-input v-model="title" maxlength="255" /></el-form-item>
          <el-form-item label="市场">
            <el-select v-model="markets" multiple placeholder="选择市场（能否使用以服务端校验为准）" class="w-full">
              <el-option v-for="(label, value) in marketLabels" :key="value" :label="label" :value="value" />
            </el-select>
          </el-form-item>
          <el-form-item label="对象方式">
            <el-select v-model="selectionMode" style="width: 240px">
              <el-option label="指定研究标的" value="SYMBOLS" />
              <el-option label="对指定 A 股初筛" value="SCREENING" :disabled="!canScreen" />
            </el-select>
            <span v-if="!canScreen" class="ml-2">{{ capabilitiesLoading ? '查询能力中…' : '所选市场未开通本地初筛' }}</span>
          </el-form-item>
          <el-form-item label="快捷选标的">
            <el-select
              v-model="selectedInstrumentCodes"
              multiple
              filterable
              clearable
              placeholder="搜索并选择股票/期货（自动同步到下方标的框）"
              class="w-full"
              @change="syncSelectedSymbols"
            >
              <el-option
                v-for="inst in instrumentOptions"
                :key="inst.id"
                :label="`${inst.instrumentCode} ${inst.instrumentName || ''}`"
                :value="formatSymbolCode(inst.instrumentCode)"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="标的"><el-input v-model="symbols" type="textarea" :rows="2" maxlength="3000" placeholder="例如 SSE:600000, SZSE:000001；可由上方下拉选择或手动分隔输入" /></el-form-item>
          <el-form-item v-if="selectionMode === 'SCREENING'" label="成交量分位">
            <el-input v-model="minPercentile" inputmode="decimal" style="width: 150px" placeholder="日线最低值，0–1" />
            <span class="ml-2">仅对所填标的预览；缺失数据不视为零或通过。</span>
          </el-form-item>
          <el-form-item label="周期">
            <el-radio-group v-model="period"><el-radio-button value="SHORT">短期</el-radio-button><el-radio-button value="MEDIUM">中期</el-radio-button><el-radio-button value="LONG">长期</el-radio-button></el-radio-group>
          </el-form-item>
          <el-form-item label="研究要求"><el-input v-model="question" type="textarea" :rows="4" maxlength="4000" show-word-limit /></el-form-item>
        </el-form>
        <el-table v-if="resolutions.length" :data="resolutions" size="small" class="mb-3">
          <el-table-column prop="input" label="输入" width="130" />
          <el-table-column prop="status" label="解析结果" width="125" />
          <el-table-column label="匹配标的／原因" min-width="160"><template #default="{ row }">{{ row.reason || row.candidates?.map((item: SymbolResolution['candidates'][number]) => `${item.venue}:${item.symbol} ${item.displayName}`).join('、') }}</template></el-table-column>
        </el-table>
        <el-table v-if="screeningRows.length" :data="screeningRows" size="small" class="mb-3">
          <el-table-column prop="input" label="待筛标的" width="130" />
          <el-table-column label="初筛结果" width="110"><template #default="{ row }">{{ screeningLabels[row.result as ScreeningRow['result']] }}</template></el-table-column>
          <el-table-column label="成交量分位／缺口" min-width="160"><template #default="{ row }">{{ row.factorValue ?? row.missingReason }}</template></el-table-column>
        </el-table>
        <template v-if="detail && !detail.deleted">
          <el-descriptions :column="2" border size="small" class="mb-3">
            <el-descriptions-item label="当前进度">{{ statuses[detail.status] }}</el-descriptions-item>
            <el-descriptions-item label="数据准备">{{ prepareLabels[detail.preparationStatus] }}</el-descriptions-item>
            <el-descriptions-item v-if="detail.outcome" label="执行结论">{{ detail.outcome }}</el-descriptions-item>
            <el-descriptions-item v-if="detail.resultSummary" label="结果摘要">{{ detail.resultSummary }}</el-descriptions-item>
          </el-descriptions>
          <el-collapse class="mb-4">
            <el-collapse-item title="技术追踪详情（PCode / TASCode / 快照 / 准备与执行记录）" name="tech">
              <el-descriptions :column="2" border size="small" class="mb-3">
                <el-descriptions-item label="任务编号"><copy-text :text="detail.code" label="任务编号" /></el-descriptions-item>
                <el-descriptions-item label="PCode"><copy-text :text="detail.pcode" label="PCode" /></el-descriptions-item>
                <el-descriptions-item label="TASCode"><copy-text :text="detail.tasCodes" label="TASCode" /></el-descriptions-item>
                <el-descriptions-item v-if="detail.currentSnapshotId" label="输入快照">{{ detail.currentSnapshotId }}</el-descriptions-item>
              </el-descriptions>
              <h4>准备记录</h4>
              <el-table :data="attempts" size="small" empty-text="暂无准备尝试">
                <el-table-column prop="attemptNo" label="尝试" width="65" />
                <el-table-column prop="status" label="状态" width="110" />
                <el-table-column prop="failureStage" label="失败阶段" width="145" />
                <el-table-column prop="failureSummary" label="失败摘要" min-width="160" />
                <el-table-column prop="finishedAt" label="结束时间" width="175" />
              </el-table>
              <el-pagination v-model:current-page="attemptPage" :page-size="attemptPageSize" :total="attemptTotal" layout="prev, pager, next" @current-change="loadAttempts" />
              <h4 class="mt-3">异步执行</h4>
              <el-table :data="executions" size="small" empty-text="尚无投递执行">
                <el-table-column label="研究对象 ID" min-width="125"><template #default="{ row }"><span class="cell-ellipsis" :title="row.subjectId">{{ row.subjectId || '—' }}</span></template></el-table-column>
                <el-table-column prop="status" label="执行状态" width="120" />
                <el-table-column label="外部受理时间" min-width="155"><template #default="{ row }"><span class="cell-ellipsis" :title="row.acceptedAt">{{ row.acceptedAt || '—' }}</span></template></el-table-column>
                <el-table-column prop="errorCode" label="错误码" width="150" />
              </el-table>
              <el-pagination v-if="executionTotal > executionPageSize" v-model:current-page="executionPage" :page-size="executionPageSize" :total="executionTotal" layout="prev, pager, next" @current-change="loadExecutions" />
            </el-collapse-item>
          </el-collapse>
          <section v-if="canViewArtifacts" class="mt-4">
            <h4>研讨产物</h4>
            <p>产物为 AI 草稿；校验通过不代表内容已被证实。仅可对存储可用、校验通过的产物尝试预览或下载，最终以服务端为准。</p>
            <div v-if="artifactListFailed" class="mb-2" role="alert">
              研讨产物加载失败。<el-button link type="primary" @click="loadArtifacts">重试</el-button>
            </div>
            <el-table v-else v-loading="artifactsLoading" :data="artifacts" row-key="id" size="small" empty-text="暂无研讨产物">
              <el-table-column label="类型" width="65"><template #default="{ row }">{{ artifactKinds[row.kind as SeminarArtifact['kind']] || row.kind }}</template></el-table-column>
              <el-table-column label="标的 TASCode" min-width="115"><template #default="{ row }"><copy-text :text="row.tasCode" label="TASCode" truncate /></template></el-table-column>
              <el-table-column label="版本" min-width="75"><template #default="{ row }"><span class="cell-ellipsis" :title="row.artifactVersion">{{ row.artifactVersion || '—' }}</span></template></el-table-column>
              <el-table-column label="外部报告编号" min-width="165"><template #default="{ row }"><copy-text :text="row.externalReportId" label="外部报告编号" truncate /></template></el-table-column>
              <el-table-column label="存储状态" width="85"><template #default="{ row }">{{ artifactStates[row.state as SeminarArtifact['state']] || row.state }}</template></el-table-column>
              <el-table-column label="校验状态" width="85"><template #default="{ row }">{{ validationStates[row.validationState as SeminarArtifact['validationState']] || row.validationState }}</template></el-table-column>
              <el-table-column label="接收时间（UTC）" min-width="145"><template #default="{ row }"><span class="cell-ellipsis" :title="row.receivedAt">{{ row.receivedAt || '—' }}</span></template></el-table-column>
              <el-table-column label="人工审核" width="90"><template #default="{ row }">{{ row.humanReviewState ? humanStates[row.humanReviewState as keyof typeof humanStates] : '—' }}</template></el-table-column>
              <el-table-column label="操作" width="170">
                <template #default="{ row }">
                  <el-button
                    link type="primary" :disabled="artifactActionsDisabled(row as SeminarArtifact)"
                    :loading="artifactOperation?.id === row.id && artifactOperation?.action === 'preview'" @click="accessArtifact(row as SeminarArtifact, 'preview')"
                  >预览</el-button>
                  <el-button
                    v-if="canDownloadArtifacts" link type="primary" :disabled="artifactActionsDisabled(row as SeminarArtifact)"
                    :loading="artifactOperation?.id === row.id && artifactOperation?.action === 'download'" @click="accessArtifact(row as SeminarArtifact, 'download')"
                  >下载</el-button>
                  <el-button v-if="canReviewArtifacts && row.humanReviewState === 'PENDING'" link type="warning"
                    :disabled="artifactActionsDisabled(row as SeminarArtifact)" @click="accessArtifact(row as SeminarArtifact, 'review')">审核</el-button>
                </template>
              </el-table-column>
            </el-table>
            <el-pagination v-if="artifactTotal > artifactPageSize" v-model:current-page="artifactPage" :page-size="artifactPageSize" :total="artifactTotal" layout="prev, pager, next" @current-change="loadArtifacts" />
          </section>
        </template>
      </div>
      <template #footer>
        <div class="flex flex-wrap justify-end gap-2">
          <el-button v-if="selectionMode === 'SYMBOLS' && (!detail || (!detail.deleted && detail.status === 'DRAFT'))" v-hasPermi="[permission('create')]" :disabled="panelBusy" @click="resolve">预览标的</el-button>
          <el-button v-if="selectionMode === 'SCREENING' && (!detail || (!detail.deleted && detail.status === 'DRAFT'))" v-hasPermi="[permission('create')]" :disabled="panelBusy || !canScreen" @click="previewScreening">预览初筛</el-button>
          <el-button v-if="!detail || (!detail.deleted && detail.status === 'DRAFT')" v-hasPermi="[permission(detail ? 'edit' : 'create')]" :loading="panelBusy" @click="save">仅保存草稿</el-button>
          <el-button v-if="!detail || (!detail.deleted && (detail.status === 'DRAFT' || (detail.status === 'PREPARING' && detail.preparationStatus !== 'RUNNING')))" v-hasPermi="[permission('dispatch')]" type="primary" :loading="panelBusy" @click="oneClickLaunch">一键发起 AI 分析</el-button>
          <el-button v-for="action in availableActions" :key="action" v-hasPermi="[permission(action)]" :disabled="panelBusy" @click="act(action)">{{ actionLabels[action] }}</el-button>
        </div>
      </template>
    </el-drawer>
    <el-dialog v-if="visible && canViewArtifacts" v-model="previewVisible" title="AI 投研报告预览" width="min(780px, 95vw)" destroy-on-close append-to-body @close="previewText = ''">
      <div class="max-h-[65vh] overflow-auto leading-relaxed markdown-preview" v-html="renderedPreviewHtml" />
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { listInstrument } from '@/api/quant/instrument';
import type { InstrumentVO } from '@/api/quant/instrument/types';
import {
  downloadSeminarArtifact, getSeminar, listPreparationAttempts, listSeminarArtifacts, listSeminarExecutions, listSeminars,
  performSeminarAction, previewSeminarArtifact, previewSeminarScreening, resolveSeminarSymbols, reviewSeminarBrief, saveSeminar, seminarMarketOptions
} from '@/api/quant/research/seminar';
import type { ScreeningRow, SeminarAction, SeminarArtifact, SeminarAttempt, SeminarDetail, SeminarExecution, SeminarInput, SeminarRow, SymbolResolution } from '@/api/quant/research/seminar';
import { checkPermi } from '@/utils/permission';
import { isHandledRequestError } from '@/utils/request';
import { saveBlob } from '@/utils/save';
import CopyText from '@/components/CopyText/index.vue';

defineOptions({ name: 'ResearchSeminar' });
const permission = (action: string) => `quant:research:seminar:${action}`;
const statuses = { DRAFT: '草稿', PREPARING: '准备中', DISCUSSING: '研讨中', PENDING: '待审', FINISHED: '已结束', ARCHIVED: '已归档' };
const prepareLabels = { PENDING: '待准备', RUNNING: '准备中', READY: '已就绪', FAILED: '准备失败' };
const marketLabels = { CN_STOCK: '中国内地股票', US_STOCK: '美股', CN_FUTURES: '国内期货', GLOBAL_FUTURES: '海外期货', FOREX: '外汇', GOLD: '黄金', ETF: 'ETF' };
const actionLabels: Record<SeminarAction, string> = { prepare: '准备／重试', dispatch: '推送研讨', cancel: '结束研讨', archive: '归档', copy: '复制草稿', delete: '删除', restore: '恢复' };
const artifactKinds: Record<SeminarArtifact['kind'], string> = { REPORT: '报告', BRIEF: '简报' };
const artifactStates: Record<SeminarArtifact['state'], string> = { PENDING_UPLOAD: '待上传', AVAILABLE: '可用', FAILED: '上传失败', QUARANTINED: '已隔离' };
const validationStates: Record<SeminarArtifact['validationState'], string> = { PENDING: '待校验', PASSED: '校验通过', NEEDS_REVIEW: '需复核', REJECTED: '未通过' };
const humanStates = { PENDING: '待人工审核', APPROVED: '已通过', REJECTED: '已拒绝' };
const screeningLabels = { PASS: '命中', REJECT: '未命中', DEFER: '待补证' };
const keyword = ref('');
const taskCode = ref('');
const status = ref('');
const deleted = ref(false);
const page = ref(1);
const pageSize = 20;
const total = ref(0);
const rows = ref<SeminarRow[]>([]);
const loading = ref(false);
let listEpoch = 0;
const visible = ref(false);
const panelBusy = ref(false);
const detail = ref<SeminarDetail>();
const title = ref('');
const symbols = ref('');
const markets = ref<string[]>([]);
const selectionMode = ref<SeminarInput['selectionMode']>('SYMBOLS');
const minPercentile = ref('');
const screeningRows = ref<ScreeningRow[]>([]);
const screeningMarkets = ref<string[]>([]);
const externalMarkets = ref<string[]>([]);
const capabilitiesLoading = ref(false);
const canDispatch = computed(() => !!detail.value?.externalDispatchGrant && detail.value.input.markets.every(m => externalMarkets.value.includes(m)));
const canScreen = computed(() => markets.value.length === 1 && markets.value[0] === 'CN_STOCK' && screeningMarkets.value.includes('CN_STOCK'));
const period = ref<SeminarInput['researchPeriod']>('MEDIUM');
const question = ref('');
const resolutions = ref<SymbolResolution[]>([]);
const attempts = ref<SeminarAttempt[]>([]);
const attemptPage = ref(1);
const attemptTotal = ref(0);
const attemptPageSize = 10;
const executions = ref<SeminarExecution[]>([]);
const executionPage = ref(1);
const executionTotal = ref(0);
const executionPageSize = 10;
let executionEpoch = 0;
let panelEpoch = 0;
let attemptEpoch = 0;
const artifacts = ref<SeminarArtifact[]>([]);
const artifactPage = ref(1);
const artifactPageSize = 10;
const artifactTotal = ref(0);
const artifactsLoading = ref(false);
const artifactListFailed = ref(false);
let artifactEpoch = 0;
type ArtifactAction = 'preview' | 'download' | 'review';
const artifactOperation = shallowRef<{ id: string; action: ArtifactAction }>();
const previewVisible = ref(false);
const previewText = ref('');
const route = useRoute();
const instrumentOptions = ref<InstrumentVO[]>([]);
const selectedInstrumentCodes = ref<string[]>([]);

function formatSymbolCode(code: string) {
  const c = (code || '').trim();
  if (!c || c.includes(':')) return c;
  if (/^6\d{5}$/.test(c)) return `SSE:${c}`;
  if (/^[03]\d{5}$/.test(c)) return `SZSE:${c}`;
  return c;
}

function syncSelectedSymbols(vals: string[]) {
  symbols.value = vals.join(', ');
}

async function loadInstrumentOptions() {
  try {
    const res = await listInstrument({ pageNum: 1, pageSize: 500 });
    instrumentOptions.value = res.data?.rows ?? [];
  } catch {
    instrumentOptions.value = [];
  }
}

/** 安全 Markdown 渲染（先转义全部 HTML 特殊字符防 XSS，再转换标题/加粗/列表/换行） */
const renderedPreviewHtml = computed(() => {
  const escaped = (previewText.value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  return escaped
    .replace(/^###\s+(.+)$/gm, '<h4 class="font-bold mt-3 mb-1">$1</h4>')
    .replace(/^##\s+(.+)$/gm, '<h3 class="font-bold text-base mt-4 mb-2">$1</h3>')
    .replace(/^#\s+(.+)$/gm, '<h2 class="font-bold text-lg mt-4 mb-2">$1</h2>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^[-*]\s+(.+)$/gm, '<li class="ml-4 list-disc">$1</li>')
    .replace(/\n/g, '<br />');
});
const canViewArtifacts = computed(() => checkPermi([permission('view')]) && checkPermi([permission('artifact:view')]));
const canDownloadArtifacts = computed(() => checkPermi([permission('view')]) && checkPermi([permission('artifact:download')]));
const canReviewArtifacts = computed(() => canViewArtifacts.value && checkPermi([permission('result:review')]));
watch([selectionMode, minPercentile, symbols, markets], () => { screeningRows.value = []; }, { deep: true });

async function loadCapabilities() {
  capabilitiesLoading.value = true;
  const load = async (capabilityCode: 'SCREEN' | 'EXTERNAL_RESEARCH') => {
    const { data } = await seminarMarketOptions(capabilityCode);
    return data.items.filter(item => item.available).map(item => item.marketCode);
  };
  try {
    const [screen, external] = await Promise.allSettled([load('SCREEN'), load('EXTERNAL_RESEARCH')]);
    screeningMarkets.value = screen.status === 'fulfilled' ? screen.value : [];
    externalMarkets.value = external.status === 'fulfilled' ? external.value : [];
  } finally { capabilitiesLoading.value = false; }
}
const availableActions = computed<SeminarAction[]>(() => {
  const row = detail.value;
  if (!row) return [];
  if (row.deleted) return ['restore'];
  if (row.status === 'DRAFT') return ['prepare', 'copy', 'delete'];
  if (row.status === 'PREPARING') return [
    ...(row.preparationStatus === 'FAILED' ? ['prepare' as const] : []),
    ...(row.preparationStatus === 'READY' && canDispatch.value ? ['dispatch' as const] : []),
    'cancel', 'copy'
  ];
  if (row.status === 'DISCUSSING') return ['copy'];
  if (row.status === 'PENDING') return ['cancel', 'copy'];
  return row.status === 'FINISHED' ? ['archive', 'copy', 'delete'] : ['copy', 'delete'];
});

async function load() {
  const epoch = ++listEpoch;
  loading.value = true;
  try {
    const { data } = await listSeminars({ pageNum: page.value, pageSize, keyword: (keyword.value ?? '').trim() || undefined, taskCode: (taskCode.value ?? '').trim() || undefined, status: status.value || undefined, deleted: deleted.value });
    if (epoch === listEpoch) {
      rows.value = data.rows;
      total.value = data.total;
    }
  } catch {
    // Existing request interceptor shows the error.
  } finally {
    if (epoch === listEpoch) loading.value = false;
  }
}
function search() {
  page.value = 1;
  void load();
}
function resetArtifacts() {
  artifactEpoch++;
  artifacts.value = [];
  artifactTotal.value = 0;
  artifactPage.value = 1;
  artifactsLoading.value = false;
  artifactListFailed.value = false;
  artifactOperation.value = undefined;
  previewVisible.value = false;
  previewText.value = '';
}
function resetPanel() {
  panelEpoch++;
  attemptEpoch++;
  executionEpoch++;
  resetArtifacts();
  detail.value = undefined;
  title.value = '';
  symbols.value = '';
  markets.value = ['CN_STOCK'];
  question.value = '';
  period.value = 'MEDIUM';
  selectionMode.value = 'SYMBOLS';
  minPercentile.value = '';
  screeningRows.value = [];
  resolutions.value = [];
  attempts.value = [];
  attemptTotal.value = 0;
  attemptPage.value = 1;
  executions.value = [];
  executionPage.value = 1;
  executionTotal.value = 0;
  panelBusy.value = false;
}
function newDraft() {
  resetPanel();
  visible.value = true;
}
function hydrate(row: SeminarDetail) {
  detail.value = row;
  title.value = row.title;
  symbols.value = row.input.symbolInputs.join(', ');
  markets.value = [...row.input.markets];
  selectionMode.value = row.input.selectionMode;
  minPercentile.value = row.input.selectionMode === 'SCREENING' ? String(row.input.filters.conditions[0]?.values[0] ?? '') : '';
  period.value = row.input.researchPeriod;
  question.value = row.input.researchQuestion;
}
async function loadAttempts() {
  const row = detail.value;
  if (!row || row.deleted) return;
  const epoch = ++attemptEpoch;
  try {
    const { data } = await listPreparationAttempts(row.id, attemptPage.value, attemptPageSize);
    if (epoch === attemptEpoch) {
      attempts.value = data.rows;
      attemptTotal.value = data.total;
    }
  } catch {
    // Existing request interceptor shows the error.
  }
}
async function loadExecutions() {
  const row = detail.value;
  if (!row || row.deleted) return;
  const epoch = ++executionEpoch;
  try {
    const { data } = await listSeminarExecutions(row.id, executionPage.value, executionPageSize);
    if (epoch === executionEpoch && detail.value?.id === row.id) {
      executions.value = data.rows;
      executionTotal.value = data.total;
    }
  } catch {
    if (epoch === executionEpoch) executions.value = [];
  }
}
async function loadArtifacts() {
  const row = detail.value;
  if (!visible.value || !row || row.deleted || !canViewArtifacts.value) return;
  const epoch = ++artifactEpoch;
  artifactsLoading.value = true;
  artifactListFailed.value = false;
  const canApply = () => epoch === artifactEpoch && visible.value && canViewArtifacts.value;
  try {
    const { data } = await listSeminarArtifacts(row.id, artifactPage.value, artifactPageSize);
    if (canApply()) {
      artifacts.value = data.rows;
      artifactTotal.value = data.total;
    }
  } catch {
    if (canApply()) {
      artifacts.value = [];
      artifactListFailed.value = true;
    }
  } finally {
    if (epoch === artifactEpoch) artifactsLoading.value = false;
  }
}
function artifactIsAccessible(artifact: SeminarArtifact) {
  return (artifact.kind === 'REPORT' || artifact.kind === 'BRIEF') && artifact.state === 'AVAILABLE' && artifact.validationState === 'PASSED'
    && artifact.humanReviewState !== 'REJECTED';
}
function artifactActionsDisabled(artifact: SeminarArtifact) {
  return panelBusy.value || artifactsLoading.value || !!artifactOperation.value || !artifactIsAccessible(artifact);
}
async function accessArtifact(artifact: SeminarArtifact, action: ArtifactAction) {
  if (!visible.value || !detail.value || detail.value.deleted || !canViewArtifacts.value
    || (action === 'download' && !canDownloadArtifacts.value)
    || (action === 'review' && (!canReviewArtifacts.value || artifact.humanReviewState !== 'PENDING'))
    || artifactActionsDisabled(artifact)) return;
  const epoch = artifactEpoch;
  const operation = { id: artifact.id, action };
  artifactOperation.value = operation;
  const isCurrent = () => epoch === artifactEpoch && visible.value && canViewArtifacts.value
    && (action !== 'download' || canDownloadArtifacts.value) && (action !== 'review' || canReviewArtifacts.value);
  try {
    if (action === 'preview') {
      const { data } = await previewSeminarArtifact(artifact.id);
      if (!isCurrent()) return;
      if (typeof data !== 'string') throw new Error('研讨产物预览未返回文本');
      previewText.value = data;
      previewVisible.value = true;
    } else if (action === 'download') {
      const { blob, fileName } = await downloadSeminarArtifact(artifact.id);
      if (isCurrent()) saveBlob(blob, fileName);
    } else {
      const decision = await ElMessageBox.confirm('通过审核不会发布消息或创建事实。请选择通过或驳回。', '人工审核产物', {
        confirmButtonText: '通过', cancelButtonText: '驳回', distinguishCancelAndClose: true
      }).then(() => 'APPROVE' as const, (action: unknown) => action === 'cancel' ? 'REJECT' as const : undefined);
      if (!decision || !isCurrent()) return;
      const { value } = await ElMessageBox.prompt('审核决定提交后不可修改，请填写理由。', decision === 'APPROVE' ? '通过审核' : '驳回产物', {
        inputValidator: (text) => !!text?.trim() && text.trim().length <= 1000 || '请输入 1–1000 个字符'
      });
      if (!isCurrent()) return;
      await reviewSeminarBrief(artifact.id, decision, value.trim());
      if (isCurrent()) {
        previewVisible.value = false;
        ElMessage.success('审核决定已记录');
        await loadArtifacts();
      }
    }
  } catch (error) {
    if (isCurrent() && !isHandledRequestError(error) && error instanceof Error) ElMessage.error(error.message);
  } finally {
    if (artifactOperation.value === operation) artifactOperation.value = undefined;
  }
}
async function show(id: string, isDeleted: boolean) {
  resetPanel();
  const epoch = panelEpoch;
  visible.value = true;
  panelBusy.value = true;
  try {
    const { data } = await getSeminar(id, isDeleted);
    if (epoch === panelEpoch) {
      hydrate(data);
      void loadAttempts();
      void loadExecutions();
      void loadArtifacts();
    }
  } catch {
    if (epoch === panelEpoch) visible.value = false;
  } finally {
    if (epoch === panelEpoch) panelBusy.value = false;
  }
}
function input(): SeminarInput {
  const existing = detail.value?.input;
  const prior = existing?.filters.conditions[0];
  // Preserve API-authored compound conditions when editing unrelated fields.
  const filters: SeminarInput['filters'] = selectionMode.value === 'SYMBOLS' ? { logic: 'AND', conditions: [] }
    : existing?.selectionMode === 'SCREENING' && minPercentile.value === String(prior?.values[0] ?? '') ? existing.filters
    : { logic: 'AND', conditions: [{ factorCode: 'stock.volume_percentile', operator: 'GTE', values: [Number(minPercentile.value)], timeframe: 'DAY', ruleVersion: 'volume-percentile-v1' }] };
  return {
    schemaVersion: 'qpf.seminar-input.v1', messageRefs: [],
    profile: 'stock-research-v1', options: { maxSubjects: 20, maxRounds: 2 }, ...existing,
    selectionMode: selectionMode.value, filters, patternFilters: selectionMode.value === 'SCREENING' ? existing?.patternFilters || [] : [],
    markets: markets.value, symbolInputs: symbols.value.split(/[,，\r\n]+/).map((symbol) => symbol.trim()).filter(Boolean), researchPeriod: period.value, researchQuestion: question.value.trim()
  };
}
function validScreening() {
  if (selectionMode.value !== 'SCREENING') return true;
  const value = minPercentile.value.trim();
  if (!/^(?:0(?:\.\d{1,8})?|1(?:\.0{1,8})?)$/.test(value) || !input().symbolInputs.length) {
    ElMessage.warning('请输入标的及 0–1 的最低分位（最多 8 位小数）');
    return false;
  }
  return true;
}
async function previewScreening() {
  if (!canScreen.value || !validScreening()) return;
  const epoch = panelEpoch;
  const snapshot = input();
  screeningRows.value = [];
  panelBusy.value = true;
  try {
    const { data } = await previewSeminarScreening(snapshot);
    if (epoch === panelEpoch && JSON.stringify(input()) === JSON.stringify(snapshot)) screeningRows.value = data;
  } catch {
    // Existing request interceptor shows the error.
  } finally {
    if (epoch === panelEpoch) panelBusy.value = false;
  }
}
async function resolve() {
  const { markets: marketCodes, symbolInputs } = input();
  if (!marketCodes.length || !symbolInputs.length) return ElMessage.warning('请至少选择一个市场、填写一个标的');
  const epoch = panelEpoch;
  panelBusy.value = true;
  try {
    const { data } = await resolveSeminarSymbols({ markets: marketCodes, symbolInputs });
    if (epoch === panelEpoch) resolutions.value = data;
  } catch {
    // Existing request interceptor shows the error.
  } finally {
    if (epoch === panelEpoch) panelBusy.value = false;
  }
}
async function save() {
  if (!title.value.trim()) return ElMessage.warning('请输入任务名称');
  if (!validScreening()) return;
  const epoch = panelEpoch;
  panelBusy.value = true;
  try {
    await saveSeminar({ title: title.value.trim(), input: input(), expectedVersion: detail.value?.rowVersion }, detail.value?.id);
    if (epoch === panelEpoch) visible.value = false;
    ElMessage.success('草稿已保存');
    await load();
  } catch {
    // Existing request interceptor shows the error.
  } finally {
    if (epoch === panelEpoch) panelBusy.value = false;
  }
}
async function act(action: SeminarAction) {
  const row = detail.value;
  if (!row || panelBusy.value) return;
  const epoch = panelEpoch;
  panelBusy.value = true;
  try {
    let reason: string | undefined;
    if (['delete', 'restore', 'archive', 'cancel'].includes(action)) {
      const result = await ElMessageBox.prompt('请输入操作原因', actionLabels[action], { inputValidator: (value) => (value?.trim() && value.trim().length <= 500) || '请输入 1–500 个字符' });
      reason = result.value.trim();
    } else if (action === 'prepare') {
      await ElMessageBox.confirm('准备后不能修改本次研究输入。将使用已经保存的草稿，而不是表单内未保存的修改。', '确认准备');
    }
    if (epoch !== panelEpoch) return;
    const { data } = await performSeminarAction(row.id, action, row.rowVersion, reason);
    if (epoch === panelEpoch) {
      if (action === 'delete' || action === 'restore' || action === 'copy') visible.value = false;
      else {
        hydrate(data);
        attemptPage.value = 1;
        void loadAttempts();
        executionPage.value = 1;
        void loadExecutions();
        artifactPage.value = 1;
        void loadArtifacts();
      }
    }
    if (action === 'prepare' && data.preparationStatus === 'FAILED') ElMessage.warning('准备未通过，请查看失败原因');
    else ElMessage.success(`${actionLabels[action]}操作已完成`);
    await load();
  } catch {
    // A cancelled dialog is not an error; API errors are handled centrally.
  } finally {
    if (epoch === panelEpoch) panelBusy.value = false;
  }
}
/**
 * 一键发起 AI 分析（Step 2C / REQ-08）：
 * 顺序编排：保存草稿（复用已有 seminarId 防重复）→ 准备快照 → 就绪后自动推送 TradingAgents。
 */
async function oneClickLaunch() {
  if (!title.value.trim()) return ElMessage.warning('请输入任务名称');
  if (!validScreening()) return;
  const epoch = panelEpoch;
  panelBusy.value = true;
  try {
    let current = detail.value;
    // 1) 若尚未保存或仍在草稿态，先保存并拿到/复用 seminarId
    if (!current || current.status === 'DRAFT') {
      const saved = await saveSeminar(
        { title: title.value.trim(), input: input(), expectedVersion: current?.rowVersion },
        current?.id
      );
      if (epoch !== panelEpoch) return;
      current = saved.data;
      hydrate(current);
    }
    // 2) 自动准备快照（DRAFT 或 PREPARING/FAILED）
    if (current.status === 'DRAFT' || (current.status === 'PREPARING' && current.preparationStatus !== 'READY')) {
      const prepared = await performSeminarAction(current.id, 'prepare', current.rowVersion);
      if (epoch !== panelEpoch) return;
      current = prepared.data;
      hydrate(current);
      if (current.preparationStatus !== 'READY') {
        ElMessage.warning(current.missingReason || '本地数据准备未就绪，请先补齐数据后直接重试（不会重复建草稿）');
        await load();
        return;
      }
    }
    // 3) 校验市场外发许可后自动推送 TradingAgents
    if (!canDispatch.value) {
      ElMessage.warning('本地数据已就绪，但当前市场未开通 TradingAgents 外发许可，请前往【基础配置 → 市场能力配置】开启');
      await load();
      return;
    }
    const dispatched = await performSeminarAction(current.id, 'dispatch', current.rowVersion);
    if (epoch === panelEpoch) {
      hydrate(dispatched.data);
      void loadAttempts();
      void loadExecutions();
      void loadArtifacts();
    }
    ElMessage.success('已一键发起 AI 智能投研，正在交由 TradingAgents 深度分析');
    await load();
  } catch {
    // 统一由拦截器提示错误，保留当前 seminarId 方便直接重试
  } finally {
    if (epoch === panelEpoch) panelBusy.value = false;
  }
}

onMounted(() => {
  void load();
  void loadCapabilities();
  void loadInstrumentOptions();
  // 支持从「量化初筛候选池」一键带入安全边际 PASS 标的
  const prefillSymbols = typeof route.query.symbols === 'string' ? route.query.symbols.trim() : '';
  if (prefillSymbols) {
    newDraft();
    markets.value = ['CN_STOCK'];
    symbols.value = prefillSymbols;
    selectedInstrumentCodes.value = prefillSymbols.split(/[,，\r\n]+/).map(s => s.trim()).filter(Boolean);
    title.value = typeof route.query.title === 'string' && route.query.title.trim()
      ? route.query.title.trim()
      : '安全边际初筛标的 — AI 财报与护城河定性调研';
    question.value = typeof route.query.question === 'string' && route.query.question.trim()
      ? route.query.question.trim()
      : '请针对以上通过“PE历史分位<30%、股息率>3%、低于行业PE中位数”初筛的标的，重点做财报与业务定性调研：确认低估值是否因基本面永久性恶化（技术淘汰/核心客户流失），评估盈利能力与护城河是否稳固。';
  }
});
onDeactivated(resetArtifacts);
onActivated(loadArtifacts);
onUnmounted(resetArtifacts);
</script>

<style scoped>
/* 表格内单行省略：替代 el-tooltip 的 show-overflow-tooltip，避免抽屉内提示错位；文本可选可复制 */
.cell-ellipsis {
  display: block;
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  user-select: text;
}
</style>
