<template>
  <div class="app-container">
    <!-- 最重要的提示放在最上面：放行状态 -->
    <el-alert
      v-if="release"
      :type="release.active ? 'error' : 'success'"
      :closable="false"
      show-icon
      class="page-alert"
    >
      <template #title>
        <strong>TA 过渡期放行：{{ release.active ? '已开启（仅限联调）' : '已关闭（正常）' }}</strong>
        <span class="release-desc">{{ release.describe }}</span>
      </template>
      <div class="release-body">
        <div>
          开启时，TA 拿到的响应会在 <code>warnings</code> 里看到
          <code>{{ release.warningTag }}</code>，表示「过渡源、未过审、不能当最终结论依据」。
        </div>
        <div class="release-warn">
          本页<strong>只读</strong>，刻意不提供开关按钮：{{ release.howToChange }}
        </div>
      </div>
    </el-alert>

    <!-- 生产前检查清单 -->
    <el-card v-if="release" shadow="never" class="page-card">
      <template #header>
        <span>生产前必须完成</span>
      </template>
      <el-steps :active="0" direction="vertical" simple>
        <el-step v-for="(item, i) in release.prodChecklist" :key="i" :title="item" />
      </el-steps>
    </el-card>

    <!-- 过渡源覆盖 -->
    <el-card shadow="never" class="page-card">
      <template #header>
        <div class="card-header">
          <span>过渡源覆盖与授权状态</span>
          <el-button :icon="Refresh" circle size="small" @click="loadOverview" />
        </div>
      </template>
      <el-table :data="overview" v-loading="loading" border size="small">
        <el-table-column prop="sourceCode" label="来源" width="120" />
        <el-table-column prop="sourceName" label="名称" width="180" show-overflow-tooltip />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.registered ? 'success' : 'info'" size="small">
              {{ row.registered ? row.status : '未登记' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="instrumentCount" label="标的数" width="100" align="right" />
        <el-table-column prop="barCount" label="行情行数" width="120" align="right" />
        <el-table-column prop="minBarDate" label="最早" width="120" />
        <el-table-column prop="maxBarDate" label="最新" width="120" />
        <el-table-column prop="snapshotCount" label="快照数" width="100" align="right" />
        <el-table-column label="授权状态分布" width="220">
          <template #default="{ row }">
            <el-tag
              v-for="(cnt, st) in row.authorizationDistribution || {}"
              :key="st"
              :type="st === 'APPROVED' ? 'success' : st === 'PENDING' ? 'warning' : 'info'"
              size="small"
              class="auth-tag"
            >
              {{ st }}: {{ cnt }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="TA 放行" width="110">
          <template #default="{ row }">
            <el-tag :type="row.released ? 'danger' : 'success'" size="small">
              {{ row.released ? '已放行' : '未放行' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 快照明细 -->
    <el-card shadow="never" class="page-card">
      <template #header>
        <span>原始快照授权明细</span>
      </template>
      <el-form :model="snapQuery" inline>
        <el-form-item label="来源">
          <el-select v-model="snapQuery.sourceCode" placeholder="全部" clearable style="width: 140px">
            <el-option label="SINA 新浪" value="SINA" />
            <el-option label="TENCENT 腾讯" value="TENCENT" />
            <el-option label="EASTMONEY 东财" value="EASTMONEY" />
          </el-select>
        </el-form-item>
        <el-form-item label="授权状态">
          <el-select v-model="snapQuery.authorizationStatus" placeholder="全部" clearable style="width: 140px">
            <el-option label="PENDING 待审" value="PENDING" />
            <el-option label="APPROVED 已过审" value="APPROVED" />
            <el-option label="REJECTED 已拒绝" value="REJECTED" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="handleSnapQuery">查询</el-button>
        </el-form-item>
      </el-form>
      <el-table :data="snapshots" v-loading="snapLoading" border size="small">
        <el-table-column prop="pkId" label="主键" width="180" />
        <el-table-column prop="snapshotId" label="快照ID" width="200" show-overflow-tooltip />
        <el-table-column prop="sourceId" label="来源ID" width="180" />
        <el-table-column prop="externalId" label="外部标识" show-overflow-tooltip />
        <el-table-column prop="authorizationStatus" label="授权状态" width="120">
          <template #default="{ row }">
            <el-tag
              :type="row.authorizationStatus === 'APPROVED' ? 'success' : 'warning'"
              size="small"
            >
              {{ row.authorizationStatus }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="requestTime" label="请求时间" width="200" />
      </el-table>
      <el-pagination
        v-model:current-page="snapQuery.pageNum"
        v-model:page-size="snapQuery.pageSize"
        :total="snapTotal"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next, jumper"
        class="page-pagination"
        @size-change="loadSnapshots"
        @current-change="loadSnapshots"
      />
    </el-card>
  </div>
</template>

<script setup name="QuantTransitional" lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { Refresh, Search } from '@element-plus/icons-vue';
import {
  getTransitionalRelease,
  listTransitionalSnapshots,
  overviewTransitional
} from '@/api/quant/data/transitional';
import type {
  TransitionalOverviewVO,
  TransitionalReleaseVO,
  TransitionalSnapshotVO
} from '@/api/quant/data/transitional';

const loading = ref(false);
const overview = ref<TransitionalOverviewVO[]>([]);
const release = ref<TransitionalReleaseVO | null>(null);

const loadOverview = async () => {
  loading.value = true;
  try {
    const res = await overviewTransitional();
    overview.value = res.data ?? [];
  } finally {
    loading.value = false;
  }
};

const loadRelease = async () => {
  const res = await getTransitionalRelease();
  release.value = res.data;
};

// ---- 快照明细 ----
const snapLoading = ref(false);
const snapshots = ref<TransitionalSnapshotVO[]>([]);
const snapTotal = ref(0);
const snapQuery = reactive({
  pageNum: 1,
  pageSize: 20,
  sourceCode: '',
  authorizationStatus: ''
});

const loadSnapshots = async () => {
  snapLoading.value = true;
  try {
    const res = await listTransitionalSnapshots({ ...snapQuery });
    snapshots.value = res.data.rows ?? [];
    snapTotal.value = res.data.total ?? 0;
  } finally {
    snapLoading.value = false;
  }
};

const handleSnapQuery = () => {
  snapQuery.pageNum = 1;
  loadSnapshots();
};

onMounted(() => {
  loadOverview();
  loadRelease();
  loadSnapshots();
});
</script>

<style scoped>
.page-alert {
  margin-bottom: 12px;
}
.release-desc {
  margin-left: 10px;
  font-weight: normal;
}
.release-body {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.8;
}
.release-warn {
  margin-top: 6px;
  font-weight: 600;
}
.page-card {
  margin-bottom: 12px;
}
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.auth-tag {
  margin-right: 6px;
  margin-bottom: 4px;
}
.page-pagination {
  margin-top: 12px;
  justify-content: flex-end;
}
</style>
