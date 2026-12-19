<template>
  <div class="app-container">
    <el-alert type="info" :closable="false" show-icon class="tip">
      <template #title>
        <b>只读排障页</b>：展示 PS-1 报告回写 / PS-2 研讨事件在<b>验签通过后</b>写入的收件箱记录。
        本页不重放、不改状态、不删除；<b>时间列均为 UTC</b>（数据库口径，页面不做时区转换）。
        被 400 拒收的报文不会入库，请到后端日志按 <code>requestId</code> 查。
      </template>
    </el-alert>

    <el-form :model="query" :inline="true" class="query-form">
      <el-form-item label="状态">
        <el-select v-model="query.status" clearable placeholder="全部" style="width: 140px">
          <el-option v-for="s in statuses" :key="s" :label="s" :value="s" />
        </el-select>
      </el-form-item>
      <el-form-item label="处理结果">
        <el-select v-model="query.processingResult" clearable placeholder="全部" style="width: 170px">
          <el-option v-for="s in results" :key="s" :label="s" :value="s" />
        </el-select>
      </el-form-item>
      <el-form-item label="requestId">
        <el-input v-model="query.requestId" clearable placeholder="支持模糊" style="width: 190px" @keyup.enter="search" />
      </el-form-item>
      <el-form-item label="TASCode">
        <el-input v-model="query.tasCode" clearable placeholder="支持模糊" style="width: 150px" @keyup.enter="search" />
      </el-form-item>
      <el-form-item label="关键字">
        <el-input v-model="query.keyword" clearable placeholder="eventId / 错误 / 备注" style="width: 210px" @keyup.enter="search" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="search">查询</el-button>
        <el-button icon="Refresh" @click="reset">重置</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="rows" border row-key="id">
      <el-table-column prop="receivedAt" label="接收时间(UTC)" width="175" />
      <el-table-column prop="requestId" label="requestId" min-width="190" show-overflow-tooltip />
      <el-table-column prop="eventId" label="eventId" min-width="200" show-overflow-tooltip />
      <el-table-column prop="eventType" label="类型" width="120" />
      <el-table-column prop="eventSequence" label="序号" width="75" />
      <el-table-column prop="tasCode" label="TASCode" width="110" />
      <el-table-column label="状态" width="115">
        <template #default="{ row }">
          <el-tag :type="statusTag(row.status)" size="small">{{ row.status || '—' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="处理结果" width="150">
        <template #default="{ row }">
          <el-tag v-if="row.processingResult" :type="resultTag(row.processingResult)" size="small">
            {{ row.processingResult }}
          </el-tag>
          <span v-else>—</span>
        </template>
      </el-table-column>
      <el-table-column prop="lastErrorCode" label="错误码" width="165" show-overflow-tooltip />
      <el-table-column prop="remark" label="备注 / FAILED 原因" min-width="230" show-overflow-tooltip />
      <el-table-column label="操作" width="85" fixed="right">
        <template #default="{ row }">
          <el-button v-hasPermi="['quant:integration:callbackLog:query']" link type="primary" @click="open(row)">详情</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-model:current-page="query.pageNum"
      :page-size="query.pageSize"
      :total="total"
      layout="total, prev, pager, next"
      class="mt-4"
      @current-change="load"
    />

    <el-drawer v-model="drawer" title="回调详情" size="min(760px, 95vw)">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="2" border size="small" class="mb-3">
          <el-descriptions-item label="requestId">{{ detail.requestId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="eventId">{{ detail.eventId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ detail.status || '—' }}</el-descriptions-item>
          <el-descriptions-item label="处理结果">{{ detail.processingResult || '—' }}</el-descriptions-item>
          <el-descriptions-item label="序号">{{ detail.eventSequence ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="TASCode">{{ detail.tasCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="来源环境">{{ detail.environment || '—' }}</el-descriptions-item>
          <el-descriptions-item label="提供方 / 主体">{{ detail.provider || '—' }} / {{ detail.servicePrincipal || '—' }}</el-descriptions-item>
          <el-descriptions-item label="验签 KeyId">{{ detail.signatureKeyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="回执 HTTP">{{ detail.receiptHttpStatus ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="接收(UTC)">{{ detail.receivedAt || '—' }}</el-descriptions-item>
          <el-descriptions-item label="处理(UTC)">{{ detail.processedAt || '—' }}</el-descriptions-item>
          <el-descriptions-item label="隔离(UTC)">{{ detail.quarantinedAt || '—' }}</el-descriptions-item>
          <el-descriptions-item label="尝试次数">{{ detail.attemptCount ?? '—' }} / {{ detail.maxAttempts ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="错误码" :span="2">{{ detail.lastErrorCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="错误 / 隔离原因" :span="2">{{ detail.lastError || '—' }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
        </el-descriptions>

        <template v-if="detail">
          <h4>脱敏事件报文（body）</h4>
          <pre class="json">{{ pretty(detail.body) }}</pre>
          <h4>首次回执（receipt_body）</h4>
          <pre class="json">{{ pretty(detail.receiptBody) }}</pre>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<script setup name="IntegrationCallbackLog" lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { getCallbackLog, pageCallbackLogs } from '@/api/quant/integration/callbackLog';
import type { CallbackLogDetail, CallbackLogQuery, CallbackLogRow } from '@/api/quant/integration/callbackLog';

const statuses = ['PENDING', 'PROCESSING', 'SENT', 'RETRY', 'DEAD', 'QUARANTINED'];
const results = ['APPLIED', 'IGNORED_STALE', 'IGNORED_DUPLICATE', 'RECONCILED'];

const query = reactive<CallbackLogQuery>({
  pageNum: 1,
  pageSize: 20,
  status: undefined,
  processingResult: undefined,
  eventType: undefined,
  requestId: undefined,
  tasCode: undefined,
  keyword: undefined
});

const rows = ref<CallbackLogRow[]>([]);
const total = ref(0);
const loading = ref(false);
const drawer = ref(false);
const detailLoading = ref(false);
const detail = ref<CallbackLogDetail>();

const statusTag = (s?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' => {
  if (s === 'SENT') return 'success';
  if (s === 'QUARANTINED' || s === 'DEAD') return 'danger';
  if (s === 'PENDING' || s === 'RETRY') return 'warning';
  if (s === 'PROCESSING') return 'primary';
  return 'info';
};

const resultTag = (s: string): 'success' | 'warning' | 'info' => {
  if (s === 'APPLIED') return 'success';
  if (s === 'IGNORED_STALE' || s === 'IGNORED_DUPLICATE') return 'warning';
  return 'info';
};

const pretty = (raw?: string) => {
  if (!raw) return '—';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
};

const load = async () => {
  loading.value = true;
  try {
    const params: CallbackLogQuery = { ...query };
    Object.keys(params).forEach((k) => {
      const v = (params as Record<string, unknown>)[k];
      if (v === '' || v === undefined || v === null) delete (params as Record<string, unknown>)[k];
    });
    const res = await pageCallbackLogs(params);
    rows.value = res.data?.rows ?? [];
    total.value = res.data?.total ?? 0;
  } catch (e: any) {
    ElMessage.error(e?.message || '回调日志加载失败');
  } finally {
    loading.value = false;
  }
};

const search = () => {
  query.pageNum = 1;
  load();
};

const reset = () => {
  query.status = undefined;
  query.processingResult = undefined;
  query.eventType = undefined;
  query.requestId = undefined;
  query.tasCode = undefined;
  query.keyword = undefined;
  search();
};

const open = async (row: CallbackLogRow) => {
  drawer.value = true;
  detail.value = undefined;
  detailLoading.value = true;
  try {
    const res = await getCallbackLog(row.id);
    detail.value = res.data;
  } catch (e: any) {
    ElMessage.error(e?.message || '详情加载失败');
  } finally {
    detailLoading.value = false;
  }
};

onMounted(load);
</script>

<style scoped>
.tip {
  margin-bottom: 12px;
}
.query-form {
  margin-bottom: 8px;
}
.mt-4 {
  margin-top: 16px;
}
.mb-3 {
  margin-bottom: 12px;
}
.json {
  max-height: 320px;
  overflow: auto;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  background: var(--el-fill-color-blank);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}
h4 {
  margin: 16px 0 8px;
}
</style>
