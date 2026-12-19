<script setup lang="ts">
import { ElMessage } from 'element-plus';
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { runMarginOfSafetyScreen } from '@/api/quant/factor';
import type { InstrumentVO } from '@/api/quant/instrument/types';
import type {
  CandidateAssessmentVO,
  CandidateQuery,
  ScreeningRunQuery,
  ScreeningRunVO,
  ScreeningTriggerForm
} from '@/api/quant/research/types';
import { listInstrument } from '@/api/quant/instrument';
import { listCandidate, listScreeningRun, triggerScreening } from '@/api/quant/research';
import { useDict } from '@/composables/useDict';

// 枚举下拉统一走后端字典接口（事实源在后端，禁止前端硬编码）
const { options: entryTypeOptions, labelOf: entryTypeLabel } = useDict('CandidateEntryType');
const triggerEntryTypeOptions = computed(() => entryTypeOptions.value.filter(opt => opt.value !== 'EVENT_NEWS'));
const { options: runStatusOptions } = useDict('ScreeningRunStatus');
const { options: resultTypeOptions, labelOf: resultTypeLabel } = useDict('ScreeningResultType');
const { labelOf: stageLabel } = useDict('CandidateStage');
const { labelOf: reasonCodeLabel } = useDict('RejectReasonCode');

// ---- 上半：筛选运行列表 ----
const runLoading = ref(false);
const runTotal = ref(0);
const runList = ref<ScreeningRunVO[]>([]);
const runQuery = reactive<ScreeningRunQuery>({
  pageNum: 1,
  pageSize: 10,
  entryType: '',
  status: ''
});

async function getRunList() {
  runLoading.value = true;
  try {
    const res = await listScreeningRun(runQuery);
    runList.value = res.data?.rows ?? [];
    runTotal.value = res.data?.total ?? 0;
  } finally {
    runLoading.value = false;
  }
}

function runQueryClick() {
  runQuery.pageNum = 1;
  getRunList();
}

function runResetClick() {
  runQuery.entryType = '';
  runQuery.status = '';
  runQueryClick();
}

// 点击运行行 → 加载下半候选明细
const currentRun = ref<ScreeningRunVO>();

function handleRunSelect(row: ScreeningRunVO) {
  currentRun.value = row;
  candidateQuery.screeningRunId = row.pkId;
  candidateQuery.resultType = '';
  candidateQueryClick();
}

// ---- 手动触发筛选 ----
const router = useRouter();
const mosVisible = ref(false);
const mosLoading = ref(false);
const mosParams = reactive({ pePercentileMax: 30, dvRatioMin: 3.0, minHistoryDays: 60, minIndustryPeers: 3 });
const mosResult = ref<{ tradeDate?: string; passCount: number; rejectCount: number; deferCount: number; items: any[] }>({
  passCount: 0,
  rejectCount: 0,
  deferCount: 0,
  items: []
});
const mosSelected = ref<any[]>([]);
const mosTableRef = ref<any>(null);
// 单次送入 AI 财报定性调研的勾选上限（需求：一次最多不超过 25 只）
const MOS_MAX_SELECT = 25;

function handleMosSelectionChange(rows: any[]) {
  if (rows.length > MOS_MAX_SELECT) {
    mosSelected.value = rows.slice(0, MOS_MAX_SELECT);
    rows.slice(MOS_MAX_SELECT).forEach((r) => mosTableRef.value?.toggleRowSelection(r, false));
    ElMessage.warning(`一次最多选择 ${MOS_MAX_SELECT} 只标的，已保留前 ${MOS_MAX_SELECT} 只`);
    return;
  }
  mosSelected.value = rows;
}

async function handleRunMarginOfSafety() {
  mosLoading.value = true;
  try {
    const res = await runMarginOfSafetyScreen({ ...mosParams });
    mosResult.value = res.data ?? { passCount: 0, rejectCount: 0, deferCount: 0, items: [] };
  } finally {
    mosLoading.value = false;
  }
}

function sendSelectedToSeminar() {
  const picked = mosSelected.value.slice(0, MOS_MAX_SELECT);
  if (!picked.length) {
    ElMessage.warning('请至少勾选 1 只标的送入 AI 财报定性调研');
    return;
  }
  const codes = picked.map((r: any) => {
    const c = String(r.instrumentCode || '').trim();
    if (/^6\d{5}$/.test(c)) return `SSE:${c}`;
    if (/^[03]\d{5}$/.test(c)) return `SZSE:${c}`;
    return c;
  });
  mosVisible.value = false;
  router.push({
    path: '/quant-ai/seminar',
    query: { symbols: codes.join(', ') }
  }).catch(() => {
    router.push({ path: '/quant/research/seminar', query: { symbols: codes.join(', ') } });
  });
}
const triggerVisible = ref(false);
const triggerLoading = ref(false);
const triggerForm = reactive<ScreeningTriggerForm>({
  entryType: '',
  assetScope: '',
  triggerSource: 'MANUAL'
});

const scopeProductType = ref('');
const scopeInstrumentIds = ref<string[]>([]);
const instrumentOptions = ref<InstrumentVO[]>([]);
const instrumentLoading = ref(false);
const { options: productTypeOptions } = useDict('ProductType');
const marketOptions = computed(() => productTypeOptions.value.filter(opt => ['STOCK', 'FUTURE'].includes(opt.value)));
const instrumentKeyword = ref('');
const instrumentPage = ref(1);
const instrumentTotal = ref(0);
const instrumentPageSize = 20;
let instrumentRequest = 0;
async function loadScopeInstruments(keyword = instrumentKeyword.value, page = instrumentPage.value) {
  instrumentKeyword.value = keyword;
  instrumentPage.value = page;
  const requestId = ++instrumentRequest;
  instrumentLoading.value = true;
  try {
    const res = await listInstrument({
      pageNum: page,
      pageSize: instrumentPageSize,
      keyword: keyword || undefined,
      productType: scopeProductType.value || undefined
    });
    if (requestId !== instrumentRequest) return;
    const retained = instrumentOptions.value.filter(inst => scopeInstrumentIds.value.includes(String(inst.id)));
    instrumentOptions.value = [
      ...new Map([...retained, ...(res.data?.rows ?? [])].map(inst => [String(inst.id), inst])).values()
    ];
    instrumentTotal.value = res.data?.total ?? 0;
  } finally {
    if (requestId === instrumentRequest) instrumentLoading.value = false;
  }
}

function changeScopeMarket() {
  scopeInstrumentIds.value = [];
  instrumentOptions.value = [];
  loadScopeInstruments('', 1);
}

function searchScopeInstruments(keyword: string) {
  loadScopeInstruments(keyword, 1);
}

function handleTriggerOpen() {
  triggerForm.entryType = '';
  triggerForm.triggerSource = 'MANUAL';
  scopeProductType.value = '';
  scopeInstrumentIds.value = [];
  instrumentOptions.value = [];
  triggerVisible.value = true;
  loadScopeInstruments('', 1);
}

async function submitTrigger() {
  if (!triggerForm.entryType || triggerForm.entryType === 'EVENT_NEWS') {
    ElMessage.warning('请选择支持的候选入口，新闻仅支持查询');
    return;
  }
  if (triggerLoading.value) return;
  // 以字符串保存雪花 ID，序列化为 JSON 数字字面量时不经过 Number，避免精度丢失。
  if (
    scopeInstrumentIds.value.some(id => !/^[1-9]\d{0,18}$/.test(id) || (id.length === 19 && id > '9223372036854775807'))
  ) {
    ElMessage.warning('所选标的编号无效，请重新选择');
    return;
  }
  const scopeFields: string[] = [];
  if (scopeProductType.value) scopeFields.push(`"productType":${JSON.stringify(scopeProductType.value)}`);
  if (scopeInstrumentIds.value.length) scopeFields.push(`"instrumentIds":[${scopeInstrumentIds.value.join(',')}]`);
  triggerLoading.value = true;
  try {
    await triggerScreening({
      entryType: triggerForm.entryType,
      assetScope: scopeFields.length ? `{${scopeFields.join(',')}}` : undefined,
      triggerSource: triggerForm.triggerSource
    });
    ElMessage.success('已触发筛选，运行完成后可查看候选明细');
    triggerVisible.value = false;
    runQueryClick();
  } finally {
    triggerLoading.value = false;
  }
}

// ---- 下半：候选明细 ----
const candidateLoading = ref(false);
const candidateTotal = ref(0);
const candidateList = ref<CandidateAssessmentVO[]>([]);
const candidateQuery = reactive<CandidateQuery>({
  pageNum: 1,
  pageSize: 10,
  screeningRunId: undefined,
  resultType: ''
});

async function getCandidateList() {
  if (candidateQuery.screeningRunId === undefined || candidateQuery.screeningRunId === null) {
    candidateList.value = [];
    candidateTotal.value = 0;
    return;
  }
  candidateLoading.value = true;
  try {
    const res = await listCandidate(candidateQuery);
    candidateList.value = res.data?.rows ?? [];
    candidateTotal.value = res.data?.total ?? 0;
  } finally {
    candidateLoading.value = false;
  }
}

function candidateQueryClick() {
  candidateQuery.pageNum = 1;
  getCandidateList();
}

// ---- 展示辅助 ----
// 硬门禁结果：JSON 字符串解析为逐项数组（gate/passed/evidenceRef），解析失败降级原文
interface HardGateItem {
  gate?: string;
  passed?: boolean;
  evidenceRef?: string;
  reason?: string;
  [key: string]: unknown;
}

function parseHardGates(raw?: string): HardGateItem[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HardGateItem[]) : undefined;
  } catch {
    return undefined;
  }
}

// 状态 Tag 颜色（仅视觉区分，文案以后端 xxxText/字典为准）
function runStatusTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'FAILED':
    case 'CANCELLED':
      return 'danger';
    case 'RUNNING':
      return 'primary';
    default:
      return 'info';
  }
}

function resultTagType(resultType?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  switch (resultType) {
    case 'PASS':
    case 'OPPORTUNITY_PASSED':
      return 'success';
    case 'REJECT':
    case 'INVALIDATED':
      return 'danger';
    case 'DEFER':
    case 'EXPIRED':
      return 'warning';
    default:
      return 'info';
  }
}

onMounted(() => {
  getRunList();
});
</script>

<template>
  <div class="app-container">
    <!-- 上半：筛选运行（只增不改，可回放范围/时点/规则版本） -->
    <el-card shadow="never" class="block-card">
      <template #header>
        <div class="card-header">
          <span>筛选运行</span>
          <div>
            <el-form :inline="true" :model="runQuery" class="header-form">
              <el-form-item label="入口">
                <el-select v-model="runQuery.entryType" placeholder="全部" clearable style="width: 150px">
                  <el-option v-for="opt in entryTypeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
                </el-select>
              </el-form-item>
              <el-form-item label="状态">
                <el-select v-model="runQuery.status" placeholder="全部" clearable style="width: 130px">
                  <el-option v-for="opt in runStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
                </el-select>
              </el-form-item>
              <el-form-item>
                <el-button type="primary" @click="runQueryClick">查询</el-button>
                <el-button @click="runResetClick">重置</el-button>
                <el-button
                  v-hasPermi="['quant:research:candidate:list']"
                  type="success"
                  @click="mosVisible = true; handleRunMarginOfSafety()"
                >
                  安全边际初筛
                </el-button>
                <el-button
                  v-hasPermi="['quant:research:candidate:list']"
                  type="primary"
                  plain
                  @click="handleTriggerOpen"
                >
                  手动触发
                </el-button>
              </el-form-item>
            </el-form>
          </div>
        </div>
      </template>

      <el-table v-loading="runLoading" :data="runList" border highlight-current-row @row-click="handleRunSelect">
        <template #empty>
          <el-empty description="暂无筛选运行" />
        </template>
        <el-table-column prop="runCode" label="运行编码" min-width="160" />
        <el-table-column label="入口" width="120">
          <template #default="scope">{{ scope.row.entryTypeText || entryTypeLabel(scope.row.entryType) }}</template>
        </el-table-column>
        <el-table-column label="触发源" width="110">
          <template #default="scope">{{ scope.row.triggerSourceText || scope.row.triggerSource || '-' }}</template>
        </el-table-column>
        <el-table-column prop="asOfTime" label="数据时点" width="170" />
        <el-table-column label="规则/评分版本" width="130">
          <template #default="scope">{{ scope.row.ruleVersion || '-' }} / {{ scope.row.scoreVersion || '-' }}</template>
        </el-table-column>
        <el-table-column label="入选/淘汰/暂缓" width="130">
          <template #default="scope">
            {{ scope.row.candidateCount ?? 0 }} / {{ scope.row.rejectCount ?? 0 }} / {{ scope.row.deferCount ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="scope">
            <el-tag :type="runStatusTagType(scope.row.status)">
              {{ scope.row.statusText || scope.row.status || '-' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="起止时间" min-width="230">
          <template #default="scope">{{ scope.row.startedAt || '-' }} ~ {{ scope.row.finishedAt || '-' }}</template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-show="runTotal > 0"
        v-model:current-page="runQuery.pageNum"
        v-model:page-size="runQuery.pageSize"
        :total="runTotal"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="pagination"
        @size-change="runQueryClick"
        @current-change="getRunList"
      />
    </el-card>

    <!-- 下半：候选明细（点击上方运行行加载） -->
    <el-card shadow="never" class="block-card">
      <template #header>
        <div class="card-header">
          <span>
            候选明细
            <span v-if="currentRun" class="sub-text">
              （运行：{{ currentRun.runCode }} · 时点：{{ currentRun.asOfTime || '-' }}）
            </span>
          </span>
          <el-form :inline="true" class="header-form">
            <el-form-item label="结果类型">
              <el-select
                v-model="candidateQuery.resultType"
                placeholder="全部"
                clearable
                :disabled="!currentRun"
                style="width: 150px"
                @change="candidateQueryClick"
              >
                <el-option v-for="opt in resultTypeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </el-form-item>
          </el-form>
        </div>
      </template>

      <el-table v-loading="candidateLoading" :data="candidateList" border>
        <!-- 展开行：硬门禁逐项结果（JSON 解析失败降级原文） -->
        <el-table-column type="expand">
          <template #default="scope">
            <div class="expand-block">
              <div class="expand-title">硬门禁逐项结果</div>
              <el-table
                v-if="parseHardGates(scope.row.hardGateResults)"
                :data="parseHardGates(scope.row.hardGateResults)"
                border
                size="small"
              >
                <el-table-column prop="gate" label="门禁项" min-width="180" />
                <el-table-column label="是否通过" width="100">
                  <template #default="gateScope">
                    <el-tag size="small" :type="gateScope.row.passed ? 'success' : 'danger'">
                      {{ gateScope.row.passed ? '通过' : '未通过' }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="证据/原因" min-width="220">
                  <template #default="gateScope">
                    {{ gateScope.row.evidenceRef || gateScope.row.reason || '-' }}
                  </template>
                </el-table-column>
              </el-table>
              <pre v-else-if="scope.row.hardGateResults" class="raw-json">{{ scope.row.hardGateResults }}</pre>
              <span v-else class="sub-text">暂无门禁结果</span>
            </div>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :description="currentRun ? '该运行暂无候选记录' : '请先点击上方筛选运行行'" />
        </template>
        <el-table-column prop="rankWithinRun" label="排名" width="70">
          <template #default="scope">{{ scope.row.rankWithinRun ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="主体" min-width="150" show-overflow-tooltip>
          <template #default="scope">
            <div>{{ scope.row.subjectType || '-' }} #{{ scope.row.subjectRef ?? '-' }}</div>
            <div v-if="scope.row.instrumentId" class="sub-text">标的ID：{{ scope.row.instrumentId }}</div>
          </template>
        </el-table-column>
        <el-table-column label="阶段" width="130">
          <template #default="scope">{{ scope.row.stageText || stageLabel(scope.row.stage) }}</template>
        </el-table-column>
        <el-table-column label="结果类型" width="100">
          <template #default="scope">
            <el-tag :type="resultTagType(scope.row.resultType)">
              {{ scope.row.resultTypeText || resultTypeLabel(scope.row.resultType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="原因码" width="150" show-overflow-tooltip>
          <template #default="scope">
            {{ scope.row.reasonCodeText || (scope.row.reasonCode ? reasonCodeLabel(scope.row.reasonCode) : '-') }}
          </template>
        </el-table-column>
        <el-table-column label="研究分" width="110">
          <template #default="scope">
            <!-- 研究分四维合计满分 70，不得当总分展示 -->
            <el-tooltip content="研究分为四维合计，满分 70，不是综合总分" placement="top">
              <span v-if="scope.row.researchScore !== undefined && scope.row.researchScore !== null">
                {{ scope.row.researchScore }}
                <span class="sub-text">/70</span>
              </span>
              <span v-else>-</span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column prop="validUntil" label="有效期至" width="170" />
      </el-table>

      <el-pagination
        v-show="candidateTotal > 0"
        v-model:current-page="candidateQuery.pageNum"
        v-model:page-size="candidateQuery.pageSize"
        :total="candidateTotal"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="pagination"
        @size-change="candidateQueryClick"
        @current-change="getCandidateList"
      />
    </el-card>

    <!-- 手动触发筛选弹窗 -->
    <el-dialog v-model="triggerVisible" title="手动触发筛选" width="520px" append-to-body>
      <el-form :model="triggerForm" label-width="90px" @submit.prevent>
        <el-form-item label="候选入口" required>
          <el-select v-model="triggerForm.entryType" placeholder="选择候选入口" style="width: 100%">
            <el-option v-for="opt in triggerEntryTypeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="市场范围">
          <el-select
            v-model="scopeProductType"
            clearable
            placeholder="全部市场"
            style="width: 100%"
            @change="changeScopeMarket"
          >
            <el-option v-for="opt in marketOptions" :key="opt.value" :value="opt.value" :label="opt.label" />
          </el-select>
        </el-form-item>
        <el-form-item label="指定标的">
          <div style="width: 100%">
            <el-select
              v-model="scopeInstrumentIds"
              multiple
              filterable
              remote
              clearable
              collapse-tags
              collapse-tags-tooltip
              :remote-method="searchScopeInstruments"
              :loading="instrumentLoading"
              placeholder="按代码 / 名称搜索，不选则覆盖所选市场"
              style="width: 100%"
            >
              <el-option
                v-for="inst in instrumentOptions"
                :key="inst.id"
                :value="String(inst.id)"
                :label="`${inst.instrumentCode} ${inst.instrumentName || ''}`"
              />
            </el-select>
            <el-pagination
              v-if="instrumentTotal > instrumentPageSize"
              :current-page="instrumentPage"
              :page-size="instrumentPageSize"
              :total="instrumentTotal"
              layout="prev, pager, next"
              small
              @current-change="page => loadScopeInstruments(instrumentKeyword, page)"
            />
          </div>
        </el-form-item>
        <el-form-item label="触发源">
          <el-input model-value="手动触发（MANUAL）" disabled />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="triggerVisible = false">取消</el-button>
        <el-button type="primary" :loading="triggerLoading" @click="submitTrigger">触发</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="mosVisible" title="安全边际三段式初筛（定量 + 行业横向校验 → AI 定性调研）" width="min(960px, 95vw)" append-to-body>
      <el-form :inline="true" :model="mosParams" class="mb-3 query-form">
        <el-form-item label="PE分位上限(%)">
          <el-input-number v-model="mosParams.pePercentileMax" :min="1" :max="100" :step="5" style="width: 110px" />
        </el-form-item>
        <el-form-item label="最低股息率(%)">
          <el-input-number v-model="mosParams.dvRatioMin" :min="0" :max="20" :step="0.5" :precision="1" style="width: 110px" />
        </el-form-item>
        <el-form-item label="最少历史天数">
          <el-input-number v-model="mosParams.minHistoryDays" :min="1" :max="1000" style="width: 110px" />
        </el-form-item>
        <el-form-item label="同行业最少家数">
          <el-input-number v-model="mosParams.minIndustryPeers" :min="1" :max="50" style="width: 100px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="mosLoading" @click="handleRunMarginOfSafety">重新筛选</el-button>
        </el-form-item>
      </el-form>
      <div class="mos-summary-row">
        <el-alert
          type="info"
          :closable="false"
          :title="`基准交易日：${mosResult.tradeDate || '暂无快照'} ｜ 通过(PASS)：${mosResult.passCount} ｜ 淘汰(REJECT)：${mosResult.rejectCount} ｜ 待补证(DEFER)：${mosResult.deferCount}`"
          class="mos-summary-alert"
        />
        <el-tag class="mos-sel-count" :type="mosSelected.length >= MOS_MAX_SELECT ? 'warning' : 'info'" effect="dark">
          已选 {{ mosSelected.length }} / {{ MOS_MAX_SELECT }} 只
        </el-tag>
      </div>
      <el-table ref="mosTableRef" v-loading="mosLoading" :data="mosResult.items" border max-height="380" @selection-change="handleMosSelectionChange">
        <el-table-column type="selection" width="45" />
        <el-table-column prop="instrumentCode" label="代码" width="95" />
        <el-table-column prop="instrumentName" label="名称" width="110" />
        <el-table-column label="结论" width="85" align="center">
          <template #default="{ row }">
            <el-tag :type="resultTagType(row.resultType)" size="small">{{ row.resultType }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="currentPe" label="当前PE" width="85" />
        <el-table-column prop="pePercentile" label="PE分位(%)" width="95" />
        <el-table-column prop="currentDvRatio" label="股息率(%)" width="95" />
        <el-table-column prop="primaryIndustryName" label="主行业" width="100" />
        <el-table-column prop="industryMedianPe" label="行业中位PE" width="100" />
        <el-table-column prop="reason" label="判定说明" min-width="200" show-overflow-tooltip />
      </el-table>
      <template #footer>
        <el-button @click="mosVisible = false">关闭</el-button>
        <el-button type="primary" @click="sendSelectedToSeminar">勾选标的（最多 25 只）→ 一键送入 AI 财报定性调研</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
/* 安全边际弹窗：统计栏 + 实时勾选计数 */
.mos-summary-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.mos-summary-alert {
  flex: 1;
  min-width: 0;
}

.mos-sel-count {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
}

.block-card {
  margin-bottom: 14px;
}
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-weight: 600;
}
.header-form {
  margin-bottom: -18px;
}
.header-form :deep(.el-form-item) {
  margin-bottom: 18px;
}
.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
.sub-text {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 400;
}
.expand-block {
  padding: 8px 16px;
}
.expand-title {
  font-weight: 600;
  margin-bottom: 8px;
}
.raw-json {
  margin: 0;
  padding: 8px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
