<template>
  <div class="app-container">
    <!-- 口径提示：这一页的价格是复权价，不是真实成交价。必须让使用者第一眼看到。 -->
    <el-alert type="warning" :closable="false" show-icon class="page-alert">
      <template #title>
        本页为<strong>复权行情</strong>（前复权 qfq / 后复权 hfq），与「不复权」行情分表存储。
        复权价由复权因子推算，<strong>不可当作真实成交价使用</strong>；不复权行情请到「盘口与K线数据」查看。
      </template>
    </el-alert>

    <!-- 汇总：每个口径/来源各有多少行、覆盖到哪 -->
    <el-card shadow="never" class="page-card">
      <template #header>
        <div class="card-header">
          <span>口径覆盖汇总</span>
          <el-button :icon="Refresh" circle size="small" @click="loadSummary" />
        </div>
      </template>
      <el-table :data="summary" size="small" v-loading="summaryLoading" empty-text="暂无复权数据">
        <el-table-column prop="adjustFlag" label="复权口径" width="110">
          <template #default="{ row }">
            <el-tag :type="row.adjustFlag === 'qfq' ? 'primary' : 'success'" size="small">
              {{ row.adjustFlag === 'qfq' ? '前复权' : '后复权' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="source" label="来源" width="120" />
        <el-table-column prop="timeframe" label="周期" width="90" />
        <el-table-column prop="barCount" label="行数" width="100" align="right" />
        <el-table-column prop="minBarDate" label="最早" width="130" />
        <el-table-column prop="maxBarDate" label="最新" width="130" />
      </el-table>
    </el-card>

    <!-- 查询条件 -->
    <el-card shadow="never" class="page-card">
      <el-form :model="query" inline>
        <el-form-item label="标的代码">
          <el-input v-model="query.instrumentCode" placeholder="如 600000" clearable style="width: 130px" />
        </el-form-item>
        <el-form-item label="复权口径">
          <el-select v-model="query.adjustFlag" placeholder="全部" clearable style="width: 120px">
            <el-option label="前复权 qfq" value="qfq" />
            <el-option label="后复权 hfq" value="hfq" />
          </el-select>
        </el-form-item>
        <el-form-item label="来源">
          <el-input v-model="query.source" placeholder="如 TENCENT" clearable style="width: 130px" />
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
            v-hasPermi="['quant:adjusted:collect']"
            type="success"
            :icon="Download"
            @click="openCollect"
          >
            采集复权
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 明细 -->
    <el-card shadow="never" class="page-card">
      <el-table :data="list" v-loading="loading" border size="small">
        <el-table-column prop="instrumentCode" label="标的" width="100" />
        <el-table-column prop="instrumentName" label="名称" width="130" show-overflow-tooltip />
        <el-table-column prop="tradeDate" label="交易日" width="110" />
        <el-table-column label="口径" width="90">
          <template #default="{ row }">
            <el-tag :type="row.adjustFlag === 'qfq' ? 'primary' : 'success'" size="small">
              {{ row.adjustFlag === 'qfq' ? '前复权' : '后复权' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="open" label="开" width="110" align="right" />
        <el-table-column prop="high" label="高" width="110" align="right" />
        <el-table-column prop="low" label="低" width="110" align="right" />
        <el-table-column prop="close" label="收" width="110" align="right" />
        <el-table-column prop="volume" label="成交量(股)" width="140" align="right" />
        <el-table-column prop="adjustFactor" label="复权因子" width="120" align="right">
          <template #default="{ row }">
            <span :class="{ 'text-muted': row.adjustFactor == null }">
              {{ row.adjustFactor ?? '—' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="baseBarPkId" label="基准行ID" width="140">
          <template #default="{ row }">
            <span :class="{ 'text-muted': row.baseBarPkId == null }">
              {{ row.baseBarPkId ?? '—' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="source" label="来源" width="110" />
        <el-table-column prop="pitVersion" label="算法版本" width="130" show-overflow-tooltip />
        <el-table-column label="操作" width="80" fixed="right">
          <template #default="{ row }">
            <el-button
              v-hasPermi="['quant:adjusted:remove']"
              link
              type="danger"
              @click="handleDelete(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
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

    <!-- 采集对话框 -->
    <el-dialog v-model="collectVisible" title="采集复权行情" width="520px">
      <el-alert type="info" :closable="false" show-icon class="dialog-alert">
        复权数据写入独立表 <code>quantpf_market_bar_adjusted</code>，
        <strong>不会改动不复权主表</strong>。成交量单位统一为「股」（源为手时自动 ×100）。
      </el-alert>
      <el-form :model="collectForm" :rules="collectRules" ref="collectRef" label-width="110px">
        <el-form-item label="标的代码" prop="instrumentCode">
          <el-input v-model="collectForm.instrumentCode" placeholder="如 600000" />
        </el-form-item>
        <el-form-item label="交易所">
          <el-select v-model="collectForm.exchangeCode" clearable placeholder="可空" style="width: 100%">
            <el-option label="上交所 SSE" value="SSE" />
            <el-option label="深交所 SZSE" value="SZSE" />
          </el-select>
        </el-form-item>
        <el-form-item label="腾讯代码" prop="symbol">
          <el-input v-model="collectForm.symbol" placeholder="如 sh600000 / sz000333" />
        </el-form-item>
        <el-form-item label="复权口径" prop="adjust">
          <el-radio-group v-model="collectForm.adjust">
            <el-radio value="qfq">前复权 qfq</el-radio>
            <el-radio value="hfq">后复权 hfq</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="起始日期" prop="begDate">
          <el-input v-model="collectForm.begDate" placeholder="yyyyMMdd" />
        </el-form-item>
        <el-form-item label="结束日期" prop="endDate">
          <el-input v-model="collectForm.endDate" placeholder="yyyyMMdd" />
        </el-form-item>
        <el-form-item label="条数上限">
          <el-input-number v-model="collectForm.count" :min="1" :max="640" />
          <div class="form-tip">腾讯单次最多 640 根，更长区间请分批</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="collectVisible = false">取消</el-button>
        <el-button type="primary" :loading="collecting" @click="submitCollect">开始采集</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup name="QuantAdjusted" lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Download, Refresh, Search } from '@element-plus/icons-vue';
import {
  collectAdjusted,
  delAdjusted,
  listAdjusted,
  summaryAdjusted
} from '@/api/quant/data/adjusted';
import type {
  AdjustedBarVO,
  AdjustedCollectForm,
  AdjustedQuery,
  AdjustedSummaryVO
} from '@/api/quant/data/adjusted';

const loading = ref(false);
const summaryLoading = ref(false);
const list = ref<AdjustedBarVO[]>([]);
const summary = ref<AdjustedSummaryVO[]>([]);
const total = ref(0);
const dateRange = ref<[string, string] | null>(null);

const query = reactive<AdjustedQuery>({
  pageNum: 1,
  pageSize: 20,
  instrumentCode: '',
  adjustFlag: '',
  source: '',
  timeframe: ''
});

const loadList = async () => {
  loading.value = true;
  try {
    const params: AdjustedQuery = { ...query };
    if (dateRange.value && dateRange.value.length === 2) {
      params.begDate = dateRange.value[0];
      params.endDate = dateRange.value[1];
    }
    const res = await listAdjusted(params);
    list.value = res.data.rows ?? [];
    total.value = res.data.total ?? 0;
  } finally {
    loading.value = false;
  }
};

const loadSummary = async () => {
  summaryLoading.value = true;
  try {
    const res = await summaryAdjusted();
    summary.value = res.data ?? [];
  } finally {
    summaryLoading.value = false;
  }
};

const handleQuery = () => {
  query.pageNum = 1;
  loadList();
};

const resetQuery = () => {
  query.instrumentCode = '';
  query.adjustFlag = '';
  query.source = '';
  query.timeframe = '';
  query.pageNum = 1;
  dateRange.value = null;
  loadList();
};

// ---- 采集 ----
const collectVisible = ref(false);
const collecting = ref(false);
const collectRef = ref();
const collectForm = reactive<AdjustedCollectForm>({
  instrumentCode: '',
  exchangeCode: '',
  symbol: '',
  adjust: 'qfq',
  begDate: '',
  endDate: '',
  count: 640
});

const collectRules = {
  instrumentCode: [{ required: true, message: '标的代码不能为空', trigger: 'blur' }],
  symbol: [{ required: true, message: '腾讯代码不能为空', trigger: 'blur' }],
  adjust: [{ required: true, message: '请选择复权口径', trigger: 'change' }],
  begDate: [{ required: true, message: '起始日期不能为空', trigger: 'blur' }],
  endDate: [{ required: true, message: '结束日期不能为空', trigger: 'blur' }]
};

const openCollect = () => {
  collectVisible.value = true;
};

const submitCollect = async () => {
  await collectRef.value?.validate();
  collecting.value = true;
  try {
    const res = await collectAdjusted({ ...collectForm });
    const d = res.data;
    ElMessage.success(
      `采集完成：抓取 ${d.fetched} 根，新增 ${d.inserted} 根，跳过重复 ${d.skippedDuplicates} 根`
    );
    collectVisible.value = false;
    await Promise.all([loadList(), loadSummary()]);
  } finally {
    collecting.value = false;
  }
};

const handleDelete = async (row: AdjustedBarVO | Record<string, any>) => {
  await ElMessageBox.confirm(
    `确认删除 ${row.instrumentCode} ${row.tradeDate} 的${row.adjustFlag === 'qfq' ? '前' : '后'}复权行？\n` +
      '只删除复权表数据，不影响不复权主表。',
    '删除确认',
    { type: 'warning' }
  );
  await delAdjusted(row.pkId);
  ElMessage.success('已删除');
  await Promise.all([loadList(), loadSummary()]);
};

onMounted(() => {
  loadList();
  loadSummary();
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
.text-muted {
  color: var(--el-text-color-placeholder);
}
.dialog-alert {
  margin-bottom: 14px;
}
.form-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}
</style>
