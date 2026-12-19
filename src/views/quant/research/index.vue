<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import type { ResearchMaterialQuery, ResearchMaterialVO } from '@/api/quant/research/types';
import { getResearchMaterial, listResearchMaterial } from '@/api/quant/research';

// 新闻仅作为原始材料查询，不在此创建、提交或自动分析新闻。
const loading = ref(false);
const total = ref(0);
const list = ref<ResearchMaterialVO[]>([]);
const publishedRange = ref<string[]>([]);
const query = reactive<ResearchMaterialQuery>({ pageNum: 1, pageSize: 10, keyword: '' });

async function getList() {
  loading.value = true;
  try {
    const res = await listResearchMaterial({
      ...query,
      publishedAtStart: publishedRange.value?.[0] || undefined,
      publishedAtEnd: publishedRange.value?.[1] || undefined
    });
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
  query.keyword = '';
  publishedRange.value = [];
  queryClick();
}

const detailVisible = ref(false);
const detailLoading = ref(false);
const detail = ref<ResearchMaterialVO>();
let detailRequest = 0;
async function handleDetail(row: Partial<Pick<ResearchMaterialVO, 'pkId'>>) {
  if (row.pkId === undefined || row.pkId === null) return;
  const requestId = ++detailRequest;
  detailVisible.value = true;
  detailLoading.value = true;
  detail.value = undefined;
  try {
    const res = await getResearchMaterial(row.pkId);
    if (requestId === detailRequest) detail.value = res.data;
  } finally {
    if (requestId === detailRequest) detailLoading.value = false;
  }
}

onMounted(getList);
</script>

<template>
  <div class="app-container">
    <el-alert
      title="新闻 / 材料查询：仅查看来源、授权信息和原文，不提供降噪或自动分析。"
      type="info"
      :closable="false"
      class="page-notice"
    />
    <el-form :inline="true" :model="query" class="search-form" @submit.prevent>
      <el-form-item label="关键词">
        <el-input
          v-model="query.keyword"
          placeholder="快照 / 外部编号 / 原文关键词"
          clearable
          style="width: 240px"
          @keyup.enter="queryClick"
        />
      </el-form-item>
      <el-form-item label="发布时间">
        <el-date-picker
          v-model="publishedRange"
          type="datetimerange"
          value-format="YYYY-MM-DDTHH:mm:ss"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          range-separator="至"
          style="width: 380px"
        />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="queryClick">查询</el-button>
        <el-button @click="resetClick">重置</el-button>
      </el-form-item>
    </el-form>
    <el-table v-loading="loading" :data="list" border>
      <template #empty><el-empty description="暂无可查询材料" /></template>
      <el-table-column prop="snapshotId" label="材料快照" min-width="170" show-overflow-tooltip />
      <el-table-column prop="externalId" label="外部编号" min-width="150" show-overflow-tooltip />
      <el-table-column prop="sourceName" label="来源" min-width="140" />
      <el-table-column prop="authorizationStatus" label="授权状态" width="130" />
      <el-table-column prop="publishedAt" label="发布时间" width="180" />
      <el-table-column prop="availableAt" label="可用时间" width="180" />
      <el-table-column label="操作" width="90" fixed="right">
        <template #default="scope">
          <el-button link type="primary" @click="handleDetail(scope.row)">详情</el-button>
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
    <el-drawer v-model="detailVisible" title="新闻 / 材料详情" size="700px">
      <div v-loading="detailLoading">
        <template v-if="detail">
          <el-descriptions :column="1" border>
            <el-descriptions-item label="材料快照">{{ detail.snapshotId || detail.pkId }}</el-descriptions-item>
            <el-descriptions-item label="来源">
              {{ detail.sourceName || detail.sourceCode || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="来源编号">{{ detail.sourceId ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="外部编号">{{ detail.externalId || '-' }}</el-descriptions-item>
            <el-descriptions-item label="授权状态">{{ detail.authorizationStatus || '-' }}</el-descriptions-item>
            <el-descriptions-item label="发布时间">{{ detail.publishedAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="采集时间">{{ detail.observedAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="可用时间">{{ detail.availableAt || '-' }}</el-descriptions-item>
            <el-descriptions-item label="原文引用">{{ detail.rawContentReference || '-' }}</el-descriptions-item>
            <el-descriptions-item label="内容指纹">{{ detail.contentHash || '-' }}</el-descriptions-item>
          </el-descriptions>
          <el-divider content-position="left">原文</el-divider>
          <div v-if="detail.rawContent" class="raw-content">{{ detail.rawContent }}</div>
          <el-empty v-else description="暂无可展示原文，请核对材料授权与原文引用" :image-size="60" />
        </template>
        <el-empty v-else-if="!detailLoading" description="未查询到可访问的材料详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.page-notice {
  margin-bottom: 16px;
}
.search-form {
  margin-bottom: 10px;
}
.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
.raw-content {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.8;
}
</style>
