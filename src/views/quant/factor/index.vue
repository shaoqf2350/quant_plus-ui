<script setup lang="ts">
import { ElMessage } from 'element-plus';
import { onMounted, reactive, ref } from 'vue';
import { listInstrument } from '@/api/quant/instrument';
import type { InstrumentVO } from '@/api/quant/instrument/types';
import { listDailyFactor, recomputeDailyFactor } from '@/api/quant/factor';

const loading = ref(false);
const computing = ref(false);
const total = ref(0);
const rows = ref<any[]>([]);
const instrumentOptions = ref<InstrumentVO[]>([]);

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  instrumentId: undefined as number | string | undefined
});

async function loadInstruments() {
  try {
    const res = await listInstrument({ pageNum: 1, pageSize: 500 });
    instrumentOptions.value = res.data?.rows ?? [];
  } catch {
    instrumentOptions.value = [];
  }
}

async function load() {
  loading.value = true;
  try {
    const res = await listDailyFactor(query);
    rows.value = res.data?.rows ?? [];
    total.value = res.data?.total ?? 0;
  } finally {
    loading.value = false;
  }
}

async function handleRecompute() {
  computing.value = true;
  try {
    const payload = query.instrumentId ? { instrumentIds: [query.instrumentId] } : {};
    const res = await recomputeDailyFactor(payload);
    ElMessage.success(`重算完成：共处理 ${res.data?.instrumentCount ?? 0} 个标的，生成 ${res.data?.computedRows ?? 0} 行因子`);
    load();
  } finally {
    computing.value = false;
  }
}

onMounted(() => {
  loadInstruments();
  load();
});
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      title="核心技术因子（MA5/10/20/60、MACD、KDJ）：基于本地日线行情计算，历史窗口不足的指标显示为空（不填 0）。"
      class="mb-4"
    />
    <el-form :inline="true" :model="query" class="mb-3">
      <el-form-item label="标的">
        <el-select v-model="query.instrumentId" filterable clearable placeholder="全部" style="width: 220px">
          <el-option v-for="inst in instrumentOptions" :key="inst.id" :label="`${inst.instrumentCode} ${inst.instrumentName || ''}`" :value="inst.id" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="query.pageNum = 1; load()">查询</el-button>
        <el-button type="warning" :loading="computing" @click="handleRecompute">重算日线因子</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="rows" border>
      <el-table-column prop="instrumentCode" label="标的代码" width="110" />
      <el-table-column prop="instrumentName" label="标的名称" width="120" />
      <el-table-column prop="tradeDate" label="交易日" width="110" />
      <el-table-column prop="ma5" label="MA5" width="95" />
      <el-table-column prop="ma10" label="MA10" width="95" />
      <el-table-column prop="ma20" label="MA20" width="95" />
      <el-table-column prop="ma60" label="MA60" width="95" />
      <el-table-column prop="macdDif" label="MACD DIF" width="100" />
      <el-table-column prop="macdDea" label="MACD DEA" width="100" />
      <el-table-column prop="macdHist" label="MACD 柱" width="100" />
      <el-table-column prop="kdjK" label="KDJ K" width="90" />
      <el-table-column prop="kdjD" label="KDJ D" width="90" />
      <el-table-column prop="kdjJ" label="KDJ J" width="90" />
    </el-table>

    <el-pagination
      v-show="total > 0"
      v-model:current-page="query.pageNum"
      v-model:page-size="query.pageSize"
      :total="total"
      :page-sizes="[10, 20, 50, 100]"
      layout="total, sizes, prev, pager, next"
      class="mt-4 justify-end"
      @size-change="query.pageNum = 1; load()"
      @current-change="load"
    />
  </div>
</template>
