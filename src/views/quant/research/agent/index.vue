<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, onMounted, reactive, ref } from 'vue';
import type { InstrumentVO } from '@/api/quant/instrument/types';
import type {
  AgentDebateMessageVO,
  AgentRunDetailVO,
  AgentRunQuery,
  AgentRunVO,
  AgentTaskSubmitForm,
  TaskTimelineVO
} from '@/api/quant/research/types';
import { listInstrument } from '@/api/quant/instrument';
import {
  cancelAgentRun,
  getAgentRunDetail,
  getTaskTimeline,
  listAgentRun,
  submitAgentTask
} from '@/api/quant/research';
import { useDict } from '@/composables/useDict';

// 枚举下拉统一走后端字典接口（事实源在后端，禁止前端硬编码）
const { options: agentStatusOptions, labelOf: agentStatusLabel } = useDict('AgentRunStatus');
const { options: researchModeOptions, labelOf: researchModeLabel } = useDict('AgentResearchMode');
const { options: periodOptions } = useDict('ResearchPeriod');
const { labelOf: roleCodeLabel } = useDict('AgentRoleCode');
const { labelOf: stanceLabel } = useDict('AgentStance');
const { labelOf: notifyStatusLabel } = useDict('NotifySendStatus');
const { labelOf: taskRunStatusLabel } = useDict('TaskRunStatus');
const { labelOf: invocationStatusLabel } = useDict('InvocationStatus');
const { labelOf: taskStatusLabel } = useDict('ResearchTaskStatus');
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

// ---- 提交表单（引导式：核心输入≤3项，专业字段默认折叠） ----
const formVisible = ref(false);
const submitLoading = ref(false);
const advancedActive = ref<string[]>([]);
const form = reactive<AgentTaskSubmitForm & { subjectRefList: (number | string)[]; notifyChannelList: string[] }>({
  researchQuestion: '',
  researchPeriod: '',
  researchMode: '',
  subjectRefs: '',
  notifyChannels: '',
  subjectRefList: [],
  notifyChannelList: []
});

function handleOpenForm() {
  Object.assign(form, {
    researchQuestion: '',
    researchPeriod: '',
    researchMode: '',
    subjectRefs: '',
    notifyChannels: '',
    subjectRefList: [],
    notifyChannelList: []
  });
  advancedActive.value = [];
  formVisible.value = true;
}

async function handleSubmitForm() {
  if (!form.researchQuestion?.trim()) {
    ElMessage.warning('请填写研究问题');
    return;
  }
  if (!form.researchPeriod) {
    ElMessage.warning('请选择研究周期');
    return;
  }
  if (!form.researchMode) {
    ElMessage.warning('请选择辩论模式（高级选项中）');
    advancedActive.value = ['advanced'];
    return;
  }
  submitLoading.value = true;
  try {
    await submitAgentTask({
      researchQuestion: form.researchQuestion.trim(),
      researchPeriod: form.researchPeriod,
      researchMode: form.researchMode,
      subjectRefs: form.subjectRefList.join(',') || undefined,
      notifyChannels: form.notifyChannelList.join(',') || undefined
    });
    ElMessage.success('已提交智能体分析，可在下方列表跟进进度');
    formVisible.value = false;
    queryClick();
  } finally {
    submitLoading.value = false;
  }
}

// ---- 历史列表 ----
const loading = ref(false);
const total = ref(0);
const list = ref<AgentRunVO[]>([]);
const query = reactive<AgentRunQuery>({
  pageNum: 1,
  pageSize: 10,
  status: '',
  researchMode: ''
});

async function getList() {
  loading.value = true;
  try {
    const res = await listAgentRun(query);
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
  query.researchMode = '';
  queryClick();
}

// ---- 详情抽屉（4 Tab） ----
const detailVisible = ref(false);
const detailLoading = ref(false);
const activeTab = ref('timeline');
const detail = ref<AgentRunDetailVO>();
const timeline = ref<TaskTimelineVO>();
// 辩论发言引用展开状态（key = 消息 pkId）
const citationExpanded = ref<Record<string, boolean>>({});

async function handleDetail(pkId: number | string) {
  detailVisible.value = true;
  detailLoading.value = true;
  activeTab.value = 'timeline';
  detail.value = undefined;
  timeline.value = undefined;
  citationExpanded.value = {};
  try {
    const res = await getAgentRunDetail(pkId);
    detail.value = res.data ?? undefined;
    // Tab1 时间线：agent 详情 + 关联研究任务 timeline 接口
    const taskId = detail.value?.run?.researchTaskId;
    if (taskId !== undefined && taskId !== null) {
      try {
        const tl = await getTaskTimeline(taskId);
        timeline.value = tl.data ?? undefined;
      } catch {
        timeline.value = undefined;
      }
    }
  } finally {
    detailLoading.value = false;
  }
}

// Tab2：辩论发言按轮次分组（同轮内按 createOrder 排序，保留多空分歧原文）
const debateRounds = computed<{ roundNo: number; messages: AgentDebateMessageVO[] }[]>(() => {
  const messages = detail.value?.messages ?? [];
  const grouped = new Map<number, AgentDebateMessageVO[]>();
  for (const msg of messages) {
    const round = msg.roundNo ?? 0;
    if (!grouped.has(round)) grouped.set(round, []);
    grouped.get(round)!.push(msg);
  }
  return Array.from(grouped.entries())
    .toSorted((a, b) => a[0] - b[0])
    .map(([roundNo, msgs]) => ({
      roundNo,
      messages: msgs.toSorted((a, b) => (a.createOrder ?? 0) - (b.createOrder ?? 0))
    }));
});

// Tab3：执行结果 JSON 美化（已知键映射中文标签，未知键原样展示）
const RESULT_KEY_LABELS: Record<string, string> = {
  consensus: '共识',
  agreements: '共识',
  disputes: '争议',
  disagreements: '争议',
  unknownItems: '未知项',
  unknowns: '未知项',
  strongestCounter: '最强反方',
  strongestOpposition: '最强反方',
  falsificationConditions: '证伪条件',
  falsification: '证伪条件'
};

// 解析失败返回 undefined，模板降级为 pre 原文
const resultSummaryParsed = computed<Record<string, unknown> | undefined>(() => {
  const raw = detail.value?.run?.resultSummary;
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
});

const resultSummaryPretty = computed<string>(() => {
  const raw = detail.value?.run?.resultSummary ?? '';
  if (resultSummaryParsed.value) {
    try {
      return JSON.stringify(resultSummaryParsed.value, null, 2);
    } catch {
      return raw;
    }
  }
  return raw;
});

function resultKeyLabel(key: string): string {
  return RESULT_KEY_LABELS[key] ?? key;
}

// 结果值渲染：字符串直接展示，数组逐项，其余 JSON 美化
function resultValueText(value: unknown): string {
  if (value === undefined || value === null) return '-';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(v => (typeof v === 'string' ? v : JSON.stringify(v))).join('\n');
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

// citations / modelMetadata JSON 美化（解析失败降级原文）
function prettyJsonOrRaw(raw?: string): string {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function toggleCitation(pkId: number | string) {
  const key = String(pkId);
  citationExpanded.value = { ...citationExpanded.value, [key]: !citationExpanded.value[key] };
}

// ---- 取消运行 ----
async function handleCancel(pkId: number | string) {
  try {
    await ElMessageBox.confirm('确认取消该智能体分析吗？取消后不可恢复，已产生的角色发言会保留留痕。', '提示', {
      type: 'warning'
    });
  } catch {
    return;
  }
  try {
    await cancelAgentRun(pkId);
    ElMessage.success('已取消');
    getList();
    if (detailVisible.value && detail.value?.run?.pkId === pkId) {
      handleDetail(pkId);
    }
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

// 执行时间区间（startedAt~finishedAt）
function formatRunWindow(startedAt?: string, finishedAt?: string): string {
  if (!startedAt && !finishedAt) return '-';
  return `${startedAt ?? '?'} ~ ${finishedAt ?? '进行中'}`;
}

// 状态 Tag 颜色（仅视觉区分，文案以后端 statusText/字典为准）
function statusTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  switch (status) {
    case 'SUCCEEDED':
    case 'COMPLETED':
    case 'FINISHED':
    case 'SENT':
      return 'success';
    case 'FAILED':
    case 'TIMEOUT':
    case 'CANCELLED':
    case 'ERROR':
      return 'danger';
    case 'RUNNING':
    case 'STREAMING':
      return 'primary';
    case 'QUEUED':
    case 'PARTIAL':
    case 'PENDING':
    case 'INITIATED':
      return 'warning';
    default:
      return 'info';
  }
}

// 立场 Tag 颜色（红涨绿跌习惯：多头红 / 空头绿 / 中性灰）
function stanceTagType(stance?: string): 'danger' | 'success' | 'info' {
  if (stance === 'BULLISH') return 'danger';
  if (stance === 'BEARISH') return 'success';
  return 'info';
}

onMounted(() => {
  loadInstrumentOptions();
  getList();
});
</script>

<template>
  <div class="app-container">
    <el-form :inline="true" :model="query" class="search-form">
      <el-form-item label="状态">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 140px">
          <el-option v-for="opt in agentStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="辩论模式">
        <el-select v-model="query.researchMode" placeholder="全部" clearable style="width: 150px">
          <el-option v-for="opt in researchModeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="queryClick">查询</el-button>
        <el-button @click="resetClick">重置</el-button>
        <el-button v-hasPermi="['quant:research:agent:create']" type="primary" @click="handleOpenForm">
          发起智能体分析
        </el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="list" border>
      <template #empty>
        <el-empty description="暂无智能体分析记录" />
      </template>
      <el-table-column prop="submittedAt" label="提交时刻" width="170" />
      <el-table-column label="类型" width="110">
        <template #default="scope">
          {{ scope.row.researchModeText || researchModeLabel(scope.row.researchMode) }}
        </template>
      </el-table-column>
      <el-table-column label="对象/任务" min-width="150" show-overflow-tooltip>
        <template #default="scope">
          <div>{{ scope.row.agentRunId || '-' }}</div>
          <div class="sub-text">任务ID：{{ scope.row.researchTaskId ?? '-' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="100">
        <template #default="scope">
          <el-tag :type="statusTagType(scope.row.status)">
            {{ scope.row.statusText || agentStatusLabel(scope.row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="执行时间" min-width="240">
        <template #default="scope">
          <div>{{ formatRunWindow(scope.row.startedAt, scope.row.finishedAt) }}</div>
          <div class="sub-text">耗时：{{ formatDuration(scope.row.durationMs) }}</div>
        </template>
      </el-table-column>
      <el-table-column prop="tokensUsed" label="Token" width="90">
        <template #default="scope">{{ scope.row.tokensUsed ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="角色完成度" width="140">
        <template #default="scope">
          <span>
            {{ scope.row.rolesCompleted?.split(',').filter(Boolean).length ?? 0 }}/{{
              scope.row.rolesExpected?.split(',').filter(Boolean).length ?? 0
            }}
          </span>
          <!-- PARTIAL 醒目警示：缺失角色不得冒充完整辩论 -->
          <el-tooltip v-if="scope.row.rolesMissing" :content="`缺失角色：${scope.row.rolesMissing}`" placement="top">
            <el-tag type="warning" size="small" class="partial-tag">PARTIAL</el-tag>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column prop="resultSummary" label="结果摘要" min-width="180" show-overflow-tooltip>
        <template #default="scope">{{ scope.row.resultSummary || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="120" fixed="right">
        <template #default="scope">
          <el-button link type="primary" @click="handleDetail(scope.row.pkId)">详情</el-button>
          <el-button
            v-hasPermi="['quant:research:agent:cancel']"
            link
            type="danger"
            @click="handleCancel(scope.row.pkId)"
          >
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

    <!-- 提交表单（引导式：核心输入≤3项 + 高级折叠） -->
    <el-dialog v-model="formVisible" title="发起智能体分析（TradingAgents 多角色辩论）" width="620px" append-to-body>
      <el-form :model="form" label-width="90px" @submit.prevent>
        <el-form-item label="分析对象">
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
              :value="inst.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="研究问题" required>
          <el-input
            v-model="form.researchQuestion"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="用自然语言描述研究问题，多智能体将围绕该问题展开辩论"
          />
        </el-form-item>
        <el-form-item label="研究周期" required>
          <el-radio-group v-model="form.researchPeriod">
            <el-radio-button v-for="opt in periodOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>

        <!-- 高级选项（默认折叠——渐进披露） -->
        <el-collapse v-model="advancedActive" class="advanced-collapse">
          <el-collapse-item title="高级选项（辩论模式 / 通知渠道）" name="advanced">
            <el-form-item label="辩论模式" required>
              <el-select v-model="form.researchMode" placeholder="选择辩论模式" style="width: 100%">
                <el-option v-for="opt in researchModeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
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
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitLoading" @click="handleSubmitForm">提交分析</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉：4 Tab -->
    <el-drawer v-model="detailVisible" title="智能体分析详情" size="760px">
      <div v-loading="detailLoading" class="detail-body">
        <template v-if="detail?.run">
          <div class="detail-header">
            <el-tag :type="statusTagType(detail.run.status)">
              {{ detail.run.statusText || agentStatusLabel(detail.run.status) }}
            </el-tag>
            <span class="detail-header-text">
              {{ detail.taskCode || `任务ID：${detail.run.researchTaskId ?? '-'}` }}
            </span>
            <el-tag v-if="detail.taskStatus" size="small" type="info">
              任务状态：{{ taskStatusLabel(detail.taskStatus) }}
            </el-tag>
            <span class="detail-header-actions">
              <el-button
                v-hasPermi="['quant:research:agent:cancel']"
                size="small"
                type="danger"
                plain
                @click="handleCancel(detail.run.pkId)"
              >
                取消运行
              </el-button>
            </span>
          </div>

          <el-tabs v-model="activeTab">
            <!-- Tab1 时间线 -->
            <el-tab-pane label="时间线" name="timeline">
              <el-descriptions :column="2" border size="small">
                <el-descriptions-item label="RunID">{{ detail.run.agentRunId || '-' }}</el-descriptions-item>
                <el-descriptions-item label="辩论模式">
                  {{ detail.run.researchModeText || researchModeLabel(detail.run.researchMode) }}
                </el-descriptions-item>
                <el-descriptions-item label="提交时刻">{{ detail.run.submittedAt || '-' }}</el-descriptions-item>
                <el-descriptions-item label="轮次">
                  {{ detail.run.actualRounds ?? '-' }}/{{ detail.run.maxRounds ?? '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="开始时间">{{ detail.run.startedAt || '-' }}</el-descriptions-item>
                <el-descriptions-item label="结束时间">{{ detail.run.finishedAt || '-' }}</el-descriptions-item>
                <el-descriptions-item label="耗时">{{ formatDuration(detail.run.durationMs) }}</el-descriptions-item>
                <el-descriptions-item label="Token">{{ detail.run.tokensUsed ?? '-' }}</el-descriptions-item>
                <el-descriptions-item label="期望角色" :span="2">
                  {{ detail.run.rolesExpected || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="完成角色" :span="2">
                  {{ detail.run.rolesCompleted || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="缺失角色" :span="2">
                  <span :class="{ 'text-warning': detail.run.rolesMissing }">
                    {{ detail.run.rolesMissing || '无' }}
                  </span>
                </el-descriptions-item>
              </el-descriptions>
              <pre v-if="detail.run.modelMetadata" class="raw-json">{{
                prettyJsonOrRaw(detail.run.modelMetadata)
              }}</pre>
              <el-alert
                v-if="detail.run.warnings"
                type="warning"
                :closable="false"
                show-icon
                :title="detail.run.warnings"
                class="mt8"
              />

              <el-divider content-position="left">关联任务执行时间线</el-divider>
              <el-timeline v-if="(timeline?.runs?.length ?? 0) > 0 || timeline?.invocation">
                <el-timeline-item
                  v-for="run in timeline?.runs ?? []"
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
                  <div v-if="run.errorCode || run.errorMessage" class="tl-error">
                    失败原因：{{ run.errorCode ? `[${run.errorCode}] ` : '' }}{{ run.errorMessage || '执行失败' }}
                  </div>
                </el-timeline-item>
                <el-timeline-item
                  v-if="timeline?.invocation"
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
                    Workflow：{{ timeline.invocation.workflowName || '-' }} · Token：{{
                      timeline.invocation.tokensUsed ?? '-'
                    }}
                    · 耗时：{{ formatDuration(timeline.invocation.durationMs) }}
                  </div>
                </el-timeline-item>
              </el-timeline>
              <el-empty v-else description="暂无关联任务执行记录" :image-size="60" />
            </el-tab-pane>

            <!-- Tab2 辩论记录（按轮次分组，角色卡片并列，保留多空分歧） -->
            <el-tab-pane label="辩论记录" name="debate">
              <el-alert
                type="info"
                :closable="false"
                show-icon
                title="以下为 AI 各角色观点原文（AI草稿），未经人工核验不得作为事实使用；多空分歧原样保留，不做抹平。"
                class="mb8"
              />
              <template v-if="debateRounds.length > 0">
                <div v-for="round in debateRounds" :key="round.roundNo" class="round-block">
                  <div class="round-title">第 {{ round.roundNo }} 轮</div>
                  <el-row :gutter="10">
                    <el-col v-for="msg in round.messages" :key="msg.pkId" :span="12" class="role-col">
                      <el-card shadow="never" class="role-card">
                        <template #header>
                          <div class="role-card-header">
                            <span class="role-name">{{ msg.roleCodeText || roleCodeLabel(msg.roleCode) }}</span>
                            <el-tag v-if="msg.stance" size="small" :type="stanceTagType(msg.stance)">
                              {{ msg.stanceText || stanceLabel(msg.stance) }}
                            </el-tag>
                          </div>
                        </template>
                        <div class="role-content">{{ msg.content || '-' }}</div>
                        <div class="role-meta">
                          <span v-if="msg.confidenceRaw">
                            自报置信度：{{ msg.confidenceRaw }}（仅展示，禁作概率依据）
                          </span>
                          <span v-if="msg.modelName">模型：{{ msg.modelName }}</span>
                          <span v-if="msg.tokensUsed != null">Token：{{ msg.tokensUsed }}</span>
                          <span>{{ msg.createTime || '' }}</span>
                        </div>
                        <!-- 引用折叠展示 -->
                        <div v-if="msg.citations" class="role-citations">
                          <el-button link type="primary" size="small" @click="toggleCitation(msg.pkId)">
                            {{ citationExpanded[String(msg.pkId)] ? '收起引用' : '查看引用' }}
                          </el-button>
                          <pre v-if="citationExpanded[String(msg.pkId)]" class="raw-json">{{
                            prettyJsonOrRaw(msg.citations)
                          }}</pre>
                        </div>
                      </el-card>
                    </el-col>
                  </el-row>
                </div>
              </template>
              <el-empty v-else description="暂无辩论发言记录" :image-size="60" />
            </el-tab-pane>

            <!-- Tab3 执行结果（resultSummary JSON 美化 + 原文折叠） -->
            <el-tab-pane label="执行结果" name="result">
              <el-alert
                type="warning"
                :closable="false"
                show-icon
                title="AI草稿：以下为多智能体汇总层输出，未经核验不得作为事实或交易依据。"
                class="mb8"
              />
              <template v-if="resultSummaryParsed">
                <el-descriptions :column="1" border size="small">
                  <el-descriptions-item
                    v-for="(value, key) in resultSummaryParsed"
                    :key="key"
                    :label="resultKeyLabel(String(key))"
                  >
                    <span class="result-value">{{ resultValueText(value) }}</span>
                  </el-descriptions-item>
                </el-descriptions>
                <el-collapse class="mt8">
                  <el-collapse-item title="原始 JSON" name="raw">
                    <pre class="raw-json">{{ resultSummaryPretty }}</pre>
                  </el-collapse-item>
                </el-collapse>
              </template>
              <!-- 解析失败降级：pre 原文 -->
              <pre v-else-if="detail.run.resultSummary" class="raw-json">{{ detail.run.resultSummary }}</pre>
              <el-empty v-else description="暂无执行结果（任务可能仍在进行中）" :image-size="60" />
            </el-tab-pane>

            <!-- Tab4 通知记录 -->
            <el-tab-pane label="通知记录" name="notify">
              <el-table :data="detail.notifyRecords ?? []" border size="small">
                <template #empty>
                  <el-empty description="暂无通知记录" :image-size="60" />
                </template>
                <el-table-column prop="bizType" label="业务类型" width="140" />
                <el-table-column prop="channel" label="渠道" width="80" />
                <el-table-column prop="title" label="标题" min-width="150" show-overflow-tooltip />
                <el-table-column prop="contentSummary" label="内容摘要" min-width="180" show-overflow-tooltip />
                <el-table-column label="发送状态" width="90">
                  <template #default="scope">
                    <el-tag size="small" :type="statusTagType(scope.row.sendStatus)">
                      {{ scope.row.sendStatusText || notifyStatusLabel(scope.row.sendStatus) }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column prop="errorMessage" label="失败原因" min-width="120" show-overflow-tooltip />
                <el-table-column prop="sentAt" label="发送时间" width="170" />
              </el-table>
            </el-tab-pane>
          </el-tabs>
        </template>
        <el-empty v-else-if="!detailLoading" description="未查询到运行详情" />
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
.sub-text {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.partial-tag {
  margin-left: 6px;
}
.detail-body {
  min-height: 200px;
}
.detail-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.detail-header-text {
  font-weight: 600;
}
.detail-header-actions {
  margin-left: auto;
}
.round-block {
  margin-bottom: 16px;
}
.round-title {
  font-weight: 600;
  margin-bottom: 8px;
  padding-left: 8px;
  border-left: 3px solid var(--el-color-primary);
}
.role-col {
  margin-bottom: 10px;
}
.role-card :deep(.el-card__header) {
  padding: 8px 12px;
}
.role-card :deep(.el-card__body) {
  padding: 10px 12px;
}
.role-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.role-name {
  font-weight: 600;
  font-size: 13px;
}
.role-content {
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 220px;
  overflow-y: auto;
}
.role-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.role-citations {
  margin-top: 4px;
}
.raw-json {
  margin: 8px 0 0;
  padding: 8px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 320px;
  overflow-y: auto;
}
.result-value {
  white-space: pre-wrap;
  word-break: break-word;
}
.text-warning {
  color: var(--el-color-warning);
  font-weight: 600;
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
.mt8 {
  margin-top: 8px;
}
.mb8 {
  margin-bottom: 8px;
}
</style>
