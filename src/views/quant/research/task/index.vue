<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import type { InstrumentVO } from '@/api/quant/instrument/types';
import type {
  ResearchMaterialVO,
  ResearchTaskForm,
  ResearchTaskQuery,
  ResearchTaskVO,
  TaskTimelineVO
} from '@/api/quant/research/types';
import { listInstrument } from '@/api/quant/instrument';
import {
  cancelResearchTask,
  createResearchTask,
  getTaskTimeline,
  listResearchMaterial,
  listResearchTask,
  retryResearchTask
} from '@/api/quant/research';
import { useDict } from '@/composables/useDict';

const route = useRoute();

// 枚举下拉统一走后端字典接口（事实源在后端，禁止前端硬编码）
const { options: taskStatusOptions } = useDict('ResearchTaskStatus');
const { options: taskTypeOptions, labelOf: taskTypeLabel } = useDict('ResearchTaskType');
// 新闻只查询；候选筛选走专用入口，不允许从研究任务创建。
const disabledTaskTypes = new Set([
  'NEWS_ANALYSIS',
  'EVENT_FACT_EXTRACTION',
  'EVENT_IMPACT_ANALYSIS',
  'NEWS_BRIEF_GENERATION',
  'CANDIDATE_SCREENING'
]);
const creatableTaskTypeOptions = computed(() => taskTypeOptions.value.filter(opt => !disabledTaskTypes.has(opt.value)));
const { options: periodOptions, labelOf: periodLabel } = useDict('ResearchPeriod');
const { options: entryTypeOptions, labelOf: entryTypeLabel } = useDict('CandidateEntryType');
const creatableEntryTypeOptions = computed(() => entryTypeOptions.value.filter(opt => opt.value !== 'EVENT_NEWS'));
const { labelOf: taskRunStatusLabel } = useDict('TaskRunStatus');
const { labelOf: invocationStatusLabel } = useDict('InvocationStatus');
const { labelOf: agentRunStatusLabel } = useDict('AgentRunStatus');
const { labelOf: researchModeLabel } = useDict('AgentResearchMode');
// 通知渠道：字典缺失时回退为设计文档约定的两渠道（quant_notify_channel：SSE 站内 / EMAIL 邮件）
const { options: notifyChannelDict } = useDict('NotifyChannel');
const notifyChannelOptions = computed<{ value: string; label: string }[]>(() =>
  notifyChannelDict.value.length > 0
    ? notifyChannelDict.value
    : [
        { value: 'SSE', label: '站内消息' },
        { value: 'EMAIL', label: '邮件' }
      ]
);

// 标的下拉选项（避免手填数字 ID）
const instrumentOptions = ref<InstrumentVO[]>([]);
async function loadInstrumentOptions() {
  try {
    const res = await listInstrument({ pageNum: 1, pageSize: 500 });
    instrumentOptions.value = res.data?.rows ?? [];
  } catch {
    instrumentOptions.value = [];
  }
}

// ---- 列表查询 ----
const loading = ref(false);
const total = ref(0);
const list = ref<ResearchTaskVO[]>([]);
const query = reactive<ResearchTaskQuery>({
  pageNum: 1,
  pageSize: 10,
  status: '',
  taskType: '',
  researchPeriod: '',
  entryType: ''
});

async function getList() {
  loading.value = true;
  try {
    const res = await listResearchTask(query);
    list.value = res.data?.rows ?? [];
    total.value = res.data?.total ?? 0;
  } finally {
    loading.value = false;
  }
}

function queryClick() {
  query.pageNum = 1;
  getList();
}

function resetClick() {
  query.status = '';
  query.taskType = '';
  query.researchPeriod = '';
  query.entryType = '';
  queryClick();
}

// ---- 新建向导（核心输入≤3项 + 高级选项折叠） ----
const createVisible = ref(false);
const createSubmitting = ref(false);
const advancedActive = ref<string[]>([]);
const form = reactive<
  ResearchTaskForm & { subjectRefList: string[]; materialIdList: string[]; notifyChannelList: string[] }
>({
  taskType: 'STOCK_FUNDAMENTAL_RESEARCH',
  researchQuestion: '',
  researchPeriod: '',
  entryType: '',
  notifyChannels: '',
  subjectRefList: [],
  materialIdList: [],
  notifyChannelList: []
});

// 材料和标的共同组成「研究对象」，不增加核心输入项。
const materialOptions = ref<ResearchMaterialVO[]>([]);
const materialLoading = ref(false);
const materialKeyword = ref('');
const materialPage = ref(1);
const materialTotal = ref(0);
const materialPageSize = 20;
let materialRequest = 0;
async function loadMaterialOptions(keyword = materialKeyword.value, page = materialPage.value) {
  materialKeyword.value = keyword;
  materialPage.value = page;
  const requestId = ++materialRequest;
  materialLoading.value = true;
  try {
    const res = await listResearchMaterial({
      pageNum: page,
      pageSize: materialPageSize,
      keyword: keyword || undefined
    });
    if (requestId !== materialRequest) return;
    const retained = materialOptions.value.filter(m => form.materialIdList.includes(String(m.pkId)));
    materialOptions.value = [
      ...new Map([...retained, ...(res.data?.rows ?? [])].map(m => [String(m.pkId), m])).values()
    ];
    materialTotal.value = res.data?.total ?? 0;
  } finally {
    if (requestId === materialRequest) materialLoading.value = false;
  }
}

function searchMaterials(keyword: string) {
  loadMaterialOptions(keyword, 1);
}

function resetForm() {
  Object.assign(form, {
    taskType: 'STOCK_FUNDAMENTAL_RESEARCH',
    researchQuestion: '',
    researchPeriod: '',
    entryType: '',
    notifyChannels: '',
    subjectRefList: [],
    materialIdList: [],
    notifyChannelList: []
  });
  advancedActive.value = [];
  loadMaterialOptions('', 1);
}

function handleAdd() {
  resetForm();
  createVisible.value = true;
}

// 研究问题必填校验（核心输入最小化，其余字段系统自动补齐）
async function submitForm() {
  if (createSubmitting.value) return;
  if (!form.taskType || disabledTaskTypes.has(form.taskType) || form.entryType === 'EVENT_NEWS') {
    ElMessage.warning('请选择支持的研究类型，新闻仅支持查询');
    return;
  }
  if (!form.subjectRefList.length && !form.materialIdList.length) {
    ElMessage.warning('请选择研究标的或材料');
    return;
  }
  if (!form.researchQuestion?.trim()) {
    ElMessage.warning('请填写研究问题');
    return;
  }
  if (!form.researchPeriod) {
    ElMessage.warning('请选择研究周期');
    return;
  }
  form.notifyChannels = form.notifyChannelList.join(',');
  createSubmitting.value = true;
  try {
    await createResearchTask({
      taskType: form.taskType,
      researchQuestion: form.researchQuestion.trim(),
      researchPeriod: form.researchPeriod,
      entryType: form.entryType || undefined,
      instrumentRefs: form.subjectRefList.join(',') || undefined,
      materialIds: form.materialIdList.join(',') || undefined,
      notifyChannels: form.notifyChannels || undefined
    });
    createVisible.value = false;
    getList();
    ElMessage.success('任务已创建，系统将检查输入并自动处理，请查看任务状态');
  } finally {
    createSubmitting.value = false;
  }
}

// ---- 详情抽屉（基本信息 + 时间线） ----
const detailVisible = ref(false);
const detailLoading = ref(false);
const timeline = ref<TaskTimelineVO>();

async function handleDetail(row: Partial<ResearchTaskVO>) {
  detailVisible.value = true;
  detailLoading.value = true;
  timeline.value = undefined;
  try {
    const res = await getTaskTimeline(row.pkId!);
    timeline.value = res.data ?? undefined;
  } finally {
    detailLoading.value = false;
  }
}

// ---- 操作：重试 / 取消 ----
async function handleRetry(row: Partial<ResearchTaskVO>) {
  try {
    await ElMessageBox.confirm(`确认重试任务「${row.taskCode}」吗？将新建一次执行记录，不覆盖历史。`, '提示', {
      type: 'warning'
    });
  } catch {
    return;
  }
  try {
    await retryResearchTask(row.pkId!);
    ElMessage.success('已发起重试');
    getList();
  } catch {
    // 错误提示由请求拦截器统一处理
  }
}

async function handleCancel(row: Partial<ResearchTaskVO>) {
  let reason: string;
  try {
    const result = await ElMessageBox.prompt(`取消任务「${row.taskCode}」`, '请填写取消理由（必填，留痕审计）', {
      inputType: 'textarea',
      inputPlaceholder: '取消理由',
      inputValidator: (v: string) => (v && v.trim() ? true : '取消理由不能为空')
    });
    reason = (result.value ?? '').trim();
  } catch {
    return;
  }
  try {
    await cancelResearchTask(row.pkId!, { reason });
    ElMessage.success('已取消');
    getList();
  } catch {
    // 错误提示由请求拦截器统一处理
  }
}

// ---- 展示辅助 ----
// 耗时格式化（毫秒 → 可读文本）
function formatDuration(ms?: number | string): string {
  if (ms === undefined || ms === null || ms === '') return '-';
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return String(ms);
  if (n < 1000) return `${n}ms`;
  if (n < 60000) return `${(n / 1000).toFixed(1)}s`;
  const m = Math.floor(n / 60000);
  const s = Math.round((n % 60000) / 1000);
  return `${m}分${s}秒`;
}

// 状态 Tag 颜色（仅视觉区分，文案以后端 statusText/字典为准）
function statusTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  switch (status) {
    case 'SUCCEEDED':
    case 'COMPLETED':
      return 'success';
    case 'FAILED':
    case 'TIMEOUT':
    case 'CANCELLED':
      return 'danger';
    case 'RUNNING':
    case 'STREAMING':
      return 'primary';
    case 'QUEUED':
    case 'PENDING_REVIEW':
    case 'PARTIAL':
      return 'warning';
    default:
      return 'info';
  }
}

onMounted(() => {
  loadInstrumentOptions();
  getList();
  // 支持从研究问答页「从答案发起研究任务」跳转并预填研究问题
  const presetQuestion = route.query.question;
  if (typeof presetQuestion === 'string' && presetQuestion.trim()) {
    resetForm();
    form.researchQuestion = presetQuestion.trim();
    createVisible.value = true;
  }
});
</script>

<template>
  <div class="app-container">
    <el-form :inline="true" :model="query" class="search-form">
      <el-form-item label="状态">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 140px">
          <el-option v-for="opt in taskStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="任务类型">
        <el-select v-model="query.taskType" placeholder="全部" clearable style="width: 150px">
          <el-option v-for="opt in taskTypeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="研究周期">
        <el-select v-model="query.researchPeriod" placeholder="全部" clearable style="width: 130px">
          <el-option v-for="opt in periodOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="入口">
        <el-select v-model="query.entryType" placeholder="全部" clearable style="width: 150px">
          <el-option v-for="opt in entryTypeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="queryClick">查询</el-button>
        <el-button @click="resetClick">重置</el-button>
        <el-button v-hasPermi="['quant:research:task:create']" type="primary" @click="handleAdd">新建任务</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="list" border>
      <template #empty>
        <el-empty description="暂无研究任务" />
      </template>
      <el-table-column prop="taskCode" label="任务编码" min-width="160" />
      <el-table-column label="类型" width="110">
        <template #default="scope">{{ scope.row.taskTypeText || taskTypeLabel(scope.row.taskType) }}</template>
      </el-table-column>
      <el-table-column prop="researchQuestion" label="研究问题" min-width="200" show-overflow-tooltip />
      <el-table-column label="周期" width="80">
        <template #default="scope">
          {{ scope.row.researchPeriodText || periodLabel(scope.row.researchPeriod) }}
        </template>
      </el-table-column>
      <el-table-column label="入口" width="110">
        <template #default="scope">
          {{ scope.row.entryTypeText || entryTypeLabel(scope.row.entryType) || '-' }}
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100">
        <template #default="scope">
          <el-tag :type="statusTagType(scope.row.status)">{{ scope.row.statusText || scope.row.status || '-' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="重试" width="70">
        <template #default="scope">{{ scope.row.retryCount ?? 0 }}/{{ scope.row.maxRetry ?? '-' }}</template>
      </el-table-column>
      <el-table-column prop="createTime" label="创建时间" width="170" />
      <el-table-column label="操作" width="230" fixed="right">
        <template #default="scope">
          <el-button link type="primary" @click="handleDetail(scope.row)">详情</el-button>
          <el-button v-hasPermi="['quant:research:task:retry']" link type="warning" @click="handleRetry(scope.row)">
            重试
          </el-button>
          <el-button v-hasPermi="['quant:research:task:cancel']" link type="danger" @click="handleCancel(scope.row)">
            取消
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-show="total > 0"
      v-model:current-page="query.pageNum"
      v-model:page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next, jumper"
      class="pagination"
      @size-change="queryClick"
      @current-change="getList"
    />

    <!-- 新建任务向导（核心输入≤3项，专业字段默认折叠——渐进披露） -->
    <el-dialog v-model="createVisible" title="新建研究任务" width="600px" append-to-body>
      <el-form :model="form" label-width="90px" @submit.prevent>
        <el-form-item label="研究对象" required>
          <div style="width: 100%">
            <el-select
              v-model="form.subjectRefList"
              multiple
              filterable
              clearable
              collapse-tags
              collapse-tags-tooltip
              placeholder="选择标的/合约（可多选，可不选）"
              style="width: 100%"
            >
              <el-option
                v-for="inst in instrumentOptions"
                :key="inst.id"
                :label="`${inst.instrumentCode} ${inst.instrumentName || ''}`"
                :value="String(inst.id)"
              />
            </el-select>
            <el-select
              v-model="form.materialIdList"
              multiple
              filterable
              remote
              clearable
              collapse-tags
              collapse-tags-tooltip
              :remote-method="searchMaterials"
              :loading="materialLoading"
              placeholder="关联材料（可按关键词查询并多选）"
              style="width: 100%; margin-top: 8px"
            >
              <el-option
                v-for="material in materialOptions"
                :key="material.pkId"
                :value="String(material.pkId)"
                :label="`${material.sourceName || material.sourceCode || '材料'} · ${material.snapshotId || material.pkId} · ${material.publishedAt || '时间未知'}`"
              />
            </el-select>
            <el-pagination
              v-if="materialTotal > materialPageSize"
              :current-page="materialPage"
              :page-size="materialPageSize"
              :total="materialTotal"
              layout="prev, pager, next"
              small
              @current-change="page => loadMaterialOptions(materialKeyword, page)"
            />
          </div>
        </el-form-item>
        <el-form-item label="研究问题" required>
          <el-input
            v-model="form.researchQuestion"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="用自然语言描述你想研究的问题，例如：XX 公告增资对股价中期影响？"
          />
        </el-form-item>
        <el-form-item label="研究周期" required>
          <el-radio-group v-model="form.researchPeriod">
            <el-radio-button v-for="opt in periodOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>

        <!-- 高级选项（默认折叠，系统自动补齐来源/时间/快照/模板） -->
        <el-collapse v-model="advancedActive" class="advanced-collapse">
          <el-collapse-item title="更多选项（研究类型 / 入口 / 通知渠道）" name="advanced">
            <el-form-item label="任务类型">
              <el-select v-model="form.taskType" style="width: 100%">
                <el-option
                  v-for="opt in creatableTaskTypeOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="候选入口">
              <el-select v-model="form.entryType" placeholder="默认由系统判定" clearable style="width: 100%">
                <el-option
                  v-for="opt in creatableEntryTypeOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="通知渠道">
              <el-checkbox-group v-model="form.notifyChannelList">
                <el-checkbox v-for="opt in notifyChannelOptions" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </el-checkbox>
              </el-checkbox-group>
            </el-form-item>
          </el-collapse-item>
        </el-collapse>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="createSubmitting" @click="submitForm">创建任务</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉：基本信息 + 时间线 -->
    <el-drawer v-model="detailVisible" title="任务详情" size="640px">
      <div v-loading="detailLoading">
        <template v-if="timeline?.task">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="任务编码">{{ timeline.task.taskCode || '-' }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="statusTagType(timeline.task.status)" size="small">
                {{ timeline.task.statusText || timeline.task.status || '-' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="任务类型">{{ taskTypeLabel(timeline.task.taskType) }}</el-descriptions-item>
            <el-descriptions-item label="执行路由">{{ timeline.task.executionRoute || '-' }}</el-descriptions-item>
            <el-descriptions-item label="研究问题" :span="2">
              {{ timeline.task.researchQuestion || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="研究周期">
              {{ timeline.task.researchPeriodText || periodLabel(timeline.task.researchPeriod) || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="候选入口">
              {{ timeline.task.entryTypeText || entryTypeLabel(timeline.task.entryType) || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="标的引用" :span="2">
              {{ timeline.task.subjectRefs || timeline.task.instrumentRefs || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="数据时点">{{ timeline.task.asOfTime || '-' }}</el-descriptions-item>
            <el-descriptions-item label="优先级">{{ timeline.task.priority ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="排队时间">{{ timeline.task.queuedAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="开始时间">{{ timeline.task.startedAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="结束时间">{{ timeline.task.finishedAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="重试次数">
              {{ timeline.task.retryCount ?? 0 }}/{{ timeline.task.maxRetry ?? '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="通知渠道">{{ timeline.task.notifyChannels || '-' }}</el-descriptions-item>
            <el-descriptions-item label="通知状态">{{ timeline.task.notifyStatus || '-' }}</el-descriptions-item>
            <el-descriptions-item label="取消理由" :span="2">
              {{ timeline.task.cancelReason || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="错误码">{{ timeline.task.errorCode || '-' }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ timeline.task.createTime || '-' }}</el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">{{ timeline.task.remark || '-' }}</el-descriptions-item>
          </el-descriptions>

          <el-divider content-position="left">执行时间线</el-divider>
          <el-timeline v-if="(timeline.runs?.length ?? 0) > 0 || timeline.invocation || timeline.agentRun">
            <!-- 任务执行/重试记录（每次执行一个节点，重试不覆盖历史） -->
            <el-timeline-item
              v-for="run in timeline.runs ?? []"
              :key="'run-' + run.pkId"
              :timestamp="run.startedAt || run.finishedAt || ''"
              :type="
                statusTagType(run.status) === 'danger'
                  ? 'danger'
                  : statusTagType(run.status) === 'success'
                    ? 'success'
                    : 'primary'
              "
              placement="top"
            >
              <div class="tl-title">
                第 {{ run.runNo ?? '-' }} 次执行
                <el-tag size="small" :type="statusTagType(run.status)">
                  {{ run.statusText || taskRunStatusLabel(run.status) }}
                </el-tag>
              </div>
              <div class="tl-line">
                路由：{{ run.executionRoute || '-' }} · 耗时：{{ formatDuration(run.durationMs) }}
              </div>
              <div v-if="run.runId" class="tl-line">RunID：{{ run.runId }}</div>
              <div v-if="run.errorCode || run.errorMessage" class="tl-error">
                失败原因：{{ run.errorCode ? `[${run.errorCode}] ` : ''
                }}{{ run.errorMessage || '执行失败，可尝试重试' }}
              </div>
            </el-timeline-item>

            <!-- Dify 调用留痕 -->
            <el-timeline-item
              v-if="timeline.invocation"
              :key="'inv-' + timeline.invocation.pkId"
              :timestamp="timeline.invocation.startedAt || ''"
              type="warning"
              placement="top"
            >
              <div class="tl-title">
                Dify 调用
                <el-tag size="small" :type="statusTagType(timeline.invocation.status)">
                  {{ timeline.invocation.statusText || invocationStatusLabel(timeline.invocation.status) }}
                </el-tag>
              </div>
              <div class="tl-line">
                Workflow：{{ timeline.invocation.workflowName || '-' }}
                <template v-if="timeline.invocation.workflowVersion">
                  （{{ timeline.invocation.workflowVersion }}）
                </template>
              </div>
              <div class="tl-line">
                Token：{{ timeline.invocation.tokensUsed ?? '-' }} · 耗时：{{
                  formatDuration(timeline.invocation.durationMs)
                }}
                · SSE事件：{{ timeline.invocation.sseEventCount ?? '-' }}
              </div>
              <div v-if="timeline.invocation.errorCode" class="tl-error">
                错误码：{{ timeline.invocation.errorCode }}
              </div>
            </el-timeline-item>

            <!-- 智能体运行（TradingAgents 路径） -->
            <el-timeline-item
              v-if="timeline.agentRun"
              :key="'agent-' + timeline.agentRun.pkId"
              :timestamp="timeline.agentRun.submittedAt || timeline.agentRun.startedAt || ''"
              type="primary"
              placement="top"
            >
              <div class="tl-title">
                智能体分析
                <el-tag size="small" :type="statusTagType(timeline.agentRun.status)">
                  {{ timeline.agentRun.statusText || agentRunStatusLabel(timeline.agentRun.status) }}
                </el-tag>
              </div>
              <div class="tl-line">
                辩论模式：{{
                  timeline.agentRun.researchModeText || researchModeLabel(timeline.agentRun.researchMode)
                }}
                · 轮次：{{ timeline.agentRun.actualRounds ?? '-' }}/{{ timeline.agentRun.maxRounds ?? '-' }}
              </div>
              <div v-if="timeline.agentRun.rolesMissing" class="tl-error">
                缺失角色（PARTIAL）：{{ timeline.agentRun.rolesMissing }}
              </div>
            </el-timeline-item>
          </el-timeline>
          <el-empty v-else description="暂无执行记录" :image-size="60" />
        </template>
        <el-empty v-else-if="!detailLoading" description="未查询到任务信息" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.search-form {
  margin-bottom: 10px;
}
.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
.advanced-collapse {
  margin-top: 4px;
  border-top: none;
}
.tl-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  margin-bottom: 4px;
}
.tl-line {
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.7;
}
.tl-error {
  color: var(--el-color-danger);
  font-size: 13px;
  line-height: 1.7;
}
</style>
