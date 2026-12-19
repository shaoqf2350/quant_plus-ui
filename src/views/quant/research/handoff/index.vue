<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import type { CandidateHandoffQuery, CandidateHandoffVO } from '@/api/quant/research/types';
import { listCandidateHandoff } from '@/api/quant/research';
import { useDict } from '@/composables/useDict';

// 枚举下拉统一走后端字典接口（事实源在后端，禁止前端硬编码）
const { options: handoffStatusOptions } = useDict('HandoffStatus');
const { labelOf: opportunityStatusLabel } = useDict('OpportunityStatus');
const { labelOf: periodLabel } = useDict('ResearchPeriod');
const { labelOf: rejectReasonLabel } = useDict('RejectReasonCode');

// ---- 列表查询 ----
const loading = ref(false);
const total = ref(0);
const list = ref<CandidateHandoffVO[]>([]);
const query = reactive<CandidateHandoffQuery>({
  pageNum: 1,
  pageSize: 10,
  status: ''
});

async function getList() {
  loading.value = true;
  try {
    const res = await listCandidateHandoff(query);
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
  queryClick();
}

// ---- 展示辅助 ----
// 交接状态 Tag 颜色（仅视觉区分，文案以后端 statusText/字典为准）
function statusTagType(status?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  switch (status) {
    case 'HANDED_OFF':
      return 'success';
    case 'HANDOFF_PENDING':
    case 'HANDOFF_VALIDATING':
      return 'primary';
    case 'HANDOFF_REJECTED':
      return 'danger';
    case 'HANDOFF_EXPIRED':
    case 'HANDOFF_INVALIDATED':
      return 'warning';
    default:
      return 'info';
  }
}

// 拒绝原因（原因码字典标签 + 原文说明）
function formatRejectReason(row?: Pick<CandidateHandoffVO, 'rejectReason'>): string {
  const raw = row?.rejectReason;
  if (!raw) return '-';
  // rejectReason 可能是原因码，也可能是自由文本；字典未命中时 labelOf 回退原值
  const label = rejectReasonLabel(raw);
  return label && label !== raw ? `${label}（${raw}）` : raw;
}

onMounted(() => {
  getList();
});
</script>

<template>
  <div class="app-container">
    <el-form :inline="true" :model="query" class="search-form">
      <el-form-item label="交接状态">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 180px">
          <el-option v-for="opt in handoffStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="queryClick">查询</el-button>
        <el-button @click="resetClick">重置</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="list" border>
      <template #empty>
        <el-empty description="暂无交接记录" />
      </template>
      <el-table-column prop="handoffCode" label="交接编码" min-width="160" />
      <el-table-column label="研究卡" min-width="120">
        <template #default="scope">
          <div>卡片ID：{{ scope.row.cardId ?? '-' }}</div>
          <div class="sub-text">版本：v{{ scope.row.cardVersion ?? '-' }}</div>
        </template>
      </el-table-column>
      <el-table-column prop="direction" label="方向" width="80">
        <template #default="scope">{{ scope.row.direction || '-' }}</template>
      </el-table-column>
      <el-table-column label="周期" width="80">
        <template #default="scope">{{ periodLabel(scope.row.researchPeriod) || '-' }}</template>
      </el-table-column>
      <el-table-column label="机会状态" width="130">
        <template #default="scope">
          {{ scope.row.opportunityStatusText || opportunityStatusLabel(scope.row.opportunityStatus) || '-' }}
        </template>
      </el-table-column>
      <el-table-column label="研究分" width="90">
        <template #default="scope">
          <span v-if="scope.row.researchScore !== undefined && scope.row.researchScore !== null">
            {{ scope.row.researchScore }}
            <span class="sub-text">/70</span>
          </span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="交接状态" width="110">
        <template #default="scope">
          <el-tag :type="statusTagType(scope.row.status)">{{ scope.row.statusText || scope.row.status || '-' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="拒绝原因" min-width="160" show-overflow-tooltip>
        <template #default="scope">{{ formatRejectReason(scope.row) }}</template>
      </el-table-column>
      <el-table-column prop="receiptAt" label="回执时间" width="170">
        <template #default="scope">{{ scope.row.receiptAt || '-' }}</template>
      </el-table-column>
      <el-table-column label="事件已发布" width="95">
        <template #default="scope">
          <el-tag size="small" :type="scope.row.eventPublished ? 'success' : 'info'">
            {{ scope.row.eventPublished ? '是' : '否' }}
          </el-tag>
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
.sub-text {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
