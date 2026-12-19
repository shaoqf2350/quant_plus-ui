<script setup lang="ts">
import { ElMessage } from 'element-plus';
import { onMounted, reactive, ref } from 'vue';
import type {
  ClaimVerifyForm,
  CounterRespondForm,
  ResearchClaimQuery,
  ResearchClaimVO,
  ResearchCounterEvidenceVO,
  ResearchThesisQuery,
  ResearchThesisVO
} from '@/api/quant/research/types';
import {
  activateResearchThesis,
  getResearchClaim,
  listResearchClaim,
  listResearchCounterEvidence,
  listResearchThesis,
  respondResearchCounterEvidence,
  verifyResearchClaim
} from '@/api/quant/research';
import { useDict } from '@/composables/useDict';

// 枚举下拉统一走后端字典接口（事实源在后端，禁止前端硬编码）
const { options: verifyStatusOptions, labelOf: verifyStatusLabel } = useDict('ClaimVerificationStatus');
const { options: claimTypeOptions, labelOf: claimTypeLabel } = useDict('ClaimType');

// ---- 列表查询 ----
const loading = ref(false);
const total = ref(0);
const list = ref<ResearchClaimVO[]>([]);
const query = reactive<ResearchClaimQuery>({
  pageNum: 1,
  pageSize: 10,
  verificationStatus: '',
  claimType: '',
  keyword: ''
});

async function getList() {
  loading.value = true;
  try {
    const res = await listResearchClaim(query);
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
  query.verificationStatus = '';
  query.claimType = '';
  query.keyword = '';
  queryClick();
}

// ---- 详情抽屉 ----
const detailVisible = ref(false);
const detailLoading = ref(false);
const detail = ref<ResearchClaimVO>({} as ResearchClaimVO);

async function handleDetail(row: Partial<ResearchClaimVO>) {
  detailVisible.value = true;
  detailLoading.value = true;
  detail.value = {} as ResearchClaimVO;
  try {
    const res = await getResearchClaim(row.pkId!);
    detail.value = res.data ?? ({} as ResearchClaimVO);
  } finally {
    detailLoading.value = false;
  }
}

// ---- 核验弹窗（quant:research:claim:verify，仅三态迁移 + 理由必填） ----
const verifyVisible = ref(false);
const verifyLoading = ref(false);
const verifyRow = ref<ResearchClaimVO>({} as ResearchClaimVO);
const verifyForm = reactive<ClaimVerifyForm>({
  targetVersion: 0,
  verificationStatus: 'VERIFIED',
  reason: ''
});

function handleVerifyOpen(row: Partial<ResearchClaimVO>) {
  verifyRow.value = row as ResearchClaimVO;
  verifyForm.verificationStatus = 'VERIFIED';
  verifyForm.reason = '';
  verifyVisible.value = true;
}

async function submitVerify() {
  if (!verifyForm.reason.trim()) {
    ElMessage.warning('请填写核验理由（必填，留痕审计）');
    return;
  }
  if (verifyRow.value.version === undefined || verifyRow.value.version === null) {
    ElMessage.warning('缺少主张版本，请刷新列表或重新打开详情后核验');
    return;
  }
  if (verifyLoading.value) return;
  verifyLoading.value = true;
  try {
    await verifyResearchClaim(verifyRow.value.pkId, {
      targetVersion: verifyRow.value.version,
      verificationStatus: verifyForm.verificationStatus,
      reason: verifyForm.reason.trim()
    });
    ElMessage.success('核验完成');
    verifyVisible.value = false;
    getList();
    // 抽屉打开着同一条时同步刷新
    if (detailVisible.value && detail.value?.pkId === verifyRow.value.pkId) {
      handleDetail(verifyRow.value);
    }
  } finally {
    verifyLoading.value = false;
  }
}

// ---- 展示辅助 ----
// 核验状态 Tag 颜色（仅视觉区分，文案以后端 verificationStatusText/字典为准）
function verifyTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  switch (status) {
    case 'VERIFIED':
      return 'success';
    case 'CONFLICTED':
      return 'warning';
    case 'INVALIDATED':
    case 'EXPIRED':
      return 'danger';
    case 'REVISED':
      return 'primary';
    default:
      return 'info';
  }
}

// 主体展示（subjectType + subjectRef）
function formatSubject(row?: Pick<ResearchClaimVO, 'subjectType' | 'subjectRef'>): string {
  if (!row?.subjectType && !row?.subjectRef) return '-';
  return `${row?.subjectType ?? ''}${row?.subjectRef ? ` #${row.subjectRef}` : ''}`;
}

const activeTab = ref('claim');
const thesisLoading = ref(false);
const thesisList = ref<ResearchThesisVO[]>([]);
const thesisTotal = ref(0);
const thesisQuery = reactive<ResearchThesisQuery>({ pageNum: 1, pageSize: 10, status: '' });
const { options: thesisStatusOptions, labelOf: thesisStatusLabel } = useDict('ThesisStatus');
const { labelOf: counterTypeLabel } = useDict('CounterEvidenceType');
const { labelOf: counterResponseLabel } = useDict('CounterResponseStatus');

async function getThesisList() {
  thesisLoading.value = true;
  try {
    const res = await listResearchThesis({ ...thesisQuery, status: thesisQuery.status || undefined });
    thesisList.value = res.data?.rows ?? [];
    thesisTotal.value = res.data?.total ?? 0;
  } finally {
    thesisLoading.value = false;
  }
}

function thesisQueryClick() {
  thesisQuery.pageNum = 1;
  getThesisList();
}

function changeTab() {
  if (activeTab.value === 'thesis') getThesisList();
}

// 假设详情使用列表返回的完整VO，不虚构详情接口。
const thesisVisible = ref(false);
const thesisDetail = ref<ResearchThesisVO>();
const counterLoading = ref(false);
const counterList = ref<ResearchCounterEvidenceVO[]>([]);
const counterTotal = ref(0);
const counterPage = ref(1);
const counterPageSize = 10;
let counterRequest = 0;
async function getCounters() {
  const thesisId = thesisDetail.value?.pkId;
  if (thesisId === undefined) return;
  const requestId = ++counterRequest;
  counterLoading.value = true;
  try {
    const res = await listResearchCounterEvidence({ pageNum: counterPage.value, pageSize: counterPageSize, thesisId });
    if (requestId !== counterRequest) return;
    counterList.value = res.data?.rows ?? [];
    counterTotal.value = res.data?.total ?? 0;
  } finally {
    if (requestId === counterRequest) counterLoading.value = false;
  }
}

function openThesis(row: Partial<ResearchThesisVO>) {
  if (row.pkId === undefined) return;
  thesisDetail.value = { ...row, pkId: row.pkId };
  thesisVisible.value = true;
  counterPage.value = 1;
  counterList.value = [];
  counterTotal.value = 0;
  getCounters();
}

async function showClaimTheses() {
  thesisQuery.researchTaskId = detail.value.researchTaskId;
  thesisQuery.status = '';
  thesisQuery.pageNum = 1;
  activeTab.value = 'thesis';
  detailVisible.value = false;
  await getThesisList();
}

function displayStructure(raw?: string): string {
  if (!raw) return '-';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

const activateVisible = ref(false);
const activateLoading = ref(false);
const activateRow = ref<ResearchThesisVO>();
const activateReason = ref('');
function openActivate(row: Partial<ResearchThesisVO>) {
  if (row.pkId === undefined || row.status !== 'DRAFT' || !Number.isInteger(row.version)) {
    ElMessage.warning('仅可审核有完整版本信息的草稿解释，请刷新后重试');
    return;
  }
  activateRow.value = { ...row, pkId: row.pkId };
  activateReason.value = '';
  activateVisible.value = true;
}

async function submitActivate() {
  const row = activateRow.value;
  const reason = activateReason.value.trim();
  if (activateLoading.value) return;
  if (!row || !Number.isInteger(row.version) || !reason || reason.length > 1000) {
    ElMessage.warning('请填写生效理由（1至1000字），并确认版本信息完整');
    return;
  }
  activateLoading.value = true;
  try {
    await activateResearchThesis(row.pkId, { targetVersion: row.version!, reason });
    activateVisible.value = false;
    ElMessage.success('解释已审核生效');
    await refreshThesis(row.pkId);
  } finally {
    activateLoading.value = false;
  }
}

async function refreshThesis(pkId?: number | string) {
  await getThesisList();
  if (thesisVisible.value && pkId !== undefined && String(thesisDetail.value?.pkId) === String(pkId)) {
    const fresh = thesisList.value.find(row => String(row.pkId) === String(pkId));
    // 状态筛选可能使更新行离开当前页，关闭旧详情，避免继续使用过期版本。
    if (fresh) thesisDetail.value = { ...fresh };
    else thesisVisible.value = false;
    await getCounters();
  }
}

const respondVisible = ref(false);
const respondLoading = ref(false);
const respondRow = ref<ResearchCounterEvidenceVO>();
const respondForm = reactive<CounterRespondForm>({
  expectedStatus: 'UNCHECKED',
  responseStatus: 'CHECKED',
  reason: ''
});
function openRespond(row: Partial<ResearchCounterEvidenceVO>) {
  if (row.pkId === undefined || row.responseStatus !== 'UNCHECKED') {
    ElMessage.warning('仅可响应尚未核查的反方研究，已处理记录不可覆盖');
    return;
  }
  respondRow.value = { ...row, pkId: row.pkId };
  respondForm.expectedStatus = 'UNCHECKED';
  respondForm.responseStatus = 'CHECKED';
  respondForm.reason = '';
  respondVisible.value = true;
}

async function submitRespond() {
  const row = respondRow.value;
  const reason = respondForm.reason.trim();
  if (respondLoading.value) return;
  if (!row || !reason || reason.length > 500) {
    ElMessage.warning('请填写响应理由（1至500字）');
    return;
  }
  respondLoading.value = true;
  try {
    await respondResearchCounterEvidence(row.pkId, {
      expectedStatus: 'UNCHECKED',
      responseStatus: respondForm.responseStatus,
      reason
    });
    respondVisible.value = false;
    ElMessage.success('响应已记录，不可覆盖');
    await refreshThesis(thesisDetail.value?.pkId);
  } finally {
    respondLoading.value = false;
  }
}

onMounted(() => {
  getList();
});
</script>

<template>
  <div class="app-container">
    <el-tabs v-model="activeTab" @tab-change="changeTab">
      <el-tab-pane label="事实主张" name="claim">
        <el-form :inline="true" :model="query" class="search-form">
          <el-form-item label="核验状态">
            <el-select v-model="query.verificationStatus" placeholder="全部" clearable style="width: 160px">
              <el-option v-for="opt in verifyStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="主张类型">
            <el-select v-model="query.claimType" placeholder="全部" clearable style="width: 160px">
              <el-option v-for="opt in claimTypeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="关键字">
            <el-input
              v-model="query.keyword"
              placeholder="编码 / 主张内容"
              clearable
              style="width: 200px"
              @keyup.enter="queryClick"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="queryClick">查询</el-button>
            <el-button @click="resetClick">重置</el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="loading" :data="list" border>
          <template #empty>
            <el-empty description="暂无事实主张" />
          </template>
          <el-table-column prop="claimCode" label="主张编码" min-width="160" />
          <el-table-column prop="statement" label="主张陈述" min-width="240" show-overflow-tooltip />
          <el-table-column label="类型" width="110">
            <template #default="scope">{{ scope.row.claimTypeText || claimTypeLabel(scope.row.claimType) }}</template>
          </el-table-column>
          <el-table-column label="主体" width="140" show-overflow-tooltip>
            <template #default="scope">{{ formatSubject(scope.row) }}</template>
          </el-table-column>
          <el-table-column label="核验状态" width="100">
            <template #default="scope">
              <el-tag :type="verifyTagType(scope.row.verificationStatus)">
                {{ scope.row.verificationStatusText || verifyStatusLabel(scope.row.verificationStatus) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="version" label="版本" width="70">
            <template #default="scope">v{{ scope.row.version ?? 1 }}</template>
          </el-table-column>
          <el-table-column prop="createTime" label="创建时间" width="170" />
          <el-table-column label="操作" width="120" fixed="right">
            <template #default="scope">
              <el-button link type="primary" @click="handleDetail(scope.row)">详情</el-button>
              <el-button
                v-hasPermi="['quant:research:claim:verify']"
                link
                type="warning"
                @click="handleVerifyOpen(scope.row)"
              >
                核验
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
      </el-tab-pane>
      <el-tab-pane label="研究解释 / 假设" name="thesis">
        <el-alert
          title="解释草稿须人工审核后生效；需重算、失效或过期的解释不可直接恢复，应发起新研究。"
          type="info"
          :closable="false"
          class="section-notice"
        />
        <el-form :inline="true" class="search-form" @submit.prevent>
          <el-form-item label="状态">
            <el-select v-model="thesisQuery.status" placeholder="全部" clearable style="width: 180px">
              <el-option v-for="opt in thesisStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="thesisQuery.researchTaskId !== undefined" label="关联任务">
            <el-tag
              closable
              @close="
                thesisQuery.researchTaskId = undefined;
                thesisQueryClick();
              "
            >
              {{ thesisQuery.researchTaskId }}
            </el-tag>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="thesisQueryClick">查询</el-button>
            <el-button
              @click="
                thesisQuery.status = '';
                thesisQuery.researchTaskId = undefined;
                thesisQueryClick();
              "
            >
              重置
            </el-button>
          </el-form-item>
        </el-form>
        <el-table v-loading="thesisLoading" :data="thesisList" border>
          <template #empty><el-empty description="暂无研究解释 / 假设" /></template>
          <el-table-column prop="thesisCode" label="解释编码" min-width="170" />
          <el-table-column prop="researchTaskId" label="研究任务" min-width="170" show-overflow-tooltip />
          <el-table-column label="状态" width="140">
            <template #default="scope">{{ scope.row.statusText || thesisStatusLabel(scope.row.status) }}</template>
          </el-table-column>
          <el-table-column prop="version" label="版本" width="70" />
          <el-table-column prop="asOfTime" label="研究时点" width="180" />
          <el-table-column prop="createTime" label="创建时间" width="180" />
          <el-table-column label="操作" width="160" fixed="right">
            <template #default="scope">
              <el-button link type="primary" @click="openThesis(scope.row)">详情</el-button>
              <el-button
                v-if="scope.row.status === 'DRAFT'"
                v-hasPermi="['quant:research:claim:verify']"
                link
                type="warning"
                @click="openActivate(scope.row)"
              >
                审核生效
              </el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination
          v-show="thesisTotal > 0"
          v-model:current-page="thesisQuery.pageNum"
          v-model:page-size="thesisQuery.pageSize"
          :total="thesisTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          class="pagination"
          @size-change="thesisQueryClick"
          @current-change="getThesisList"
        />
      </el-tab-pane>
    </el-tabs>

    <el-drawer v-model="thesisVisible" title="研究解释 / 假设详情" size="800px">
      <template v-if="thesisDetail">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="解释编码" :span="2">
            {{ thesisDetail.thesisCode || thesisDetail.pkId }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            {{ thesisDetail.statusText || thesisStatusLabel(thesisDetail.status) }}
          </el-descriptions-item>
          <el-descriptions-item label="版本">{{ thesisDetail.version ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="关联任务">{{ thesisDetail.researchTaskId ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="来源草稿">{{ thesisDetail.draftId ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="研究时点">{{ thesisDetail.asOfTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ thesisDetail.updateTime || '-' }}</el-descriptions-item>
        </el-descriptions>
        <el-divider content-position="left">影响变量与传导链</el-divider>
        <div class="structure-label">影响变量</div>
        <pre class="structure-content">{{ displayStructure(thesisDetail.impactVariables) }}</pre>
        <div class="structure-label">传导链</div>
        <pre class="structure-content">{{ displayStructure(thesisDetail.transmissionChain) }}</pre>
        <div class="structure-label">直接受益者</div>
        <pre class="structure-content">{{ displayStructure(thesisDetail.directBeneficiaries) }}</pre>
        <div class="structure-label">潜在受损者</div>
        <pre class="structure-content">{{ displayStructure(thesisDetail.potentialLosers) }}</pre>
        <div class="structure-label">反向传导</div>
        <pre class="structure-content">{{ displayStructure(thesisDetail.reverseTransmission) }}</pre>
        <div class="structure-label">关键未知信息</div>
        <pre class="structure-content">{{ displayStructure(thesisDetail.unknownItems) }}</pre>
        <div class="structure-label">需验证的后续数据</div>
        <pre class="structure-content">{{ displayStructure(thesisDetail.followUpDataRequired) }}</pre>
        <el-button
          v-if="thesisDetail.status === 'DRAFT'"
          v-hasPermi="['quant:research:claim:verify']"
          type="warning"
          @click="openActivate(thesisDetail)"
        >
          审核该解释生效
        </el-button>
        <el-divider content-position="left">反方研究</el-divider>
        <el-alert
          title="仅未核查记录可响应；已核查、无法核查或反方成立的响应不可覆盖。反方成立可能使解释进入需重算状态。"
          type="info"
          :closable="false"
          class="section-notice"
        />
        <el-table v-loading="counterLoading" :data="counterList" border size="small">
          <template #empty><el-empty description="暂无反方研究" :image-size="60" /></template>
          <el-table-column type="expand">
            <template #default="scope">
              <el-descriptions :column="1" border size="small" class="counter-detail">
                <el-descriptions-item label="反方内容">
                  <div class="claim-statement">{{ scope.row.content || '-' }}</div>
                </el-descriptions-item>
                <el-descriptions-item label="来源引用">{{ scope.row.sourceRef || '-' }}</el-descriptions-item>
                <el-descriptions-item label="响应理由">
                  <div class="claim-statement">{{ scope.row.responseNote || '-' }}</div>
                </el-descriptions-item>
                <el-descriptions-item label="响应人">{{ scope.row.respondedBy ?? '-' }}</el-descriptions-item>
                <el-descriptions-item label="响应时间">{{ scope.row.respondedAt || '-' }}</el-descriptions-item>
              </el-descriptions>
            </template>
          </el-table-column>
          <el-table-column label="类型" width="130">
            <template #default="scope">
              {{ scope.row.counterTypeText || counterTypeLabel(scope.row.counterType) }}
            </template>
          </el-table-column>
          <el-table-column prop="content" label="反方内容" min-width="200" show-overflow-tooltip />
          <el-table-column label="响应状态" width="120">
            <template #default="scope">
              {{ scope.row.responseStatusText || counterResponseLabel(scope.row.responseStatus) }}
            </template>
          </el-table-column>
          <el-table-column label="操作" width="80">
            <template #default="scope">
              <el-button
                v-if="scope.row.responseStatus === 'UNCHECKED'"
                v-hasPermi="['quant:research:claim:verify']"
                link
                type="warning"
                @click="openRespond(scope.row)"
              >
                响应
              </el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination
          v-show="counterTotal > 0"
          v-model:current-page="counterPage"
          :page-size="counterPageSize"
          :total="counterTotal"
          layout="total, prev, pager, next"
          class="pagination"
          @current-change="getCounters"
        />
      </template>
    </el-drawer>

    <el-dialog v-model="activateVisible" title="人工审核解释生效" width="540px" append-to-body>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="解释">
          {{ activateRow?.thesisCode || activateRow?.pkId }}（版本 {{ activateRow?.version }}）
        </el-form-item>
        <el-form-item label="生效理由" required>
          <el-input
            v-model="activateReason"
            type="textarea"
            :rows="4"
            maxlength="1000"
            show-word-limit
            placeholder="请说明支持解释生效的事实及审核理由"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="activateVisible = false">取消</el-button>
        <el-button
          v-hasPermi="['quant:research:claim:verify']"
          type="primary"
          :loading="activateLoading"
          @click="submitActivate"
        >
          确认生效
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="respondVisible" title="响应反方研究" width="560px" append-to-body>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="反方内容">
          <div class="claim-statement">{{ respondRow?.content || '-' }}</div>
        </el-form-item>
        <el-form-item label="响应结论" required>
          <el-radio-group v-model="respondForm.responseStatus">
            <el-radio value="CHECKED">已核查</el-radio>
            <el-radio value="UNCHECKABLE">无法核查</el-radio>
            <el-radio value="COUNTER_ESTABLISHED">反方成立</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="响应理由" required>
          <el-input
            v-model="respondForm.reason"
            type="textarea"
            :rows="4"
            maxlength="500"
            show-word-limit
            placeholder="必填，提交后不可覆盖"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="respondVisible = false">取消</el-button>
        <el-button
          v-hasPermi="['quant:research:claim:verify']"
          type="primary"
          :loading="respondLoading"
          @click="submitRespond"
        >
          确认响应
        </el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉：主张全文 / 原文引用对照 / 时间字段 / 证据链 -->
    <el-drawer v-model="detailVisible" title="主张详情" size="640px">
      <div v-loading="detailLoading">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="主张编码" :span="2">{{ detail.claimCode || '-' }}</el-descriptions-item>
          <el-descriptions-item label="主张类型">
            {{ detail.claimTypeText || claimTypeLabel(detail.claimType) }}
          </el-descriptions-item>
          <el-descriptions-item label="核验状态">
            <el-tag size="small" :type="verifyTagType(detail.verificationStatus)">
              {{ detail.verificationStatusText || verifyStatusLabel(detail.verificationStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="主体">{{ formatSubject(detail) }}</el-descriptions-item>
          <el-descriptions-item label="版本">v{{ detail.version ?? 1 }}</el-descriptions-item>
          <el-descriptions-item label="材料ID">{{ detail.materialId || '-' }}</el-descriptions-item>
          <el-descriptions-item label="材料版本">{{ detail.materialVersion || '-' }}</el-descriptions-item>
          <el-descriptions-item label="研究任务ID">{{ detail.researchTaskId ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="来源草稿ID">{{ detail.draftId ?? '-' }}</el-descriptions-item>
        </el-descriptions>

        <el-divider content-position="left">主张全文</el-divider>
        <p class="claim-statement">{{ detail.statement || '暂无内容' }}</p>

        <el-divider content-position="left">原文引用对照</el-divider>
        <template v-if="detail.quoteText">
          <blockquote class="quote-block">{{ detail.quoteText }}</blockquote>
          <div v-if="detail.quoteLocation" class="quote-location">引用位置：{{ detail.quoteLocation }}</div>
        </template>
        <p v-else class="claim-statement">暂无原文引用</p>

        <el-divider content-position="left">时间字段</el-divider>
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="来源发布时间">{{ detail.publishedAt || '-' }}</el-descriptions-item>
          <el-descriptions-item label="系统可见时间">{{ detail.availableAt || '-' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ detail.createTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="确定性标记">
            {{
              detail.certainty === 'EXPLICIT'
                ? '原文明示'
                : detail.certainty === 'INFERRED'
                  ? 'AI 推断（非核验结论）'
                  : detail.certainty || '-'
            }}
          </el-descriptions-item>
        </el-descriptions>

        <el-divider content-position="left">核验信息</el-divider>
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="核验方式">{{ detail.verificationMethod || '-' }}</el-descriptions-item>
          <el-descriptions-item label="核验人">{{ detail.verifierId ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="核验理由" :span="2">{{ detail.reviewReason || '-' }}</el-descriptions-item>
        </el-descriptions>

        <el-divider content-position="left">证据链</el-divider>
        <el-table :data="detail.evidenceLinks ?? []" border size="small">
          <template #empty>
            <el-empty description="暂无证据关联" :image-size="60" />
          </template>
          <el-table-column label="证据类型" width="120">
            <template #default="scope">{{ scope.row.evidenceTypeText || scope.row.evidenceType || '-' }}</template>
          </el-table-column>
          <el-table-column prop="sourceRef" label="来源引用" min-width="160" show-overflow-tooltip />
          <el-table-column label="支持方向" width="90">
            <template #default="scope">{{ scope.row.supportLevelText || scope.row.supportLevel || '-' }}</template>
          </el-table-column>
          <el-table-column label="独立来源" width="80">
            <template #default="scope">
              <el-tag size="small" :type="scope.row.independenceFlag ? 'success' : 'info'">
                {{ scope.row.independenceFlag ? '是' : '否' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="materialVersion" label="材料版本" width="90" />
          <el-table-column prop="createTime" label="创建时间" width="170" />
        </el-table>

        <el-button v-if="detail.researchTaskId !== undefined" type="primary" plain @click="showClaimTheses">
          查看该任务的研究解释 / 反方研究
        </el-button>
        <div v-hasPermi="['quant:research:claim:verify']" class="drawer-footer">
          <el-button type="warning" @click="handleVerifyOpen(detail)">核验该主张</el-button>
        </div>
      </div>
    </el-drawer>

    <!-- 核验弹窗：通过/冲突/失效 + 理由必填 -->
    <el-dialog v-model="verifyVisible" title="人工核验" width="520px" append-to-body>
      <el-form label-width="90px" @submit.prevent>
        <el-form-item label="主张">
          <span class="verify-statement">{{ verifyRow.statement || verifyRow.claimCode }}</span>
        </el-form-item>
        <el-form-item label="核验结论" required>
          <el-radio-group v-model="verifyForm.verificationStatus">
            <el-radio value="VERIFIED">通过（{{ verifyStatusLabel('VERIFIED') }}）</el-radio>
            <el-radio value="CONFLICTED">冲突（{{ verifyStatusLabel('CONFLICTED') }}）</el-radio>
            <el-radio value="INVALIDATED">失效（{{ verifyStatusLabel('INVALIDATED') }}）</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="核验理由" required>
          <el-input
            v-model="verifyForm.reason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="请填写核验理由（必填，留痕审计）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="verifyVisible = false">取消</el-button>
        <el-button type="primary" :loading="verifyLoading" @click="submitVerify">确认核验</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.section-notice {
  margin-bottom: 16px;
}
.structure-label {
  font-weight: 500;
  margin-top: 12px;
}
.structure-content {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: inherit;
  line-height: 1.7;
  padding: 10px;
  background: var(--el-fill-color-light);
}
.counter-detail {
  margin: 12px;
}
.search-form {
  margin-bottom: 10px;
}
.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
.claim-statement {
  margin: 4px 0;
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
}
.quote-block {
  margin: 4px 0;
  padding: 8px 12px;
  border-left: 3px solid var(--el-color-primary);
  background: var(--el-fill-color-light);
  border-radius: 0 4px 4px 0;
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--el-text-color-regular);
}
.quote-location {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.verify-statement {
  line-height: 1.6;
  word-break: break-word;
}
.drawer-footer {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
