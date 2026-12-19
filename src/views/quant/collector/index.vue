<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus';
import { onMounted, reactive, ref } from 'vue';
import {
  addCollectorWatchlist,
  listCollectorAlerts,
  listCollectorRuns,
  listCollectorSources,
  listCollectorWatchlist,
  removeCollectorWatchlist
} from '@/api/quant/collector';
import type {
  CollectorAlertVO,
  CollectorRunVO,
  CollectorSourceVO,
  CollectorWatchlistVO
} from '@/api/quant/collector';

const activeTab = ref('sources');
const sourcesLoading = ref(false);
const sources = ref<CollectorSourceVO[]>([]);
const watchlist = ref<CollectorWatchlistVO[]>([]);
const alerts = ref<CollectorAlertVO[]>([]);
const runs = ref<CollectorRunVO[]>([]);
const watchlistForm = reactive({ marketCode: 'CN_STOCK', symbol: '' });
const saving = ref(false);

async function loadSources() {
  sourcesLoading.value = true;
  try {
    const res = await listCollectorSources();
    sources.value = res.data ?? [];
  } finally {
    sourcesLoading.value = false;
  }
}

async function loadWatchlist() {
  const res = await listCollectorWatchlist();
  watchlist.value = res.data ?? [];
}

async function loadAlerts() {
  const res = await listCollectorAlerts(100);
  alerts.value = res.data ?? [];
}

async function loadRuns() {
  const res = await listCollectorRuns(100);
  runs.value = res.data ?? [];
}

async function submitWatchlist() {
  const symbol = watchlistForm.symbol.trim();
  if (!/^[0-9]{6}$/.test(symbol)) {
    ElMessage.warning('请输入 6 位 A 股代码');
    return;
  }
  saving.value = true;
  try {
    await addCollectorWatchlist({ marketCode: 'CN_STOCK', symbol });
    ElMessage.success('已加入 A 股自选池');
    watchlistForm.symbol = '';
    await loadWatchlist();
  } finally {
    saving.value = false;
  }
}

async function deleteWatchlist(row: any) {
  try {
    await ElMessageBox.confirm(`确认从 A 股自选池移除 ${row.symbol}？`, '移除自选', { type: 'warning' });
  } catch {
    return;
  }
  await removeCollectorWatchlist({ marketCode: row.marketCode, symbol: row.symbol });
  ElMessage.success('已移除');
  await loadWatchlist();
}

function healthTag(status: string) {
  if (status === 'ACTIVE') return 'success';
  if (status === 'DEGRADED') return 'warning';
  return 'danger';
}

onMounted(async () => {
  await Promise.all([loadSources(), loadWatchlist(), loadAlerts(), loadRuns()]);
});
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      class="mb-4"
      title="临时多源采集（阶段1框架）：引擎默认关闭（quantpf.collector.enabled=false），当前只读源/健康与告警、维护 A 股自选池；真实源在通过第7条实测清单后按阶段接入。告警只进内部消息盒子「系统」标签（全员可见），不接企微/短信/邮件。"
    />
    <el-tabs v-model="activeTab" @tab-change="(name: string | number) => name === 'sources' ? loadSources() : name === 'watchlist' ? loadWatchlist() : name === 'alerts' ? loadAlerts() : loadRuns()">
      <el-tab-pane label="源与健康" name="sources">
        <el-table v-loading="sourcesLoading" :data="sources" border>
          <el-table-column prop="sourceCode" label="来源编码" width="160" />
          <el-table-column prop="displayName" label="名称" min-width="150" />
          <el-table-column prop="marketCode" label="市场" width="115" />
          <el-table-column prop="contentKind" label="内容" width="120" />
          <el-table-column prop="scopeType" label="范围" width="120" />
          <el-table-column prop="routeTier" label="采集档" width="90" />
          <el-table-column prop="scheduleIntervalSec" label="周期(秒)" width="90" />
          <el-table-column prop="parserKey" label="解析器" width="150" />
          <el-table-column prop="parserVersion" label="版本" width="80" />
          <el-table-column label="启用" width="70" align="center">
            <template #default="{ row }">{{ row.enabled ? '是' : '否' }}</template>
          </el-table-column>
          <el-table-column label="健康" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="healthTag(row.healthStatus)" size="small">{{ row.healthStatus }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="consecutiveFailures" label="连续失败" width="90" />
          <el-table-column prop="lastSuccessAt" label="最近成功(UTC)" min-width="170" />
          <el-table-column prop="lastErrorCode" label="最近错误码" min-width="140" />
        </el-table>
        <div class="text-sm mt-2" style="opacity: 0.75">
          阶段1：源/路由配置由数据库/运维脚本维护；阶段2接入真实源后开放编辑接口与表单（须先实测通过）。
        </div>
      </el-tab-pane>

      <el-tab-pane label="A股自选池" name="watchlist">
        <el-form inline @submit.prevent="submitWatchlist">
          <el-form-item label="市场">
            <el-input v-model="watchlistForm.marketCode" disabled style="width: 120px" />
          </el-form-item>
          <el-form-item label="股票代码">
            <el-input v-model="watchlistForm.symbol" maxlength="6" placeholder="如 600519" style="width: 140px" @keyup.enter="submitWatchlist" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="saving" @click="submitWatchlist">加入自选</el-button>
          </el-form-item>
        </el-form>
        <el-table :data="watchlist" border>
          <el-table-column prop="marketCode" label="市场" width="120" />
          <el-table-column prop="symbol" label="股票代码" width="120" />
          <el-table-column prop="enabled" label="启用" width="80" />
          <el-table-column prop="addedBy" label="加入人ID" width="160" />
          <el-table-column prop="createTime" label="加入时间" min-width="170" />
          <el-table-column label="操作" width="100">
            <template #default="{ row }">
              <el-button link type="danger" @click="deleteWatchlist(row)">移除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <div class="text-sm mt-2" style="opacity: 0.75">
          仅 A 股（CN_STOCK）自选名单；期货全市场不使用本名单。名单调整造成的历史漏采按业务口径接受。
        </div>
      </el-tab-pane>

      <el-tab-pane label="告警历史" name="alerts">
        <el-table :data="alerts" border>
          <el-table-column prop="sourceCode" label="来源" width="160" />
          <el-table-column prop="event" label="事件" width="110" />
          <el-table-column prop="alertType" label="类型" width="180" />
          <el-table-column prop="healthStatus" label="状态" width="100" />
          <el-table-column prop="message" label="内容（同时发系统消息）" min-width="320" show-overflow-tooltip />
          <el-table-column prop="createTime" label="时间(UTC)" width="180" />
          <el-table-column prop="resolvedAt" label="解决时间(UTC)" width="180" />
        </el-table>
        <div class="text-sm mt-2" style="opacity: 0.75">告警同时以系统消息发到消息盒子「系统」标签（所有登录用户可见，30 天内最多 100 条）；本表保留完整历史。</div>
      </el-tab-pane>

      <el-tab-pane label="运行日志" name="runs">
        <el-table :data="runs" border>
          <el-table-column prop="sourceCode" label="来源" width="150" />
          <el-table-column prop="status" label="状态" width="90" />
          <el-table-column prop="fetchedCount" label="解析" width="70" />
          <el-table-column prop="createdCount" label="新增" width="70" />
          <el-table-column prop="duplicateCount" label="重复" width="70" />
          <el-table-column prop="failedCount" label="失败" width="70" />
          <el-table-column prop="attempts" label="尝试" width="70" />
          <el-table-column prop="errorCode" label="错误码" width="150" />
          <el-table-column prop="errorMessage" label="错误摘要" min-width="220" show-overflow-tooltip />
          <el-table-column prop="startedAt" label="开始(UTC)" width="170" />
          <el-table-column prop="finishedAt" label="结束(UTC)" width="170" />
        </el-table>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>
