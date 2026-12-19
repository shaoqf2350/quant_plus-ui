<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { commandMessage, getMessage, listMessages, messageDictionary, reviewMessageAuthenticity } from '@/api/quant/research/message';
import type { MessageAction, MessageDetailVO, MessageDictionary, MessageQuery, MessageRow, Option } from '@/api/quant/research/message/types';
import auth from '@/plugins/auth';
import MessageDetail from './components/MessageDetail.vue';
import MessageEditor from './components/MessageEditor.vue';
import MessageVersions from './components/MessageVersions.vue';

const prefix = 'quant:research:message:';
const dictionary = ref<MessageDictionary>({ msgTypes: [], subTypes: [], regions: [], events: [], statuses: [] });
const canManage = computed(() => auth.hasPermiOr(['create', 'edit', 'publish', 'withdraw', 'delete'].map(action => prefix + action)));
const canView = computed(() => auth.hasPermi(prefix + 'view'));
const query = reactive<MessageQuery>({ pageNum: 1, pageSize: 20, management: false });
const filters = reactive({ keyword: '', msgCode: '', subType: '', regionScope: '', eventType: '', sourceId: '', status: '' });
const dateRange = ref<[Date, Date] | null>(null);
const msgType = ref('announcements');
const rows = ref<MessageRow[]>([]);
const total = ref(0);
const loading = ref(false);
const scoreHint = ref(0);
const scoreOpen = ref(false);
const scoreSaving = ref(false);
const scoreTarget = ref<MessageDetailVO>();
const scoreForm = reactive({ score: '', basis: '', method: '' });
const emptyText = computed(() => {
  if (loading.value) return '加载中…';
  if (msgType.value === 'announcements') {
    return '没有匹配的公告：可能暂无新公告、来源未开通或同步失败；如持续为空请联系管理员';
  }
  return '没有匹配的消息';
});
const detail = ref<MessageDetailVO>();
const drawer = ref(false);
const drawerLoading = ref(false);
const editor = ref(false);
const initial = ref<MessageDetailVO>();
const historyId = ref('');
const history = ref(false);
const command = ref<{ action: MessageAction; row: MessageRow }>();
const commandOpen = ref(false);
const busy = ref(false);
const reason = ref('');
const confirmed = ref(false);
const actions = { publish: '发布', withdraw: '撤回', delete: '逻辑删除' } as const;
let listRequest = 0;
let drawerRequest = 0;
let editorRequest = 0;

const label = (options: Option[], value?: string | null) => options.find(item => item.value === value)?.label ?? value ?? '—';
function formatTime(row: MessageRow) {
  try { return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: row.displayTimezone }).format(new Date(row.msgTime)); }
  catch { return row.msgTime; }
}

async function load() {
  const token = ++listRequest;
  loading.value = true;
  try {
    const { data } = await listMessages({ ...query });
    if (token !== listRequest) return;
    rows.value = data?.rows ?? [];
    total.value = data?.total ?? 0;
  } catch {
    if (token === listRequest) { rows.value = []; total.value = 0; }
  } finally {
    if (token === listRequest) loading.value = false;
  }
}

function search() {
  Object.assign(query, filters, { pageNum: 1, msgType: msgType.value || undefined,
    from: dateRange.value?.[0].toISOString(), to: dateRange.value?.[1].toISOString() });
  void load();
}

function reset() {
  Object.assign(filters, { keyword: '', msgCode: '', subType: '', regionScope: '', eventType: '', sourceId: '', status: '' });
  dateRange.value = null;
  msgType.value = '';
  search();
}

function switchView() {
  rows.value = [];
  ++drawerRequest;
  ++editorRequest;
  drawer.value = false;
  editor.value = false;
  history.value = false;
  commandOpen.value = false;
  filters.status = '';
  search();
}

async function openDetail(row: MessageRow, management = query.management) {
  const token = ++drawerRequest;
  detail.value = undefined;
  drawer.value = true;
  drawerLoading.value = true;
  try {
    const { data } = await getMessage(row.id, management);
    if (token === drawerRequest) detail.value = data;
  } catch {
    if (token === drawerRequest) drawer.value = false;
  } finally {
    if (token === drawerRequest) drawerLoading.value = false;
  }
}

/** 列表页“评分”入口：打开详情并自动弹出评分框。 */
async function openScore(row: MessageRow) {
  // 列表评分：不打开右侧抽屉，直接弹评分框（按当前评分预填）。
  try {
    const { data } = await getMessage(row.id, query.management);
    scoreTarget.value = data;
    scoreForm.score = data.authenticityScore == null ? '' : String(data.authenticityScore);
    scoreForm.basis = data.authenticityBasis ?? '';
    scoreForm.method = data.authenticityMethod ?? '';
    scoreOpen.value = true;
  } catch {
    ElMessage.error('未能加载消息，无法评分');
  }
}

async function saveListScore() {
  const target = scoreTarget.value;
  if (!target) return;
  const score = scoreForm.score.trim();
  const basis = scoreForm.basis.trim();
  const method = scoreForm.method.trim();
  if (!score || !basis || !method) {
    ElMessage.warning('评分、依据和方法/版本必须一并填写');
    return;
  }
  scoreSaving.value = true;
  try {
    await reviewMessageAuthenticity(target.id, { expectedVersion: target.rowVersion ?? undefined, score, basis, method, reason: `人工可信度评估：${method}` });
    ElMessage.success('评分已保存');
    scoreOpen.value = false;
    await load();
  } catch {
    ElMessage.error('评分保存失败，请刷新后重试');
  } finally {
    scoreSaving.value = false;
  }
}

/** 评分后原地刷新详情（不关抽屉、不重发列表请求）。 */
async function refreshDetail() {
  const id = detail.value?.id;
  if (!id) return;
  try {
    const { data } = await getMessage(id, query.management);
    detail.value = data;
  } catch {
    // 刷新失败保留当前内容，用户可手动重开
  }
}

async function openEditor(row?: MessageRow) {
  const token = ++editorRequest;
  if (row) {
    try {
      const { data } = await getMessage(row.id, true);
      if (token !== editorRequest || !data) return;
      initial.value = data;
    } catch { return; }
  } else { initial.value = undefined; }
  editor.value = true;
}

function openHistory(row: MessageRow) { historyId.value = row.id; history.value = true; }
function openCommand(action: MessageAction, row: MessageRow) {
  command.value = { action, row };
  reason.value = '';
  confirmed.value = false;
  commandOpen.value = true;
}

async function submitCommand() {
  const target = command.value;
  if (!target || target.row.rowVersion == null) return;
  if (!reason.value.trim()) return ElMessage.warning('请填写操作理由');
  if (target.action === 'publish' && !confirmed.value) return ElMessage.warning('请确认原文与材料发布授权');
  busy.value = true;
  try {
    await commandMessage(target.row.id, target.action, { expectedVersion: target.row.rowVersion, reason: reason.value.trim(), publicationConfirmed: confirmed.value });
    ElMessage.success(`${actions[target.action]}成功`);
    commandOpen.value = false;
    if (detail.value?.id === target.row.id) drawer.value = false;
    await load();
  } catch {
    // Refresh stale CAS tokens even when the shared client handles the business error.
    commandOpen.value = false;
    await load();
  } finally { busy.value = false; }
}

onMounted(async () => {
  void load();
  try { const { data } = await messageDictionary(); if (data) dictionary.value = data; }
  catch { /* displayed by request interceptor */ }
});
</script>

<template>
  <div class="app-container">
    <div class="header">
      <div><h2>消息中心</h2><p>浏览已发布消息；工作副本和发布历史仅在管理视图中可见。</p></div>
      <el-switch v-if="canManage" v-model="query.management" active-text="管理视图" inactive-text="已发布" @change="switchView" />
      <el-button v-hasPermi="[prefix + 'create']" type="primary" :disabled="!dictionary.msgTypes.length" @click="openEditor()">新建草稿</el-button>
    </div>
    <el-tabs v-model="msgType" @tab-change="search">
      <el-tab-pane name="" label="全部" />
      <el-tab-pane v-for="item in dictionary.msgTypes" :key="item.value" :name="item.value" :label="item.label" />
    </el-tabs>
    <el-form inline @submit.prevent="search">
      <el-form-item label="标题"><el-input v-model="filters.keyword" maxlength="100" placeholder="按标题前缀" clearable /></el-form-item>
      <el-form-item label="编码"><el-input v-model="filters.msgCode" maxlength="19" placeholder="19 位编码或前缀" clearable /></el-form-item>
      <el-form-item label="时间"><el-date-picker v-model="dateRange" type="datetimerange" start-placeholder="开始时间" end-placeholder="结束时间" /></el-form-item>
      <el-form-item v-if="query.management" label="子类"><el-select v-model="filters.subType" clearable class="select"><el-option v-for="item in dictionary.subTypes" :key="item.value" v-bind="item" /></el-select></el-form-item>
      <el-form-item label="地域"><el-select v-model="filters.regionScope" clearable class="select"><el-option v-for="item in dictionary.regions" :key="item.value" v-bind="item" /></el-select></el-form-item>
      <el-form-item label="事件"><el-select v-model="filters.eventType" clearable class="select"><el-option v-for="item in dictionary.events" :key="item.value" v-bind="item" /></el-select></el-form-item>
      <template v-if="query.management">
        <el-form-item label="状态"><el-select v-model="filters.status" clearable class="select"><el-option v-for="item in dictionary.statuses" :key="item.value" v-bind="item" /></el-select></el-form-item>
        <el-form-item label="来源 ID"><el-input v-model="filters.sourceId" maxlength="19" clearable /></el-form-item>
      </template>
      <el-form-item><el-button type="primary" native-type="submit">查询</el-button><el-button @click="reset">重置</el-button></el-form-item>
    </el-form>
    <el-table v-loading="loading" :data="rows" row-key="id" border :empty-text="emptyText">
      <el-table-column prop="msgCode" label="消息编码" width="190" />
      <el-table-column label="消息" min-width="260">
        <template #default="{ row }">
          <el-button v-if="canView" link type="primary" class="title" @click="openDetail(row as MessageRow)">{{ row.title }}</el-button>
          <strong v-else>{{ row.title }}</strong>
          <p v-if="row.summary" class="summary">{{ row.summary }}</p>
        </template>
      </el-table-column>
      <el-table-column label="类型 / 子类" min-width="150"><template #default="{ row }">{{ label(dictionary.msgTypes, row.msgType) }} / {{ label(dictionary.subTypes, row.subType) }}</template></el-table-column>
      <el-table-column label="地域" width="90"><template #default="{ row }">{{ label(dictionary.regions, row.regionScope) }}</template></el-table-column>
      <el-table-column label="消息时间" min-width="165"><template #default="{ row }">{{ formatTime(row as MessageRow) }}</template></el-table-column>
      <el-table-column label="评分" width="110">
        <template #default="{ row }">
          <el-button v-if="row.authenticityScore == null" link type="warning" @click="openScore(row as MessageRow)">待评分</el-button>
          <el-button v-else link type="primary" @click="openScore(row as MessageRow)">{{ Number(row.authenticityScore).toFixed(2) }} 分</el-button>
        </template>
      </el-table-column>
      <el-table-column v-if="query.management" label="工作状态" min-width="130">
        <template #default="{ row }"><el-tag>{{ label(dictionary.statuses, row.status) }}</el-tag><p v-if="row.publiclyVisible && row.status === 'DRAFT'">旧版公开中</p></template>
      </el-table-column>
      <el-table-column v-if="query.management" label="操作" min-width="220">
        <template #default="{ row }">
          <el-button v-if="canView && row.publiclyVisible" link type="primary" @click="openDetail(row as MessageRow, false)">公开版</el-button>
          <el-button v-if="row.editable && canView" v-hasPermi="[prefix + 'edit']" link type="primary" @click="openEditor(row as MessageRow)">修订</el-button>
          <el-button v-if="row.editable && row.status === 'DRAFT'" v-hasPermi="[prefix + 'publish']" link type="success" @click="openCommand('publish', row as MessageRow)">发布</el-button>
          <el-button v-if="row.publiclyVisible" v-hasPermi="[prefix + 'withdraw']" link type="warning" @click="openCommand('withdraw', row as MessageRow)">撤回</el-button>
          <el-button v-if="!row.publiclyVisible && row.status !== 'PUBLISHED'" v-hasPermi="[prefix + 'delete']" link type="danger" @click="openCommand('delete', row as MessageRow)">删除</el-button>
          <el-button v-if="row.publishedVersionNo && canView" link type="primary" @click="openHistory(row as MessageRow)">版本历史</el-button>
        </template>
      </el-table-column>
      <el-table-column v-else label="发布版" prop="publishedVersionNo" width="85" />
    </el-table>
    <el-pagination v-model:current-page="query.pageNum" v-model:page-size="query.pageSize" :total="total" :page-sizes="[10, 20, 50, 100]" layout="total, sizes, prev, pager, next" @change="load" />
    <el-drawer v-model="drawer" title="消息详情" size="min(90vw, 760px)" destroy-on-close>
      <div v-loading="drawerLoading" class="detail"><MessageDetail v-if="detail" :value="detail" :dictionary="dictionary" :score-hint="scoreHint" @refresh="refreshDetail" /></div>
    </el-drawer>
    <el-drawer v-model="editor" :title="initial ? '修订消息' : '新建消息草稿'" size="min(92vw, 780px)" destroy-on-close>
      <MessageEditor v-if="editor" :initial="initial" :dictionary="dictionary" @cancel="editor = false" @saved="editor = false; load()" />
    </el-drawer>
    <el-dialog v-model="scoreOpen" title="人工可信度评分" width="520px">
      <el-form label-width="120px">
        <el-form-item label="评分（0–100）"><el-input v-model="scoreForm.score" inputmode="decimal" maxlength="6" placeholder="如 87.25" /></el-form-item>
        <el-form-item label="依据及证据引用"><el-input v-model="scoreForm.basis" type="textarea" :rows="3" maxlength="4000" show-word-limit /></el-form-item>
        <el-form-item label="评估方法及版本"><el-input v-model="scoreForm.method" maxlength="64" placeholder="如 manual-v1" /></el-form-item>
        <p class="summary">评分写入主表并留审计，不改变已发布的不可变版本；AI 草稿不允许自评。</p>
      </el-form>
      <template #footer>
        <el-button @click="scoreOpen = false">取消</el-button>
        <el-button type="primary" :loading="scoreSaving" @click="saveListScore">保存评分</el-button>
      </template>
    </el-dialog>
    <el-drawer v-model="history" title="不可变发布版本" size="min(94vw, 980px)" destroy-on-close>
      <MessageVersions v-if="history" :key="historyId" :id="historyId" :dictionary="dictionary" />
    </el-drawer>
    <el-dialog v-model="commandOpen" :title="command ? actions[command.action] : ''" width="min(92vw, 520px)" :close-on-click-modal="!busy">
      <template v-if="command">
        <p>{{ command.row.title }}</p>
        <el-alert v-if="command.action === 'withdraw'" type="warning" :closable="false" title="撤回后立即停止公开访问，包括附件；发布历史保留。" />
        <el-alert v-else-if="command.action === 'delete'" type="warning" :closable="false" title="消息将从列表移除，历史快照不会物理删除。" />
        <el-input v-model="reason" type="textarea" :rows="3" maxlength="500" placeholder="填写本次操作理由（必填）" aria-label="操作理由" class="reason" />
        <el-checkbox v-if="command.action === 'publish'" v-model="confirmed">我已核对正文，并确认有权发布内容及附件</el-checkbox>
      </template>
      <template #footer><el-button :disabled="busy" @click="commandOpen = false">取消</el-button><el-button type="primary" :loading="busy" @click="submitCommand">确认</el-button></template>
    </el-dialog>
  </div>
</template>

<style scoped>
.header { display: flex; align-items: center; flex-wrap: wrap; gap: 16px; }
.header > div:first-child { flex: 1; }
.header h2 { margin: 0; }
.header p { margin: 4px 0 0; }
.select { width: 135px; }
.title { max-width: 100%; height: auto; white-space: normal; text-align: left; overflow-wrap: anywhere; }
.summary { margin: 4px 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.reason, .el-pagination { margin-top: 16px; }
.detail { min-height: 100px; }
</style>
