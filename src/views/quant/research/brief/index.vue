<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus';
import { computed, onMounted, reactive, ref } from 'vue';
import type { BriefReferenceLink, NewsBriefQuery, NewsBriefVO } from '@/api/quant/research/types';
import { getNewsBrief, listNewsBrief, publishNewsBrief, withdrawNewsBrief } from '@/api/quant/research';
import { useDict } from '@/composables/useDict';

// 枚举下拉统一走后端字典接口（事实源在后端，禁止前端硬编码）
const { options: categoryOptions, labelOf: categoryLabel } = useDict('BriefCategory');
const { options: publishStatusOptions } = useDict('BriefPublishStatus');

// ---- 历史速递查询（默认已发布，不提供生成入口） ----
const loading = ref(false);
const total = ref(0);
const list = ref<NewsBriefVO[]>([]);
const query = reactive<NewsBriefQuery>({
  pageNum: 1,
  pageSize: 10,
  briefDate: '',
  category: '',
  publishStatus: 'PUBLISHED'
});

async function getList() {
  loading.value = true;
  try {
    const res = await listNewsBrief(query);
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
  query.briefDate = '';
  query.category = '';
  query.publishStatus = 'PUBLISHED';
  queryClick();
}

// ---- 详情抽屉 ----
const detailVisible = ref(false);
const detailLoading = ref(false);
const detail = ref<NewsBriefVO>({} as NewsBriefVO);

async function handleDetail(row: Partial<NewsBriefVO>) {
  detailVisible.value = true;
  detailLoading.value = true;
  detail.value = {} as NewsBriefVO;
  try {
    const res = await getNewsBrief(row.pkId!);
    detail.value = res.data ?? ({} as NewsBriefVO);
  } finally {
    detailLoading.value = false;
  }
}

// 参考链接：JSON 字符串解析为可点击列表，解析失败降级显示原文（判空防御）
const referenceLinkList = computed<BriefReferenceLink[] | undefined>(() => {
  const raw = detail.value?.referenceLinks;
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BriefReferenceLink[]) : undefined;
  } catch {
    return undefined;
  }
});

// 标签（逗号分隔字符串 → 数组）
const tagList = computed<string[]>(() => {
  const raw = detail.value?.tags;
  if (!raw) return [];
  return raw
    .split(',')
    .map(t => t.trim())
    .filter(t => t.length > 0);
});

// ---- 发布 / 撤回（quant:research:brief:publish） ----
async function handlePublish(row: Partial<NewsBriefVO>) {
  try {
    await ElMessageBox.confirm(`确认发布速递「${row.title ?? row.newsCode ?? ''}」吗？发布后对普通用户可见。`, '提示', {
      type: 'warning'
    });
  } catch {
    return;
  }
  try {
    await publishNewsBrief(row.pkId!);
    ElMessage.success('发布成功');
    getList();
    if (detailVisible.value && detail.value?.pkId === row.pkId) {
      handleDetail(row);
    }
  } catch {
    // 错误提示由请求拦截器统一处理
  }
}

const withdrawVisible = ref(false);
const withdrawRow = ref<NewsBriefVO>({} as NewsBriefVO);
const withdrawReason = ref('');

function handleWithdrawOpen(row: Partial<NewsBriefVO>) {
  withdrawRow.value = row as NewsBriefVO;
  withdrawReason.value = '';
  withdrawVisible.value = true;
}

async function submitWithdraw() {
  if (!withdrawReason.value.trim()) {
    ElMessage.warning('请填写撤回理由（必填留痕）');
    return;
  }
  try {
    await withdrawNewsBrief(withdrawRow.value.pkId, { reason: withdrawReason.value.trim() });
    ElMessage.success('已撤回');
    withdrawVisible.value = false;
    getList();
    if (detailVisible.value && detail.value?.pkId === withdrawRow.value.pkId) {
      handleDetail(withdrawRow.value);
    }
  } catch {
    // 错误提示由请求拦截器统一处理
  }
}

// 发布状态 Tag 颜色（仅视觉区分，文案以后端 publishStatusText/字典为准）
function publishTagType(status?: string): 'success' | 'info' | 'warning' {
  if (status === 'PUBLISHED') return 'success';
  if (status === 'WITHDRAWN') return 'warning';
  return 'info';
}

onMounted(() => {
  getList();
});
</script>

<template>
  <div class="app-container">
    <el-form :inline="true" :model="query" class="search-form">
      <el-form-item label="速递日期">
        <el-date-picker
          v-model="query.briefDate"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="选择日期"
          :clearable="true"
          style="width: 160px"
        />
      </el-form-item>
      <el-form-item label="分类">
        <el-select v-model="query.category" placeholder="全部" clearable style="width: 150px">
          <el-option v-for="opt in categoryOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="发布状态">
        <el-select v-model="query.publishStatus" placeholder="全部" clearable style="width: 140px">
          <el-option v-for="opt in publishStatusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="queryClick">查询</el-button>
        <el-button @click="resetClick">重置</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="list" border>
      <!-- 概览折叠：展开行查看内容概览 -->
      <el-table-column type="expand">
        <template #default="scope">
          <div class="expand-summary">{{ scope.row.summary || '暂无概览' }}</div>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无速递数据" />
      </template>
      <el-table-column prop="newsCode" label="新闻编码" width="190" />
      <el-table-column prop="title" label="标题" min-width="220" show-overflow-tooltip>
        <template #default="scope">
          <el-link type="primary" :underline="false" @click="handleDetail(scope.row)">{{ scope.row.title }}</el-link>
        </template>
      </el-table-column>
      <el-table-column label="分类" width="90">
        <template #default="scope">
          <el-tag>{{ scope.row.categoryText || categoryLabel(scope.row.category) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="标签" min-width="150">
        <template #default="scope">
          <template v-if="scope.row.tags">
            <el-tag v-for="t in String(scope.row.tags).split(',')" :key="t" size="small" type="info" class="tag-item">
              {{ t.trim() }}
            </el-tag>
          </template>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="发布状态" width="90">
        <template #default="scope">
          <el-tag :type="publishTagType(scope.row.publishStatus)">
            {{ scope.row.publishStatusText || scope.row.publishStatus || '-' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="sourceRef" label="来源" min-width="140" show-overflow-tooltip />
      <el-table-column label="发布时间" width="170">
        <template #default="scope">{{ scope.row.publishedAt || scope.row.createTime || '-' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="180" fixed="right">
        <template #default="scope">
          <el-button link type="primary" @click="handleDetail(scope.row)">详情</el-button>
          <el-button
            v-if="scope.row.publishStatus !== 'PUBLISHED'"
            v-hasPermi="['quant:research:brief:publish']"
            link
            type="success"
            @click="handlePublish(scope.row)"
          >
            发布
          </el-button>
          <el-button
            v-if="scope.row.publishStatus === 'PUBLISHED'"
            v-hasPermi="['quant:research:brief:publish']"
            link
            type="warning"
            @click="handleWithdrawOpen(scope.row)"
          >
            撤回
          </el-button>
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

    <!-- 详情抽屉：分区展示（概览/背景/影响/启示/社区讨论/参考链接/关联事件） -->
    <el-drawer v-model="detailVisible" title="速递详情" size="620px">
      <div v-loading="detailLoading">
        <h3 class="brief-title">{{ detail.title || '-' }}</h3>
        <div class="brief-meta">
          <el-tag size="small">{{ detail.categoryText || categoryLabel(detail.category) }}</el-tag>
          <el-tag size="small" :type="publishTagType(detail.publishStatus)">
            {{ detail.publishStatusText || detail.publishStatus || '-' }}
          </el-tag>
          <el-tag v-for="t in tagList" :key="t" size="small" type="info">{{ t }}</el-tag>
          <span class="brief-meta-text">{{ detail.newsCode }}</span>
        </div>

        <el-divider content-position="left">概览</el-divider>
        <p class="brief-para">{{ detail.summary || '暂无内容' }}</p>

        <el-divider content-position="left">背景</el-divider>
        <p class="brief-para">{{ detail.background || '暂无内容' }}</p>

        <el-divider content-position="left">对使用者的影响</el-divider>
        <p class="brief-para">{{ detail.userImpact || '暂无内容' }}</p>

        <el-divider content-position="left">启示</el-divider>
        <p class="brief-para">{{ detail.insight || '暂无内容' }}</p>

        <el-divider content-position="left">社区讨论</el-divider>
        <!-- 醒目警示：社区讨论属 D 级观点线索，非事实 -->
        <el-alert type="warning" :closable="false" show-icon title="观点线索(D级)·非事实" class="brief-alert">
          以下内容仅反映社区观点与情绪，不构成事实依据，不得单独作为研究或交易信号的来源。
        </el-alert>
        <p class="brief-para">{{ detail.communityDiscussion || '暂无内容' }}</p>

        <el-divider content-position="left">参考链接</el-divider>
        <template v-if="referenceLinkList && referenceLinkList.length > 0">
          <div v-for="(link, i) in referenceLinkList" :key="i" class="ref-link-item">
            <el-link v-if="link.url" type="primary" :href="link.url" target="_blank" rel="noopener">
              {{ link.title || link.url }}
            </el-link>
            <span v-else>{{ link.title || '-' }}</span>
            <span class="ref-link-meta">
              <template v-if="link.sourceLevel">来源等级：{{ link.sourceLevel }}</template>
              <template v-if="link.publishedAt">· 发布时间：{{ link.publishedAt }}</template>
            </span>
          </div>
        </template>
        <!-- JSON 解析失败降级显示原文；判空 -->
        <pre v-else-if="detail.referenceLinks" class="brief-raw">{{ detail.referenceLinks }}</pre>
        <p v-else class="brief-para">暂无参考链接</p>

        <el-divider content-position="left">关联信息</el-divider>
        <el-descriptions :column="1" border size="small">
          <el-descriptions-item label="关联研究事件">
            {{ detail.researchEventId ? `事件ID：${detail.researchEventId}` : '无' }}
          </el-descriptions-item>
          <el-descriptions-item label="关联材料">{{ detail.materialId || '无' }}</el-descriptions-item>
          <el-descriptions-item label="来源引用">{{ detail.sourceRef || '-' }}</el-descriptions-item>
          <el-descriptions-item label="生成方式">{{ detail.generationType || '-' }}</el-descriptions-item>
          <el-descriptions-item label="校验状态">
            {{ detail.validationStatusText || detail.validationStatus || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="速递日期">{{ detail.briefDate || '-' }}</el-descriptions-item>
          <el-descriptions-item label="发布时间">{{ detail.publishedAt || '-' }}</el-descriptions-item>
        </el-descriptions>

        <div v-hasPermi="['quant:research:brief:publish']" class="drawer-footer">
          <el-button v-if="detail.publishStatus !== 'PUBLISHED'" type="success" @click="handlePublish(detail)">
            发布
          </el-button>
          <el-button v-if="detail.publishStatus === 'PUBLISHED'" type="warning" @click="handleWithdrawOpen(detail)">
            撤回
          </el-button>
        </div>
      </div>
    </el-drawer>

    <!-- 撤回弹窗（理由必填） -->
    <el-dialog v-model="withdrawVisible" title="撤回速递" width="480px" append-to-body>
      <el-form label-width="80px" @submit.prevent>
        <el-form-item label="速递标题">
          <span>{{ withdrawRow.title || withdrawRow.newsCode }}</span>
        </el-form-item>
        <el-form-item label="撤回理由" required>
          <el-input
            v-model="withdrawReason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="请填写撤回理由（必填，留痕审计）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="withdrawVisible = false">取消</el-button>
        <el-button type="primary" @click="submitWithdraw">确认撤回</el-button>
      </template>
    </el-dialog>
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
.expand-summary {
  padding: 8px 16px;
  color: var(--el-text-color-regular);
  line-height: 1.7;
  white-space: pre-wrap;
}
.tag-item {
  margin-right: 4px;
}
.brief-title {
  margin: 0 0 8px;
  font-size: 17px;
  line-height: 1.5;
}
.brief-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-bottom: 8px;
}
.brief-meta-text {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.brief-para {
  margin: 4px 0;
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--el-text-color-primary);
}
.brief-alert {
  margin-bottom: 8px;
}
.brief-raw {
  padding: 8px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
.ref-link-item {
  display: flex;
  flex-direction: column;
  padding: 4px 0;
}
.ref-link-meta {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.drawer-footer {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
