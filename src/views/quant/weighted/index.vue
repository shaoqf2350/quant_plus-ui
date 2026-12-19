<template>
  <div class="app-container">
    <!-- 口径提示：必须让使用者知道这是本系统合成的值，不是平台原生加权 -->
    <el-alert type="warning" :closable="false" show-icon class="page-alert">
      <template #title>
        本页数值由<strong>本系统按持仓量加权合成</strong>（source=<code>DERIVED_WEIGHTED</code>，
        算法 <code>{{ algorithm?.version || 'weighted-oi-v1' }}</code>），
        <strong>不是任何平台的原生加权值</strong>，与 9999 主连也不是同一口径（本序列不做跨日换月链接）。
      </template>
    </el-alert>

    <!-- 算法说明 -->
    <el-card shadow="never" class="page-card">
      <template #header>
        <div class="card-header">
          <span>合成算法</span>
          <el-tag size="small" type="info">版本 {{ algorithm?.version }}</el-tag>
        </div>
      </template>
      <el-descriptions :column="2" border size="small">
        <el-descriptions-item label="加权方式">{{ algorithm?.weight }}</el-descriptions-item>
        <el-descriptions-item label="计算公式">{{ algorithm?.formula }}</el-descriptions-item>
        <el-descriptions-item label="排除规则">{{ algorithm?.excludes }}</el-descriptions-item>
        <el-descriptions-item label="不做的近似">{{ algorithm?.notLinked }}</el-descriptions-item>
        <el-descriptions-item label="成交额单位">{{ algorithm?.turnoverUnit }}</el-descriptions-item>
        <el-descriptions-item label="品种交易所">
          <el-tag
            v-for="(venue, product) in algorithm?.productExchange || {}"
            :key="product"
            size="small"
            class="venue-tag"
          >
            {{ product }}: {{ venue }}
          </el-tag>
        </el-descriptions-item>
      </el-descriptions>
    </el-card>

    <!-- 查询条件 -->
    <el-card shadow="never" class="page-card">
      <el-form :model="query" inline>
        <el-form-item label="标的代码">
          <el-input v-model="query.instrumentCode" placeholder="如 RB8888" clearable style="width: 140px" />
        </el-form-item>
        <el-form-item label="周期">
          <el-select v-model="query.timeframe" placeholder="全部" clearable style="width: 110px">
            <el-option label="日线" value="DAY" />
            <el-option label="周线" value="WEEK" />
            <el-option label="月线" value="MONTH" />
          </el-select>
        </el-form-item>
        <el-form-item label="交易日">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            value-format="YYYYMMDD"
            start-placeholder="起"
            end-placeholder="止"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="handleQuery">查询</el-button>
          <el-button :icon="Refresh" @click="resetQuery">重置</el-button>
          <el-button
            v-hasPermi="['quant:weighted:rebuild']"
            type="success"
            :icon="RefreshRight"
            @click="openRebuild"
          >
            重算
          </el-button>
          <el-button
            v-hasPermi="['quant:weighted:verify']"
            type="warning"
            :icon="CircleCheck"
            @click="openVerify"
          >
            校验
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 明细 -->
    <el-card shadow="never" class="page-card">
      <el-table :data="list" v-loading="loading" border size="small">
        <el-table-column prop="instrumentCode" label="标的" width="110" />
        <el-table-column prop="instrumentName" label="名称" width="130" show-overflow-tooltip />
        <el-table-column prop="tradeDate" label="交易日" width="110" />
        <el-table-column prop="open" label="开" width="120" align="right" />
        <el-table-column prop="high" label="高" width="120" align="right" />
        <el-table-column prop="low" label="低" width="120" align="right" />
        <el-table-column prop="close" label="收" width="120" align="right" />
        <el-table-column prop="volume" label="成交量(手)" width="140" align="right" />
        <el-table-column prop="openInterest" label="持仓量(手)" width="150" align="right" />
        <el-table-column prop="turnover" label="成交额(万元)" width="150" align="right" />
        <el-table-column prop="algorithmVersion" label="算法版本" width="140" show-overflow-tooltip />
        <el-table-column prop="source" label="来源" width="160" show-overflow-tooltip />
      </el-table>
      <el-pagination
        v-model:current-page="query.pageNum"
        v-model:page-size="query.pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        class="page-pagination"
        @size-change="loadList"
        @current-change="loadList"
      />
    </el-card>

    <!-- 重算对话框 -->
    <el-dialog v-model="rebuildVisible" title="加权重算" width="560px">
      <el-alert type="info" :closable="false" show-icon class="dialog-alert">
        从交易所官网抓取<strong>全部在市合约</strong>日行情，按持仓量横截面加权。
        逐日抓取，区间越长越慢；非交易日自动跳过并计数。
      </el-alert>
      <el-form :model="rebuildForm" :rules="rebuildRules" ref="rebuildRef" label-width="100px">
        <el-form-item label="品种代码" prop="productCode">
          <el-select v-model="rebuildForm.productCode" placeholder="选择品种" style="width: 100%">
            <el-option
              v-for="(venue, product) in algorithm?.productExchange || {}"
              :key="product"
              :label="`${product}（${venue}）`"
              :value="product"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="模式">
          <el-radio-group v-model="rebuildMode">
            <el-radio value="single">单日</el-radio>
            <el-radio value="range">区间</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="rebuildMode === 'single'" label="交易日" prop="tradeDate">
          <el-input v-model="rebuildForm.tradeDate" placeholder="yyyyMMdd" />
        </el-form-item>
        <template v-else>
          <el-form-item label="起始日期" prop="begDate">
            <el-input v-model="rebuildForm.begDate" placeholder="yyyyMMdd" />
          </el-form-item>
          <el-form-item label="结束日期" prop="endDate">
            <el-input v-model="rebuildForm.endDate" placeholder="yyyyMMdd" />
          </el-form-item>
        </template>
      </el-form>
      <div v-if="rebuildResult" class="result-box">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="动作">{{ rebuildResult.writeAction }}</el-descriptions-item>
          <el-descriptions-item label="参与合约">{{ rebuildResult.usedContracts }}</el-descriptions-item>
          <el-descriptions-item label="排除合约">{{ rebuildResult.excludedContracts }}</el-descriptions-item>
          <el-descriptions-item label="加权收盘">{{ rebuildResult.close }}</el-descriptions-item>
          <el-descriptions-item label="成交量">{{ rebuildResult.volume }}</el-descriptions-item>
          <el-descriptions-item label="持仓量">{{ rebuildResult.openInterest }}</el-descriptions-item>
          <el-descriptions-item label="合约范围" :span="2">
            {{ rebuildResult.minContract }} ~ {{ rebuildResult.maxContract }}
          </el-descriptions-item>
        </el-descriptions>
      </div>
      <div v-if="batchResult" class="result-box">
        <el-descriptions :column="3" border size="small">
          <el-descriptions-item label="新增">{{ batchResult.inserted }}</el-descriptions-item>
          <el-descriptions-item label="重算">{{ batchResult.rebuilt }}</el-descriptions-item>
          <el-descriptions-item label="未变">{{ batchResult.unchanged }}</el-descriptions-item>
          <el-descriptions-item label="非交易日">{{ batchResult.noTradingDay }}</el-descriptions-item>
          <el-descriptions-item label="失败">{{ batchResult.failed }}</el-descriptions-item>
          <el-descriptions-item label="算法版本">{{ batchResult.algorithmVersion }}</el-descriptions-item>
        </el-descriptions>
        <el-alert
          v-if="batchResult.failed > 0"
          type="error"
          :closable="false"
          class="dialog-alert"
          style="margin-top: 10px"
        >
          <div v-for="(d, i) in batchResult.failedDetails.slice(0, 5)" :key="i">{{ d }}</div>
        </el-alert>
      </div>
      <template #footer>
        <el-button @click="rebuildVisible = false">关闭</el-button>
        <el-button type="primary" :loading="rebuilding" @click="submitRebuild">执行</el-button>
      </template>
    </el-dialog>

    <!-- 校验对话框 -->
    <el-dialog v-model="verifyVisible" title="加权校验" width="560px">
      <el-alert type="info" :closable="false" show-icon class="dialog-alert">
        用交易所全合约<strong>重新算一遍</strong>，再与库内已存值比对。
        用于发现算法漂移或数据被误改；相对误差在容差内视为一致。
      </el-alert>
      <el-form :model="verifyForm" :rules="verifyRules" ref="verifyRef" label-width="100px">
        <el-form-item label="品种代码" prop="productCode">
          <el-select v-model="verifyForm.productCode" placeholder="选择品种" style="width: 100%">
            <el-option
              v-for="(venue, product) in algorithm?.productExchange || {}"
              :key="product"
              :label="`${product}（${venue}）`"
              :value="product"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="交易日" prop="tradeDate">
          <el-input v-model="verifyForm.tradeDate" placeholder="yyyyMMdd" />
        </el-form-item>
        <el-form-item label="容差">
          <el-input v-model="verifyForm.tolerance" placeholder="默认 0.0001（万分之一）" />
        </el-form-item>
      </el-form>
      <div v-if="verifyResult" class="result-box">
        <el-alert
          :type="verifyResult.consistent ? 'success' : 'error'"
          :closable="false"
          show-icon
          :title="verifyResult.consistent ? '一致' : '不一致'"
        >
          <div>{{ verifyResult.detail }}</div>
          <div class="verify-line">库内收盘：{{ verifyResult.storedClose ?? '—' }}</div>
          <div class="verify-line">复算收盘：{{ verifyResult.recomputedClose }}</div>
          <div class="verify-line">最大相对误差：{{ verifyResult.maxRelativeError ?? '—' }}</div>
          <div class="verify-line">参与/排除合约：{{ verifyResult.usedContracts }} / {{ verifyResult.excludedContracts }}</div>
          <div class="verify-line">{{ verifyResult.note }}</div>
        </el-alert>
      </div>
      <template #footer>
        <el-button @click="verifyVisible = false">关闭</el-button>
        <el-button type="primary" :loading="verifying" @click="submitVerify">校验</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup name="QuantWeighted" lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { CircleCheck, Refresh, RefreshRight, Search } from '@element-plus/icons-vue';
import {
  getWeightedAlgorithm,
  listWeighted,
  rebuildWeighted,
  rebuildWeightedRange,
  verifyWeighted
} from '@/api/quant/data/weighted';
import type {
  WeightedAlgorithmVO,
  WeightedBarVO,
  WeightedBatchResultVO,
  WeightedQuery,
  WeightedRebuildResultVO,
  WeightedVerifyVO
} from '@/api/quant/data/weighted';

const loading = ref(false);
const list = ref<WeightedBarVO[]>([]);
const total = ref(0);
const algorithm = ref<WeightedAlgorithmVO | null>(null);
const dateRange = ref<[string, string] | null>(null);

const query = reactive<WeightedQuery>({
  pageNum: 1,
  pageSize: 20,
  instrumentCode: '',
  timeframe: ''
});

const loadAlgorithm = async () => {
  const res = await getWeightedAlgorithm();
  algorithm.value = res.data;
};

const loadList = async () => {
  loading.value = true;
  try {
    const params: WeightedQuery = { ...query };
    if (dateRange.value && dateRange.value.length === 2) {
      params.begDate = dateRange.value[0];
      params.endDate = dateRange.value[1];
    }
    const res = await listWeighted(params);
    list.value = res.data.rows ?? [];
    total.value = res.data.total ?? 0;
  } finally {
    loading.value = false;
  }
};

const handleQuery = () => {
  query.pageNum = 1;
  loadList();
};

const resetQuery = () => {
  query.instrumentCode = '';
  query.timeframe = '';
  query.pageNum = 1;
  dateRange.value = null;
  loadList();
};

// ---- 重算 ----
const rebuildVisible = ref(false);
const rebuilding = ref(false);
const rebuildMode = ref<'single' | 'range'>('single');
const rebuildRef = ref();
const rebuildResult = ref<WeightedRebuildResultVO | null>(null);
const batchResult = ref<WeightedBatchResultVO | null>(null);
const rebuildForm = reactive({
  productCode: 'RB',
  tradeDate: '',
  begDate: '',
  endDate: ''
});
const rebuildRules = {
  productCode: [{ required: true, message: '请选择品种', trigger: 'change' }]
};

const openRebuild = () => {
  rebuildResult.value = null;
  batchResult.value = null;
  rebuildVisible.value = true;
};

const submitRebuild = async () => {
  rebuilding.value = true;
  try {
    if (rebuildMode.value === 'single') {
      const res = await rebuildWeighted({
        productCode: rebuildForm.productCode,
        tradeDate: rebuildForm.tradeDate
      });
      rebuildResult.value = res.data;
      ElMessage.success('单日重算完成');
    } else {
      const res = await rebuildWeightedRange({
        productCode: rebuildForm.productCode,
        begDate: rebuildForm.begDate,
        endDate: rebuildForm.endDate
      });
      batchResult.value = res.data;
      ElMessage.success(
        `区间重算完成：新增 ${res.data.inserted}，非交易日 ${res.data.noTradingDay}，失败 ${res.data.failed}`
      );
    }
    await loadList();
  } finally {
    rebuilding.value = false;
  }
};

// ---- 校验 ----
const verifyVisible = ref(false);
const verifying = ref(false);
const verifyRef = ref();
const verifyResult = ref<WeightedVerifyVO | null>(null);
const verifyForm = reactive({
  productCode: 'RB',
  tradeDate: '',
  tolerance: ''
});
const verifyRules = {
  productCode: [{ required: true, message: '请选择品种', trigger: 'change' }],
  tradeDate: [{ required: true, message: '交易日不能为空', trigger: 'blur' }]
};

const openVerify = () => {
  verifyResult.value = null;
  verifyVisible.value = true;
};

const submitVerify = async () => {
  await verifyRef.value?.validate();
  verifying.value = true;
  try {
    const res = await verifyWeighted({
      productCode: verifyForm.productCode,
      tradeDate: verifyForm.tradeDate,
      tolerance: verifyForm.tolerance || undefined
    });
    verifyResult.value = res.data;
    if (res.data.consistent) {
      ElMessage.success('校验通过');
    } else {
      ElMessage.warning('校验不一致，请查看详情');
    }
  } finally {
    verifying.value = false;
  }
};

onMounted(async () => {
  await loadAlgorithm();
  await loadList();
});
</script>

<style scoped>
.page-alert {
  margin-bottom: 12px;
}
.page-card {
  margin-bottom: 12px;
}
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.page-pagination {
  margin-top: 12px;
  justify-content: flex-end;
}
.venue-tag {
  margin-right: 6px;
  margin-bottom: 4px;
}
.dialog-alert {
  margin-bottom: 14px;
}
.result-box {
  margin-top: 12px;
}
.verify-line {
  margin-top: 6px;
  font-size: 13px;
}
</style>
