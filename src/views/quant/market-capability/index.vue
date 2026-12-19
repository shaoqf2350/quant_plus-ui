<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus';
import { onMounted, reactive, ref } from 'vue';
import {
  listMarketCapability,
  updateMarketCapability,
  listResearchCapability,
  updateResearchCapability
} from '@/api/quant/market-capability';
import type { MarketCapabilityVO, ResearchCapabilityVO } from '@/api/quant/market-capability';

const loading = ref(false);
const rows = ref<MarketCapabilityVO[]>([]);
const query = reactive({ marketCode: '', status: '' });

const researchLoading = ref(false);
const researchRows = ref<ResearchCapabilityVO[]>([]);
const researchSavingId = ref<number | string | null>(null);

async function load() {
  loading.value = true;
  try {
    const res = await listMarketCapability({
      marketCode: (query.marketCode ?? '').trim() || undefined,
      status: query.status || undefined
    });
    rows.value = res.data ?? [];
  } finally {
    loading.value = false;
  }
}

async function saveRow(row: any) {
  // el-table 插槽的 row 类型为 DefaultRow；此处强转以通过 vue-tsc（与原页面逻辑一致）。
  await updateMarketCapability({
    pkId: row.pkId,
    screenEnabled: row.screenEnabled,
    externalResearchEnabled: row.externalResearchEnabled,
    status: row.status,
    remark: row.remark
  });
  ElMessage.success(`已更新 ${row.marketName} 能力配置`);
  load();
}

async function loadResearch() {
  researchLoading.value = true;
  try {
    const res = await listResearchCapability({ marketCode: (query.marketCode ?? '').trim() || undefined });
    researchRows.value = res.data ?? [];
  } finally {
    researchLoading.value = false;
  }
}

function adapterText(v: boolean | null | undefined) {
  if (v === true) return '已就绪';
  if (v === false) return '未就绪';
  return '未知';
}

async function saveResearch(row: any) {
  const previous = row.enabled === 1 ? 0 : 1;
  if (row.enabled === 1) {
    try {
      await ElMessageBox.confirm(
        `确认开通「${row.marketName} / ${row.capabilityName}」？开通后会改变研讨任务准备与推送的门禁判定。`,
        '开通确认',
        { type: 'warning' }
      );
    } catch {
      row.enabled = previous;
      return;
    }
  }
  researchSavingId.value = row.pkId;
  try {
    await updateResearchCapability({ pkId: row.pkId, enabled: row.enabled });
    ElMessage.success(`已更新 ${row.marketName} / ${row.capabilityName}`);
    await loadResearch();
  } catch {
    row.enabled = previous;
    await loadResearch();
  } finally {
    researchSavingId.value = null;
  }
}

onMounted(() => {
  void load();
  void loadResearch();
});
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      title="配置各市场（A股/美股/国内期货/海外期货/外汇/黄金/ETF）是否开通本地量化初筛与 TradingAgents 外发能力。"
      class="mb-4"
    />
    <el-form :inline="true" :model="query" class="mb-3">
      <el-form-item label="市场编码">
        <el-input v-model="query.marketCode" placeholder="如 CN_STOCK" clearable @keyup.enter="load" />
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
          <el-option label="正常" value="0" />
          <el-option label="停用" value="1" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="load">查询</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="rows" border>
      <el-table-column prop="marketCode" label="市场编码" width="150" />
      <el-table-column prop="marketName" label="市场名称" width="140" />
      <el-table-column prop="assetCategory" label="资产大类" width="110" />
      <el-table-column label="开通本地初筛" width="130" align="center">
        <template #default="{ row }">
          <el-switch
            v-model="row.screenEnabled"
            :active-value="1"
            :inactive-value="0"
            @change="saveRow(row)"
          />
        </template>
      </el-table-column>
      <el-table-column label="允许外发 AI 投研" width="150" align="center">
        <template #default="{ row }">
          <el-switch
            v-model="row.externalResearchEnabled"
            :active-value="1"
            :inactive-value="0"
            @change="saveRow(row)"
          />
        </template>
      </el-table-column>
      <el-table-column label="启用状态" width="110" align="center">
        <template #default="{ row }">
          <el-switch
            v-model="row.status"
            active-value="0"
            inactive-value="1"
            @change="saveRow(row)"
          />
        </template>
      </el-table-column>
      <el-table-column prop="remark" label="说明" min-width="200" show-overflow-tooltip />
    </el-table>

    <div class="mt-8">
      <el-divider content-position="left">研究取数能力（白名单）</el-divider>
      <el-alert
        type="info"
        :closable="false"
        class="mb-3"
        title="研讨任务准备/推送会校验这里的四项用途（标的解析、盘口快照、初筛选股、外部研判）。开关只决定白名单；是否真正可用还取决于服务端适配器与参考数据，请看「适配器状态」列。"
      />
      <el-table v-loading="researchLoading" :data="researchRows" border>
        <el-table-column prop="marketName" label="市场" width="140" />
        <el-table-column prop="assetName" label="资产" width="90" />
        <el-table-column prop="capabilityName" label="用途" width="120" />
        <el-table-column prop="capabilityCode" label="用途编码" width="180" />
        <el-table-column label="启用" width="100" align="center">
          <template #default="{ row }">
            <el-switch
              v-model="row.enabled"
              :active-value="1"
              :inactive-value="0"
              :disabled="researchSavingId === row.pkId"
              @change="saveResearch(row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="适配器状态" width="120" align="center">
          <template #default="{ row }">
            <el-tag :type="row.adapterSupported ? 'success' : 'warning'" size="small">
              {{ adapterText(row.adapterSupported) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="policyVersion" label="策略版本" min-width="170" />
        <el-table-column prop="disabledReason" label="停用原因" min-width="200" show-overflow-tooltip />
      </el-table>
    </div>
  </div>
</template>
