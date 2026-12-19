<template>
  <div class="app-container">
    <el-alert type="info" :closable="false" show-icon class="tip">
      <template #title>
        改 <b>base_url / ref 名</b> → 保存即生效；改 <b>env 里的值</b> → 需点「刷新缓存」或重启进程（缓存 TTL 到次日 00:05）。
        KEY 只显示引用（env:NAME）与后 4 位，不提供查看明文。
      </template>
    </el-alert>

    <el-form :model="query" :inline="true" class="query-form">
      <el-form-item label="应用编码">
        <el-input v-model="query.appCode" placeholder="如 agent" clearable style="width: 160px" />
      </el-form-item>
      <el-form-item label="应用名称">
        <el-input v-model="query.appName" placeholder="如 我的量化机器人" clearable style="width: 200px" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="Search" @click="load">查询</el-button>
        <el-button type="success" icon="Plus" @click="openAdd">新增</el-button>
        <el-button icon="Refresh" @click="refreshCache">刷新缓存</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="rows" border>
      <el-table-column prop="appCode" label="应用编码" width="130" />
      <el-table-column prop="appName" label="应用名称" min-width="160" />
      <el-table-column prop="appMode" label="类型" width="120" />
      <el-table-column prop="baseUrl" label="对方地址" min-width="220" show-overflow-tooltip />
      <el-table-column label="KEY 引用" min-width="220">
        <template #default="{ row }">
          <span>{{ row.apiKeyRef }}</span>
          <el-tag v-if="row.apiKeyHint" size="small" type="info" class="hint">…{{ row.apiKeyHint }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="使用方/方向" width="120">
        <template #default="{ row }">{{ row.usageScope }} / {{ row.direction }}</template>
      </el-table-column>
      <el-table-column label="启用" width="90">
        <template #default="{ row }">
          <el-switch :model-value="row.enabled === 'Y'" @change="(v) => toggleEnabled(row, v)" />
        </template>
      </el-table-column>
      <el-table-column label="最近自检" width="170">
        <template #default="{ row }">
          <el-tag v-if="row.lastProbeStatus" :type="row.lastProbeStatus === 'OK' ? 'success' : 'danger'" size="small">
            {{ row.lastProbeStatus }}
          </el-tag>
          <span class="probe-msg">{{ row.lastProbeMessage }}</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="260" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="primary" @click="onTest(row)">测试</el-button>
          <el-button link type="warning" @click="onProbeChat(row)">试跑对话</el-button>
          <el-button link type="danger" @click="onDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-drawer v-model="drawer" :title="form.pkId ? '编辑 Dify 应用' : '新增 Dify 应用'" size="520px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="应用编码" prop="appCode">
          <el-input v-model="form.appCode" placeholder="与 DifyAppType 对齐，如 agent" />
        </el-form-item>
        <el-form-item label="应用名称" prop="appName">
          <el-input v-model="form.appName" placeholder="与 Dify 里的应用名一致" />
        </el-form-item>
        <el-form-item label="应用类型" prop="appMode">
          <el-select v-model="form.appMode" style="width: 100%">
            <el-option v-for="d in modeOptions" :key="d.value" :label="d.label" :value="d.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="对方地址" prop="baseUrl">
          <el-input v-model="form.baseUrl" placeholder="http://127.0.0.1:3000/v1" />
        </el-form-item>
        <el-form-item label="KEY 引用" prop="apiKeyRef">
          <el-input v-model="form.apiKeyRef" placeholder="env:DIFY_AGENT_API_KEY 或 file:C:/Users/.../keys/xxx.key" />
        </el-form-item>
        <el-form-item label="KEY 后 4 位">
          <el-input v-model="form.apiKeyHint" placeholder="仅用于辨识，可空" />
        </el-form-item>
        <el-form-item label="超时(ms)">
          <el-input-number v-model="form.timeoutMs" :min="1000" :max="300000" :step="1000" />
        </el-form-item>
        <el-form-item label="使用方">
          <el-select v-model="form.usageScope" style="width: 100%">
            <el-option label="QPF（本系统）" value="QPF" />
            <el-option label="TA（TradingAgents）" value="TA" />
          </el-select>
        </el-form-item>
        <el-form-item label="方向">
          <el-select v-model="form.direction" style="width: 100%">
            <el-option label="OUT 我方出站" value="OUT" />
            <el-option label="IN 对方入站" value="IN" />
          </el-select>
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enabled" active-value="Y" inactive-value="N" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="drawer = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </template>
    </el-drawer>
  </div>
</template>

<script setup name="DifyApp" lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  addDifyApp,
  delDifyApp,
  listDifyApp,
  probeChatDifyApp,
  refreshDifyAppCache,
  testDifyApp,
  updateDifyApp,
  type DifyAppForm,
  type DifyAppVO
} from '@/api/quant/dify/app';

const loading = ref(false);
const saving = ref(false);
const drawer = ref(false);
const rows = ref<DifyAppVO[]>([]);
const formRef = ref();
const query = reactive({ appCode: '', appName: '' });

// 字典 sys_dify_app_mode（SQL 已随交付提供）；取不到时回落内置常量，保证页面可用
const modeOptions = ref([
  { label: '聊天助手 (chat)', value: 'chat' },
  { label: '智能体 (agent-chat)', value: 'agent-chat' },
  { label: '对话流 (advanced-chat)', value: 'advanced-chat' },
  { label: '工作流 (workflow)', value: 'workflow' },
  { label: '文本生成 (completion)', value: 'completion' }
]);

const defaultForm = (): DifyAppForm => ({
  appCode: '',
  appName: '',
  appMode: 'agent-chat',
  baseUrl: 'http://127.0.0.1:3000/v1',
  apiKeyRef: 'env:DIFY_AGENT_API_KEY',
  apiKeyHint: '',
  enabled: 'Y',
  timeoutMs: 30000,
  usageScope: 'QPF',
  direction: 'OUT',
  remark: ''
});
const form = ref<DifyAppForm>(defaultForm());

const rules = {
  appCode: [{ required: true, message: '请输入应用编码', trigger: 'blur' }],
  appName: [{ required: true, message: '请输入应用名称', trigger: 'blur' }],
  appMode: [{ required: true, message: '请选择应用类型', trigger: 'change' }],
  baseUrl: [
    { required: true, message: '请输入服务地址', trigger: 'blur' },
    { pattern: /^https?:\/\/[^\s]+$/, message: '必须以 http:// 或 https:// 开头', trigger: 'blur' }
  ],
  apiKeyRef: [
    { required: true, message: '请输入密钥引用', trigger: 'blur' },
    // env:NAME / file:/path（POSIX）/ file:C:/path、file:C:\\path（Windows 盘符）
    { pattern: /^(env:[A-Z0-9_]+|file:(?:\/[^\s]+|[A-Za-z]:[\\/][^\s]+))$/, message: '只能是 env:NAME 或 file:绝对路径（file:/path 或 file:C:/path）', trigger: 'blur' }
  ]
};

async function load() {
  loading.value = true;
  try {
    const res: any = await listDifyApp(query);
    rows.value = res.data || [];
  } finally {
    loading.value = false;
  }
}

function openAdd() {
  form.value = defaultForm();
  drawer.value = true;
}

function openEdit(row: DifyAppVO) {
  form.value = { ...row } as DifyAppForm;
  drawer.value = true;
}

async function submit() {
  await formRef.value?.validate();
  saving.value = true;
  try {
    if (form.value.pkId) {
      await updateDifyApp(form.value);
      ElMessage.success('保存成功（缓存已失效，立即生效）');
    } else {
      await addDifyApp(form.value);
      ElMessage.success('新增成功');
    }
    drawer.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

async function toggleEnabled(row: DifyAppVO, value: boolean) {
  await updateDifyApp({ ...row, enabled: value ? 'Y' : 'N' } as DifyAppForm);
  ElMessage.success(value ? '已启用' : '已停用（该应用将报 APP_NOT_CONFIGURED）');
  await load();
}

async function onTest(row: DifyAppVO) {
  const res: any = await testDifyApp(row.pkId);
  const d = res.data || {};
  if (d.ok) {
    ElMessage.success(`测试通过：${d.name} / ${d.mode} / ${d.latencyMs}ms`);
  } else {
    ElMessage.error(`测试失败：${d.errorCode || '未知'}（HTTP ${d.httpStatus}）${d.message || ''}`);
  }
  await load();
}

async function onProbeChat(row: DifyAppVO) {
  const res: any = await probeChatDifyApp(row.pkId);
  const d = res.data || {};
  if (d.ok) {
    const extra = d.note ? `（${d.note}）` : '';
    ElMessage.success(`对话成功：${d.replyPreview || ''} / ${d.latencyMs}ms${extra}`);
  } else {
    ElMessage.error(`对话失败：${d.errorCode || '未知'}（HTTP ${d.httpStatus}）${d.message || ''}`);
  }
  await load();
}

async function onDelete(row: DifyAppVO) {
  await ElMessageBox.confirm(`确认删除应用「${row.appName}」？`, '提示', { type: 'warning' });
  await delDifyApp(row.pkId);
  ElMessage.success('已删除');
  await load();
}

async function refreshCache() {
  await refreshDifyAppCache();
  ElMessage.success('缓存已刷新');
}

onMounted(load);
</script>

<style scoped>
.tip {
  margin-bottom: 12px;
}
.query-form {
  margin-bottom: 8px;
}
.hint {
  margin-left: 6px;
}
.probe-msg {
  margin-left: 6px;
  color: #909399;
  font-size: 12px;
}
</style>
