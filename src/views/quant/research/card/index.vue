<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { getResearchCardDetail, listResearchCard, listResearchCardVersions, reviewResearchCard } from '@/api/quant/research';
import type {
  CardReviewForm,
  ResearchCardDetailVO,
  ResearchCardQuery,
  ResearchCardVO
} from '@/api/quant/research/types';
import { useDict } from '@/composables/useDict';

// 枚举下拉统一走后端字典接口（事实源在后端，禁止前端硬编码）
const { options: cardStatusOptions, labelOf: cardStatusLabel } = useDict('CardStatus');
const { options: opportunityStatusOptions, labelOf: opportunityStatusLabel } = useDict('OpportunityStatus');
const { options: reviewActionOptions } = useDict('ReviewAction');
const { labelOf: handoffStatusLabel } = useDict('HandoffStatus');
const { labelOf: periodLabel } = useDict('ResearchPeriod');
const { labelOf: verifyStatusLabel } = useDict('ClaimVerificationStatus');
const { options: assetTypeDict } = useDict('AssetType');

// 契约允许的审核动作（字典可能含 EXPIRE 等系统动作，人工审核仅开放 5 项）
const ALLOWED_REVIEW_ACTIONS = ['CONFIRM', 'REJECT', 'DEFER', 'REQUEST_MORE', 'OVERRIDE'];
const reviewActionChoices = ref<{ value: string; label: string }[]>([]);
// 字典异步加载完成后过滤
watch(
  reviewActionOptions,
  opts => {
    const filtered = opts.filter(o => ALLOWED_REVIEW_ACTIONS.includes(o.value));
    reviewActionChoices.value =
      filtered.length > 0
        ? filtered
        : ALLOWED_REVIEW_ACTIONS.map(a => ({ value: a, label: a }));
  },
  { immediate: true }
);

// ---- 列表查询 ----
const loading = ref(false);
const total = ref(0);
const list = ref<ResearchCardVO[]>([]);
const query = reactive<ResearchCardQuery>({
  pageNum: 1,
  pageSize: 10,
  researchStatus: '',
  opportunityStatus: '',
  assetType: ''
});

async function getList() {
  loading.value = true;
  try {
    const res = await listResearchCard(query);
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
  query.researchStatus = '';
  query.opportunityStatus = '';
  query.assetType = '';
  queryClick();
}

// ---- 详情抽屉（三层披露 + 版本历史 Tab） ----
const detailVisible = ref(false);
const detailLoading = ref(false);
const activeTab = ref('disclosure');
const detail = ref<ResearchCardDetailVO>();
const currentPkId = ref<number | string>();
// 三层披露折叠面板（第一层默认展开）
const disclosureActive = ref<string[]>(['layer1']);

async function loadDetail(pkId: number | string) {
  currentPkId.value = pkId;
  detailLoading.value = true;
  detail.value = undefined;
  try {
    const res = await getResearchCardDetail(pkId);
    detail.value = res.data ?? undefined;
  } finally {
    detailLoading.value = false;
  }
}

function handleDetail(row: Partial<ResearchCardVO>) {
  activeTab.value = 'disclosure';
  disclosureActive.value = ['layer1'];
  versionsLoaded.value = false;
  versionList.value = [];
  detailVisible.value = true;
  loadDetail(row.pkId!);
}

// 版本历史（懒加载：切到 Tab 才请求）
const versionsLoaded = ref(false);
const versionsLoading = ref(false);
const versionList = ref<ResearchCardVO[]>([]);

watch(activeTab, async tab => {
  if (tab === 'versions' && !versionsLoaded.value && currentPkId.value !== undefined) {
    versionsLoading.value = true;
    try {
      const res = await listResearchCardVersions(currentPkId.value);
      versionList.value = res.data ?? [];
      versionsLoaded.value = true;
    } finally {
      versionsLoading.value = false;
    }
  }
});

// 查看某个历史版本（versions 返回的每条都是独立 pk 的卡记录）
function handleViewVersion(row: Partial<ResearchCardVO>) {
  activeTab.value = 'disclosure';
  disclosureActive.value = ['layer1'];
  loadDetail(row.pkId!);
}

// ---- 审核弹窗（理由必填 + targetVersion 乐观锁 + 动作差异化字段） ----
const reviewVisible = ref(false);
const reviewLoading = ref(false);
const reviewForm = reactive<CardReviewForm>({
  reviewAction: 'CONFIRM',
  reason: '',
  targetVersion: 1,
  deferUntil: '',
  deferCondition: '',
  overrideFields: '',
  overrideExpiry: ''
});

function handleReviewOpen() {
  const card = detail.value?.card;
  if (!card?.pkId) {
    ElMessage.warning('卡片信息未加载完成');
    return;
  }
  reviewForm.reviewAction = 'CONFIRM';
  reviewForm.reason = '';
  // targetVersion 隐藏携带当前版本（乐观锁，后端不一致返回版本冲突）
  reviewForm.targetVersion = card.cardVersion ?? 1;
  reviewForm.deferUntil = '';
  reviewForm.deferCondition = '';
  reviewForm.overrideFields = '';
  reviewForm.overrideExpiry = '';
  reviewVisible.value = true;
}

async function submitReview() {
  const card = detail.value?.card;
  if (!card?.pkId) return;
  if (!reviewForm.reason.trim()) {
    ElMessage.warning('请填写审核理由（必填，留痕审计）');
    return;
  }
  if (reviewForm.reviewAction === 'DEFER' && !reviewForm.deferUntil) {
    ElMessage.warning('请选择暂缓截止时间');
    return;
  }
  if (reviewForm.reviewAction === 'OVERRIDE') {
    if (!reviewForm.overrideFields?.trim()) {
      ElMessage.warning('请填写覆盖字段（JSON：字段名 + 前后值）');
      return;
    }
    try {
      JSON.parse(reviewForm.overrideFields.trim());
    } catch {
      ElMessage.warning('覆盖字段不是合法 JSON，请检查后重试');
      return;
    }
  }
  reviewLoading.value = true;
  try {
    await reviewResearchCard(card.pkId, {
      reviewAction: reviewForm.reviewAction,
      reason: reviewForm.reason.trim(),
      targetVersion: reviewForm.targetVersion,
      deferUntil: reviewForm.reviewAction === 'DEFER' ? reviewForm.deferUntil || undefined : undefined,
      deferCondition: reviewForm.reviewAction === 'DEFER' ? reviewForm.deferCondition || undefined : undefined,
      overrideFields: reviewForm.reviewAction === 'OVERRIDE' ? reviewForm.overrideFields?.trim() || undefined : undefined,
      overrideExpiry: reviewForm.reviewAction === 'OVERRIDE' ? reviewForm.overrideExpiry || undefined : undefined
    });
    ElMessage.success('审核完成');
    reviewVisible.value = false;
    getList();
    loadDetail(card.pkId);
  } catch {
    // 版本冲突（code≠200，拦截器已提示后端 msg）：警告并刷新详情，基于最新版本重新审核
    ElMessage.warning('卡片可能已产生新版本，已为你刷新详情，请基于最新版本重新审核');
    getList();
    loadDetail(card.pkId);
  } finally {
    reviewLoading.value = false;
  }
}

// ---- 展示辅助 ----
// 引用/证据 JSON 美化（解析失败降级原文，判空）
function prettyJsonOrRaw(raw?: string): string {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

// 状态 Tag 颜色（仅视觉区分，文案以后端 xxxText/字典为准）
function cardStatusTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  switch (status) {
    case 'APPROVED':
      return 'success';
    case 'REJECTED':
    case 'INVALIDATED':
      return 'danger';
    case 'PENDING_REVIEW':
    case 'DEFERRED':
      return 'warning';
    case 'DRAFT':
      return 'primary';
    default:
      return 'info';
  }
}

function opportunityTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  switch (status) {
    case 'ACTIONABLE_FOR_RESEARCH':
      return 'success';
    case 'WAIT_PULLBACK':
    case 'WAIT_BREAKOUT':
    case 'OBSERVE_ONLY':
      return 'warning';
    case 'OPPORTUNITY_PASSED':
    case 'INVALIDATED':
    case 'NO_OPPORTUNITY':
      return 'info';
    case 'BLOCKED':
    case 'DATA_INSUFFICIENT':
      return 'danger';
    default:
      return 'info';
  }
}

onMounted(() => {
  getList();
});
</script>

<template>
  <div class="app-container">
    <el-form :inline="true" :model="query" class="search-form">
      <el-form-item label="研究状态">
        <el-select v-model="query.researchStatus" placeholder="全部" clearable style="width: 150px">
          <el-option v-for="opt in cardStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="机会状态">
        <el-select v-model="query.opportunityStatus" placeholder="全部" clearable style="width: 170px">
          <el-option v-for="opt in opportunityStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="资产类型">
        <el-select v-model="query.assetType" placeholder="全部" clearable filterable allow-create style="width: 140px">
          <el-option v-for="opt in assetTypeDict" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="queryClick">查询</el-button>
        <el-button @click="resetClick">重置</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="list" border>
      <template #empty>
        <el-empty description="暂无研究卡" />
      </template>
      <el-table-column label="卡片编码" min-width="170">
        <template #default="scope">
          <el-link type="primary" :underline="false" @click="handleDetail(scope.row)">
            {{ scope.row.cardCode }}<span class="version-badge">v{{ scope.row.cardVersion ?? 1 }}</span>
          </el-link>
        </template>
      </el-table-column>
      <el-table-column prop="researchConclusion" label="研究结论" min-width="240" show-overflow-tooltip />
      <el-table-column prop="direction" label="方向" width="80">
        <template #default="scope">{{ scope.row.direction || '-' }}</template>
      </el-table-column>
      <el-table-column label="周期" width="80">
        <template #default="scope">{{ scope.row.researchPeriodText || periodLabel(scope.row.researchPeriod) || '-' }}</template>
      </el-table-column>
      <el-table-column label="研究状态" width="100">
        <template #default="scope">
          <el-tag :type="cardStatusTagType(scope.row.researchStatus)">
            {{ scope.row.researchStatusText || cardStatusLabel(scope.row.researchStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="机会状态" width="120">
        <template #default="scope">
          <el-tag :type="opportunityTagType(scope.row.opportunityStatus)">
            {{ scope.row.opportunityStatusText || opportunityStatusLabel(scope.row.opportunityStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="validUntil" label="有效期至" width="170" />
      <el-table-column label="交接状态" width="110">
        <template #default="scope">{{ handoffStatusLabel(scope.row.handoffStatus) || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="scope">
          <el-button link type="primary" @click="handleDetail(scope.row)">详情</el-button>
          <el-button
            v-hasPermi="['quant:research:card:confirm', 'quant:research:card:reject', 'quant:research:card:defer', 'quant:research:card:override']"
            link
            type="warning"
            @click="handleDetail(scope.row)"
          >
            审核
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

    <!-- 详情抽屉：三层披露 + 版本历史 -->
    <el-drawer v-model="detailVisible" title="研究卡详情" size="780px">
      <div v-loading="detailLoading" class="detail-body">
        <template v-if="detail?.card">
          <div class="detail-header">
            <span class="detail-title">{{ detail.card.cardCode }} <span class="version-badge">v{{ detail.card.cardVersion ?? 1 }}</span></span>
            <el-tag :type="cardStatusTagType(detail.card.researchStatus)">
              {{ detail.card.researchStatusText || cardStatusLabel(detail.card.researchStatus) }}
            </el-tag>
            <el-tag :type="opportunityTagType(detail.card.opportunityStatus)">
              {{ detail.card.opportunityStatusText || opportunityStatusLabel(detail.card.opportunityStatus) }}
            </el-tag>
          </div>

          <el-tabs v-model="activeTab">
            <!-- 三层披露（渐进披露：普通语言 → 专业指标 → 原始证据） -->
            <el-tab-pane label="详情披露" name="disclosure">
              <el-collapse v-model="disclosureActive">
                <!-- 第一层：结论/状态/下一步（默认展开，普通语言） -->
                <el-collapse-item title="第一层 · 结论与状态（普通语言）" name="layer1">
                  <el-descriptions :column="1" border size="small">
                    <el-descriptions-item label="研究结论">
                      <span class="conclusion-text">{{ detail.card.researchConclusion || '-' }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item label="当前状态">
                      {{ detail.card.researchStatusText || cardStatusLabel(detail.card.researchStatus) }} ·
                      {{ detail.card.opportunityStatusText || opportunityStatusLabel(detail.card.opportunityStatus) }}
                    </el-descriptions-item>
                    <el-descriptions-item label="信息有效性">{{ detail.card.messageValidity || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="下一步">
                      {{ detail.card.nextCheckConditions || '暂无明确的下一步检查条件' }}
                    </el-descriptions-item>
                    <el-descriptions-item label="交接状态">
                      {{ handoffStatusLabel(detail.card.handoffStatus) || '-' }}
                    </el-descriptions-item>
                    <el-descriptions-item label="结论有效期">
                      {{ detail.card.asOfTime || '-' }} 起，至 {{ detail.card.validUntil || '-' }}
                    </el-descriptions-item>
                  </el-descriptions>
                  <!-- AI 说明草稿（醒目标注，未核验不得作为事实） -->
                  <template v-if="detail.card.aiExplanationDraft">
                    <el-alert type="warning" :closable="false" show-icon title="AI草稿 · 未经核验不得作为事实" class="mt8" />
                    <p class="para">{{ detail.card.aiExplanationDraft }}</p>
                  </template>
                </el-collapse-item>

                <!-- 第二层：专业指标 -->
                <el-collapse-item title="第二层 · 专业指标（量价/市场状态/三周期预期/条件）" name="layer2">
                  <el-descriptions :column="2" border size="small">
                    <el-descriptions-item label="量价是否支持论点">{{ detail.card.priceSupportsThesis || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="市场状态">{{ detail.card.marketState || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="价格位置">{{ detail.card.pricePosition || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="成交量状态">{{ detail.card.volumeState || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="持仓量状态">{{ detail.card.openInterestState || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="概率状态">{{ detail.card.probabilityStatus || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="短期预期" :span="2">{{ detail.card.shortTermExpectation || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="中期预期" :span="2">{{ detail.card.mediumTermExpectation || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="长期预期" :span="2">{{ detail.card.longTermExpectation || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="已满足条件" :span="2">{{ detail.card.satisfiedConditions || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="未满足条件" :span="2">{{ detail.card.unsatisfiedConditions || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="市场期望" :span="2">{{ detail.card.marketExpectation || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="新信息" :span="2">{{ detail.card.newInformation || '-' }}</el-descriptions-item>
                  </el-descriptions>
                </el-collapse-item>

                <!-- 第三层：证据溯源 -->
                <el-collapse-item title="第三层 · 证据溯源（主张/反方/引用/版本）" name="layer3">
                  <div class="layer3-title">关联事实主张</div>
                  <el-table :data="detail.claims ?? []" border size="small">
                    <template #empty>
                      <el-empty description="暂无关联主张" :image-size="50" />
                    </template>
                    <el-table-column prop="claimCode" label="主张编码" min-width="150" />
                    <el-table-column prop="statement" label="主张陈述" min-width="220" show-overflow-tooltip />
                    <el-table-column label="核验状态" width="100">
                      <template #default="scope">
                        {{ scope.row.verificationStatusText || verifyStatusLabel(scope.row.verificationStatus) }}
                      </template>
                    </el-table-column>
                    <el-table-column label="版本" width="60">
                      <template #default="scope">v{{ scope.row.version ?? 1 }}</template>
                    </el-table-column>
                  </el-table>

                  <div class="layer3-title">反方研究</div>
                  <el-table :data="detail.counterEvidences ?? []" border size="small">
                    <template #empty>
                      <el-empty description="暂无反方研究记录" :image-size="50" />
                    </template>
                    <el-table-column label="类型" width="130">
                      <template #default="scope">{{ scope.row.counterTypeText || scope.row.counterType || '-' }}</template>
                    </el-table-column>
                    <el-table-column prop="content" label="内容" min-width="240" show-overflow-tooltip />
                    <el-table-column prop="sourceRef" label="来源" min-width="120" show-overflow-tooltip />
                    <el-table-column label="回应状态" width="110">
                      <template #default="scope">{{ scope.row.responseStatusText || scope.row.responseStatus || '-' }}</template>
                    </el-table-column>
                  </el-table>

                  <div class="layer3-title">未知项与证伪条件</div>
                  <p class="para">{{ detail.card.unknownItems || '暂无' }}</p>
                  <p class="para">{{ detail.card.falsificationConditions || '暂无' }}</p>

                  <div class="layer3-title">引用（JSON 原始数据）</div>
                  <pre v-if="detail.card.citationRefs" class="raw-json">{{ prettyJsonOrRaw(detail.card.citationRefs) }}</pre>
                  <span v-else class="sub-text">暂无引用数据</span>
                  <el-descriptions :column="2" border size="small" class="mt8">
                    <el-descriptions-item label="事实引用">{{ detail.card.factRefs || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="事件引用">{{ detail.card.eventRefs || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="支持证据引用">{{ detail.card.supportEvidenceRefs || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="反方证据引用">{{ detail.card.counterEvidenceRefs || '-' }}</el-descriptions-item>
                  </el-descriptions>

                  <div class="layer3-title">版本信息</div>
                  <el-descriptions :column="2" border size="small">
                    <el-descriptions-item label="卡片版本">v{{ detail.card.cardVersion ?? 1 }}</el-descriptions-item>
                    <el-descriptions-item label="前一版本ID">{{ detail.card.previousCardId ?? '-' }}</el-descriptions-item>
                    <el-descriptions-item label="数据时点">{{ detail.card.asOfTime || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="有效期至">{{ detail.card.validUntil || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="规则版本">{{ detail.card.ruleVersion || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="到期动作">{{ detail.card.expiryAction || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="Workflow版本">{{ detail.card.workflowVersion || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="Prompt版本">{{ detail.card.promptVersion || '-' }}</el-descriptions-item>
                    <el-descriptions-item label="数据快照ID">{{ detail.card.dataSnapshotId ?? '-' }}</el-descriptions-item>
                    <el-descriptions-item label="创建时间">{{ detail.card.createTime || '-' }}</el-descriptions-item>
                  </el-descriptions>

                  <div class="layer3-title">审核记录</div>
                  <el-table :data="detail.reviews ?? []" border size="small">
                    <template #empty>
                      <el-empty description="暂无审核记录" :image-size="50" />
                    </template>
                    <el-table-column label="动作" width="110">
                      <template #default="scope">{{ scope.row.reviewActionText || scope.row.reviewAction || '-' }}</template>
                    </el-table-column>
                    <el-table-column prop="reason" label="理由" min-width="200" show-overflow-tooltip />
                    <el-table-column prop="targetVersion" label="目标版本" width="80">
                      <template #default="scope">v{{ scope.row.targetVersion ?? '-' }}</template>
                    </el-table-column>
                    <el-table-column prop="reviewerId" label="审核人" width="100" />
                    <el-table-column prop="reviewedAt" label="审核时间" width="170" />
                  </el-table>

                  <template v-if="detail.handoff">
                    <div class="layer3-title">交接信息</div>
                    <el-descriptions :column="2" border size="small">
                      <el-descriptions-item label="交接编码">{{ detail.handoff.handoffCode || '-' }}</el-descriptions-item>
                      <el-descriptions-item label="交接状态">{{ detail.handoff.statusText || handoffStatusLabel(detail.handoff.status) }}</el-descriptions-item>
                      <el-descriptions-item label="回执时间">{{ detail.handoff.receiptAt || '-' }}</el-descriptions-item>
                      <el-descriptions-item label="拒绝原因">{{ detail.handoff.rejectReason || '-' }}</el-descriptions-item>
                    </el-descriptions>
                  </template>
                </el-collapse-item>
              </el-collapse>

              <!-- 审核操作区 -->
              <div
                v-hasPermi="['quant:research:card:confirm', 'quant:research:card:reject', 'quant:research:card:defer', 'quant:research:card:override']"
                class="review-bar"
              >
                <el-button type="primary" @click="handleReviewOpen">审核该卡片</el-button>
                <span class="sub-text">审核动作：确认 / 拒绝 / 暂缓 / 要求补充 / 人工覆盖（理由必填，留痕审计）</span>
              </div>
            </el-tab-pane>

            <!-- 版本历史 Tab -->
            <el-tab-pane label="版本历史" name="versions">
              <el-table v-loading="versionsLoading" :data="versionList" border size="small">
                <template #empty>
                  <el-empty description="暂无版本记录" :image-size="50" />
                </template>
                <el-table-column label="版本" width="70">
                  <template #default="scope">v{{ scope.row.cardVersion ?? '-' }}</template>
                </el-table-column>
                <el-table-column label="研究状态" width="100">
                  <template #default="scope">
                    <el-tag size="small" :type="cardStatusTagType(scope.row.researchStatus)">
                      {{ scope.row.researchStatusText || cardStatusLabel(scope.row.researchStatus) }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="机会状态" width="120">
                  <template #default="scope">
                    {{ scope.row.opportunityStatusText || opportunityStatusLabel(scope.row.opportunityStatus) }}
                  </template>
                </el-table-column>
                <el-table-column prop="researchConclusion" label="结论" min-width="200" show-overflow-tooltip />
                <el-table-column prop="validUntil" label="有效期至" width="170" />
                <el-table-column prop="createTime" label="创建时间" width="170" />
                <el-table-column label="操作" width="80" fixed="right">
                  <template #default="scope">
                    <el-button link type="primary" @click="handleViewVersion(scope.row)">查看</el-button>
                  </template>
                </el-table-column>
              </el-table>
            </el-tab-pane>
          </el-tabs>
        </template>
        <el-empty v-else-if="!detailLoading" description="未查询到研究卡详情" />
      </div>
    </el-drawer>

    <!-- 审核弹窗：动作 + 理由必填 + targetVersion 隐藏携带 + 动作差异化字段 -->
    <el-dialog v-model="reviewVisible" title="研究卡审核" width="560px" append-to-body>
      <el-form :model="reviewForm" label-width="100px" @submit.prevent>
        <el-form-item label="审核动作" required>
          <el-select v-model="reviewForm.reviewAction" style="width: 100%">
            <el-option v-for="opt in reviewActionChoices" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="审核理由" required>
          <el-input
            v-model="reviewForm.reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="请填写审核理由（必填，留痕审计）"
          />
        </el-form-item>
        <!-- DEFER：暂缓截止时间 + 触发条件 -->
        <template v-if="reviewForm.reviewAction === 'DEFER'">
          <el-form-item label="暂缓至" required>
            <el-date-picker
              v-model="reviewForm.deferUntil"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选择暂缓截止时间"
              style="width: 100%"
            />
          </el-form-item>
          <el-form-item label="暂缓条件">
            <el-input v-model="reviewForm.deferCondition" placeholder="满足什么条件时重新评估（可选）" />
          </el-form-item>
        </template>
        <!-- OVERRIDE：覆盖字段（JSON）+ 覆盖有效期 -->
        <template v-if="reviewForm.reviewAction === 'OVERRIDE'">
          <el-form-item label="覆盖字段" required>
            <el-input
              v-model="reviewForm.overrideFields"
              type="textarea"
              :rows="4"
              placeholder='JSON：作用字段 + 前后值，例如：{"researchStatus":{"before":"DEFERRED","after":"APPROVED"}}'
            />
            <div class="sub-text">覆盖仅限研究状态/排序/备注/有效期，不能突破授权、质量、风控硬门禁</div>
          </el-form-item>
          <el-form-item label="覆盖有效期">
            <el-date-picker
              v-model="reviewForm.overrideExpiry"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              placeholder="选择覆盖有效期（可选）"
              style="width: 100%"
            />
          </el-form-item>
        </template>
        <el-form-item label="目标版本">
          <el-input :model-value="`v${reviewForm.targetVersion}（提交时校验，若已被更新将提示刷新）`" disabled />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="reviewLoading" @click="submitReview">提交审核</el-button>
      </template>
    </el-dialog>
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
.version-badge {
  margin-left: 4px;
  color: var(--el-color-primary);
  font-size: 12px;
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
.detail-title {
  font-weight: 600;
  font-size: 15px;
}
.conclusion-text {
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
}
.para {
  margin: 4px 0;
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
}
.layer3-title {
  font-weight: 600;
  margin: 12px 0 6px;
  padding-left: 8px;
  border-left: 3px solid var(--el-color-primary);
}
.raw-json {
  margin: 0;
  padding: 8px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 260px;
  overflow-y: auto;
}
.review-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
  padding: 10px 12px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}
.sub-text {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.mt8 {
  margin-top: 8px;
}
</style>
