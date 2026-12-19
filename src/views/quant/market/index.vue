<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { importMarketBar, listCapacity, listFeature, listMarketBar, listMarketSnapshot, listMarketState } from '@/api/quant/market';
import { listInstrument } from '@/api/quant/instrument';
import type { InstrumentVO } from '@/api/quant/instrument/types';
import type { CapacityVO, FeatureVO, MarketBarForm, MarketBarQuery, MarketBarVO, MarketStateVO } from '@/api/quant/market/types';
import { useDict } from '@/composables/useDict';
import { parseTime } from '@/utils/ruoyi';

const activeTab = ref('bar');

// 枚举下拉统一走后端字典接口（事实源在后端，禁止前端硬编码）
const { options: stateOptions } = useDict('MarketStateCode');
const { options: capacityStatusOptions } = useDict('CapacityStatus');
const { options: timeframeOptions } = useDict('BarTimeframe');
const { options: sourceCatalogOptions, labelOf: sourceCatalogLabel } = useDict('DataSourceCatalog');
const { options: marketDomainOptions } = useDict('MarketDomain');
// K线来源：手动录入 + 内置数据源目录
const sourceOptions = computed(() => [
  { value: 'MANUAL', label: '手动录入' },
  ...sourceCatalogOptions.value
]);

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

// ---- 市场状态 ----
const stateLoading = ref(false);
const stateTotal = ref(0);
const stateList = ref<MarketStateVO[]>([]);
const stateQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  instrumentId: undefined as number | string | undefined,
  stateCode: ''
});

// ---- 容量评估 ----
const capacityLoading = ref(false);
const capacityTotal = ref(0);
const capacityList = ref<CapacityVO[]>([]);
const capacityQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  instrumentId: undefined as number | string | undefined,
  capacityStatus: ''
});

// ---- 量价特征 ----
const featureLoading = ref(false);
const featureTotal = ref(0);
const featureList = ref<FeatureVO[]>([]);
const featureQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  instrumentId: undefined as number | string | undefined,
  timeframe: ''
});

// ---- K线 ----
const barLoading = ref(false);
const barTotal = ref(0);
const barList = ref<MarketBarVO[]>([]);
const barQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  marketDomain: '',
  timeframe: ''
});
// 起止时间（YYYY-MM-DD 闭区间；提交时拼 ISO-T：起日 00:00:00 ~ 止日 23:59:59，设计 R5/§5.1）
const barDateRange = ref<[string, string] | null>(null);

// K线时间展示：DAY 及以上显示年月日，分钟级（如 30M）保留时分（设计 R4）
function formatBarTime(row: MarketBarVO): string {
  if (!row.barTime) return '-';
  const intraday = !!row.timeframe && !['DAY', 'WEEK', 'MONTH'].includes(row.timeframe);
  return parseTime(row.barTime, intraday ? '{y}-{m}-{d} {h}:{i}' : '{y}-{m}-{d}') || '-';
}

// 周期列显示与查询下拉同源的汉字（字典 BarTimeframe：30M→30分钟、DAY→日线、WEEK→周线、MONTH→月线）
function formatTimeframe(value?: string): string {
  if (!value) return '-';
  return timeframeOptions.value.find((o: any) => o.value === value)?.label ?? value;
}

// ---- 每日盘口快照（PE/PB/换手率/股息率/市值） ----
const snapLoading = ref(false);
const snapTotal = ref(0);
const snapList = ref<any[]>([]);
const snapQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  instrumentId: undefined as number | string | undefined
});

async function getSnapList() {
  snapLoading.value = true;
  try {
    const res = await listMarketSnapshot(snapQuery);
    snapList.value = res.data?.rows ?? [];
    snapTotal.value = res.data?.total ?? 0;
  } finally {
    snapLoading.value = false;
  }
}

function snapQueryClick() {
  snapQuery.pageNum = 1;
  getSnapList();
}

async function getStateList() {
  stateLoading.value = true;
  try {
    const res = await listMarketState(stateQuery);
    stateList.value = res.data?.rows ?? [];
    stateTotal.value = res.data?.total ?? 0;
  } finally {
    stateLoading.value = false;
  }
}

async function getCapacityList() {
  capacityLoading.value = true;
  try {
    const res = await listCapacity(capacityQuery);
    capacityList.value = res.data?.rows ?? [];
    capacityTotal.value = res.data?.total ?? 0;
  } finally {
    capacityLoading.value = false;
  }
}

async function getFeatureList() {
  featureLoading.value = true;
  try {
    const res = await listFeature(featureQuery);
    featureList.value = res.data?.rows ?? [];
    featureTotal.value = res.data?.total ?? 0;
  } finally {
    featureLoading.value = false;
  }
}

async function getBarList() {
  barLoading.value = true;
  try {
    const params: MarketBarQuery = {
      pageNum: barQuery.pageNum,
      pageSize: barQuery.pageSize,
      timeframe: barQuery.timeframe || undefined,
      keyword: (barQuery.keyword ?? '').trim() || undefined,
      marketDomain: barQuery.marketDomain || undefined
    };
    // 日期区间防御：兼容清空动作产生的 null/undefined/[null,null] 等形态，只接受两个真实日期（设计 §7-5 精神）
    const range = barDateRange.value;
    if (Array.isArray(range) && range.length === 2 && range[0] && range[1]) {
      const [start, end] = range;
      if (start > end) {
        ElMessage.warning('起始日期不能晚于截止日期');
        return;
      }
      params.startTime = `${start}T00:00:00`;
      params.endTime = `${end}T23:59:59`;
    }
    const res = await listMarketBar(params);
    barList.value = res.data?.rows ?? [];
    barTotal.value = res.data?.total ?? 0;
  } catch (e: any) {
    // 查询失败不再静默：业务错误已由请求层提示，此处兜住参数/客户端异常（如清空后取值异常）
    if (!e?.config) {
      ElMessage.error('K线查询失败：' + (e?.message ?? '未知错误'));
    }
  } finally {
    barLoading.value = false;
  }
}

function stateQueryClick() {
  stateQuery.pageNum = 1;
  getStateList();
}

function capacityQueryClick() {
  capacityQuery.pageNum = 1;
  getCapacityList();
}

function featureQueryClick() {
  featureQuery.pageNum = 1;
  getFeatureList();
}

function barQueryClick() {
  barQuery.pageNum = 1;
  getBarList();
}

// ---- K线增量导入（§14.3 INCREMENTAL）----
const importVisible = ref(false);
const importing = ref(false);
const importForm = reactive<MarketBarForm>({
  instrumentId: undefined as unknown as number | string,
  timeframe: 'DAY',
  barTime: '',
  openPrice: undefined,
  highPrice: undefined,
  lowPrice: undefined,
  closePrice: undefined,
  source: 'MANUAL'
});

function handleImport() {
  importVisible.value = true;
}

async function submitImport() {
  if (!importForm.instrumentId) {
    ElMessage.warning('请先选择标的');
    return;
  }
  if (!importForm.barTime) {
    ElMessage.warning('请选择K线时间');
    return;
  }
  importing.value = true;
  try {
    await importMarketBar({ ...importForm });
    ElMessage.success('K线导入成功（已存在则幂等跳过）');
    importVisible.value = false;
    barQuery.pageNum = 1;
    getBarList();
  } finally {
    importing.value = false;
  }
}

onMounted(() => {
  loadInstrumentOptions();
  getStateList();
  getCapacityList();
  getFeatureList();
  getBarList();
});
</script>

<template>
  <div class="app-container">
    <el-tabs v-model="activeTab">
      <!-- 市场状态 -->
      <el-tab-pane label="市场状态" name="state">
        <el-form :inline="true" :model="stateQuery" class="search-form">
          <el-form-item label="标的">
            <el-select v-model="stateQuery.instrumentId" filterable clearable placeholder="标的（空=市场级）" style="width: 230px">
              <el-option v-for="inst in instrumentOptions" :key="inst.id" :label="`${inst.instrumentCode} ${inst.instrumentName || ''}`" :value="inst.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="stateQuery.stateCode" placeholder="全部" clearable style="width: 150px">
              <el-option v-for="opt in stateOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="stateQueryClick">查询</el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="stateLoading" :data="stateList" border>
          <el-table-column prop="marketLocalDate" label="市场本地日期" width="120" />
          <el-table-column prop="instrumentId" label="标的ID" width="160" />
          <el-table-column prop="stateCodeText" label="市场状态" width="120" />
          <el-table-column prop="stateReason" label="状态原因" min-width="200" show-overflow-tooltip />
          <el-table-column prop="createTime" label="创建时间" width="170" />
        </el-table>

        <el-pagination
          v-show="stateTotal > 0"
          v-model:current-page="stateQuery.pageNum"
          v-model:page-size="stateQuery.pageSize"
          :total="stateTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          class="pagination"
          @size-change="stateQueryClick"
          @current-change="getStateList"
        />
      </el-tab-pane>

      <!-- 容量评估 -->
      <el-tab-pane label="容量评估" name="capacity">
        <el-form :inline="true" :model="capacityQuery" class="search-form">
          <el-form-item label="标的">
            <el-select v-model="capacityQuery.instrumentId" filterable clearable placeholder="标的" style="width: 200px">
              <el-option v-for="inst in instrumentOptions" :key="inst.id" :label="`${inst.instrumentCode} ${inst.instrumentName || ''}`" :value="inst.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="容量状态">
            <el-select v-model="capacityQuery.capacityStatus" placeholder="全部" clearable style="width: 150px">
              <el-option v-for="opt in capacityStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="capacityQueryClick">查询</el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="capacityLoading" :data="capacityList" border>
          <el-table-column prop="assessDate" label="评估日期" width="120" />
          <el-table-column prop="instrumentId" label="标的ID" width="160" />
          <el-table-column prop="capacityStatusText" label="容量状态" width="110" />
          <el-table-column prop="avgTurnover" label="日均成交额" width="130" />
          <el-table-column prop="turnoverRate" label="换手率" width="100" />
          <el-table-column prop="plannedRatio" label="计划占比" width="100" />
          <el-table-column prop="slippageEstimate" label="预计滑点" width="100" />
          <el-table-column prop="detail" label="明细" min-width="180" show-overflow-tooltip />
        </el-table>

        <el-pagination
          v-show="capacityTotal > 0"
          v-model:current-page="capacityQuery.pageNum"
          v-model:page-size="capacityQuery.pageSize"
          :total="capacityTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          class="pagination"
          @size-change="capacityQueryClick"
          @current-change="getCapacityList"
        />
      </el-tab-pane>

      <!-- 量价特征 -->
      <el-tab-pane label="量价特征" name="feature">
        <el-form :inline="true" :model="featureQuery" class="search-form">
          <el-form-item label="标的">
            <el-select v-model="featureQuery.instrumentId" filterable clearable placeholder="标的" style="width: 200px">
              <el-option v-for="inst in instrumentOptions" :key="inst.id" :label="`${inst.instrumentCode} ${inst.instrumentName || ''}`" :value="inst.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="周期">
            <el-select v-model="featureQuery.timeframe" placeholder="全部" clearable style="width: 140px">
              <el-option v-for="opt in timeframeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="featureQueryClick">查询</el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="featureLoading" :data="featureList" border>
          <el-table-column prop="marketLocalDate" label="市场本地日期" width="120" />
          <el-table-column prop="instrumentId" label="标的ID" width="160" />
          <el-table-column prop="timeframe" label="周期" width="80">
            <template #default="scope">{{ formatTimeframe(scope.row.timeframe) }}</template>
          </el-table-column>
          <el-table-column prop="featureDefinitionVersion" label="特征版本" width="110" />
          <el-table-column prop="returnValue" label="收益" width="100" />
          <el-table-column prop="volatility" label="波动" width="100" />
          <el-table-column prop="relativeStrength" label="相对强弱" width="100" />
          <el-table-column prop="volumePercentile" label="成交量分位" width="110" />
          <el-table-column prop="pricePosition" label="价格位置" width="100" />
        </el-table>

        <el-pagination
          v-show="featureTotal > 0"
          v-model:current-page="featureQuery.pageNum"
          v-model:page-size="featureQuery.pageSize"
          :total="featureTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          class="pagination"
          @size-change="featureQueryClick"
          @current-change="getFeatureList"
        />
      </el-tab-pane>

      <!-- K线 -->
      <el-tab-pane label="K线" name="bar">
        <el-form :inline="true" :model="barQuery" class="search-form">
          <el-form-item label="标的">
            <el-input v-model="barQuery.keyword" placeholder="标的代码/名称" clearable style="width: 200px" @keyup.enter="barQueryClick" />
          </el-form-item>
          <el-form-item label="所属市场">
            <el-select v-model="barQuery.marketDomain" placeholder="全部" clearable style="width: 150px">
              <el-option v-for="opt in marketDomainOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="周期">
            <el-select v-model="barQuery.timeframe" placeholder="全部" clearable style="width: 140px">
              <el-option v-for="opt in timeframeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="起止时间">
            <el-date-picker v-model="barDateRange" type="daterange" value-format="YYYY-MM-DD" start-placeholder="起始日期" end-placeholder="截止日期" style="width: 240px" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="barQueryClick">查询</el-button>
            <el-button v-hasPermi="['quant:kline:import']" type="warning" @click="handleImport">导入K线</el-button>
          </el-form-item>
        </el-form>

        <el-table v-loading="barLoading" :data="barList" border>
          <el-table-column prop="barTime" label="K线时间" min-width="150" show-overflow-tooltip>
            <template #default="scope">{{ formatBarTime(scope.row) }}</template>
          </el-table-column>
          <el-table-column prop="instrumentCode" label="标的代码" min-width="130" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.instrumentCode || '-' }}</template>
          </el-table-column>
          <el-table-column prop="instrumentName" label="标的名称" min-width="130" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.instrumentName || '-' }}</template>
          </el-table-column>
          <el-table-column prop="marketLabel" label="所属市场" min-width="110" show-overflow-tooltip>
            <template #default="scope">{{ scope.row.marketLabel || '-' }}</template>
          </el-table-column>
          <el-table-column prop="timeframe" label="周期" width="80">
            <template #default="scope">{{ formatTimeframe(scope.row.timeframe) }}</template>
          </el-table-column>
          <el-table-column prop="openPrice" label="开盘" min-width="130" show-overflow-tooltip />
          <el-table-column prop="highPrice" label="最高" min-width="130" show-overflow-tooltip />
          <el-table-column prop="lowPrice" label="最低" min-width="130" show-overflow-tooltip />
          <el-table-column prop="closePrice" label="收盘" min-width="130" show-overflow-tooltip />
          <el-table-column prop="volume" label="成交量" min-width="190" show-overflow-tooltip />
          <el-table-column prop="turnover" label="成交额(万元)" min-width="205" show-overflow-tooltip />
          <el-table-column label="来源" width="100">
            <template #default="scope">{{ sourceCatalogLabel(scope.row.source) }}</template>
          </el-table-column>
        </el-table>

        <el-pagination
          v-show="barTotal > 0"
          v-model:current-page="barQuery.pageNum"
          v-model:page-size="barQuery.pageSize"
          :total="barTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          class="pagination"
          @size-change="barQueryClick"
          @current-change="getBarList"
        />
      </el-tab-pane>

      <el-tab-pane label="每日盘口快照（估值/股息率）" name="snapshot">
        <el-form :inline="true" :model="snapQuery" class="search-form">
          <el-form-item label="标的">
            <el-select v-model="snapQuery.instrumentId" filterable clearable placeholder="全部" style="width: 220px">
              <el-option v-for="inst in instrumentOptions" :key="inst.id" :label="`${inst.instrumentCode} ${inst.instrumentName || ''}`" :value="inst.id" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="snapQueryClick">查询</el-button>
          </el-form-item>
        </el-form>
        <el-table v-loading="snapLoading" :data="snapList" border>
          <el-table-column prop="instrumentCode" label="标的代码" width="120" />
          <el-table-column prop="instrumentName" label="标的名称" min-width="140" />
          <el-table-column prop="tradeDate" label="交易日" width="120" />
          <el-table-column prop="peTtm" label="PE(TTM)" width="110" />
          <el-table-column prop="pe" label="PE" width="100" />
          <el-table-column prop="pb" label="PB" width="100" />
          <el-table-column prop="dvRatio" label="股息率(%)" width="110" />
          <el-table-column prop="turnoverRate" label="换手率(%)" width="110" />
          <el-table-column prop="totalMv" label="总市值" width="130" />
        </el-table>
        <el-pagination
          v-show="snapTotal > 0"
          v-model:current-page="snapQuery.pageNum"
          v-model:page-size="snapQuery.pageSize"
          :total="snapTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          class="pagination"
          @size-change="snapQueryClick"
          @current-change="getSnapList"
        />
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="importVisible" title="K线增量导入" width="560px" append-to-body>
      <el-form :model="importForm" label-width="100px">
        <el-form-item label="标的" required>
          <el-select v-model="importForm.instrumentId" filterable clearable placeholder="请选择标的" style="width: 100%">
            <el-option v-for="inst in instrumentOptions" :key="inst.id" :label="`${inst.instrumentCode} ${inst.instrumentName || ''}`" :value="inst.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="周期" required>
          <el-select v-model="importForm.timeframe" style="width: 100%">
            <el-option v-for="opt in timeframeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="K线时间" required>
          <el-date-picker v-model="importForm.barTime" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" placeholder="选择K线时间" style="width: 100%" />
        </el-form-item>
        <el-form-item label="开盘价" required>
          <el-input-number v-model="importForm.openPrice" :precision="4" :min="0" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="最高价" required>
          <el-input-number v-model="importForm.highPrice" :precision="4" :min="0" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="最低价" required>
          <el-input-number v-model="importForm.lowPrice" :precision="4" :min="0" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="收盘价" required>
          <el-input-number v-model="importForm.closePrice" :precision="4" :min="0" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="成交量">
          <el-input-number v-model="importForm.volume" :precision="2" :min="0" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="成交额(万元)">
          <el-input-number v-model="importForm.turnover" :precision="2" :min="0" controls-position="right" style="width: 100%" />
          <div class="unit-hint">全系统成交额统一「万元」，请勿填「元」</div>
        </el-form-item>
        <el-form-item label="来源">
          <el-select v-model="importForm.source" style="width: 100%">
            <el-option v-for="opt in sourceOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="importVisible = false">取消</el-button>
        <el-button type="primary" :loading="importing" @click="submitImport">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.search-form {
  margin-bottom: 10px;
}

.unit-hint {
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
}
.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
</style>