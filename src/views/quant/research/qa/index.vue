<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { listResearchQaHistory, streamResearchQa } from '@/api/quant/research';

const route = useRoute();
const router = useRouter();

// 对话消息（question 为该条回答对应的用户提问，用于"从答案发起研究任务"预填）
interface QaMessage {
  role: 'user' | 'assistant';
  content: string;
  /** 引用校验状态：PASSED/FAILED/PENDING（来自问答审计记录） */
  citationCheckStatus?: string;
  question?: string;
}

const messages = ref<QaMessage[]>([]);
const input = ref('');
const streaming = ref(false);
const bodyRef = ref<HTMLElement>();
// 会话 ID：首次为空，由前端生成 uuid 发起；后端 done 事件返回时以后端为准（多轮续聊）
const conversationId = ref<string>('');
let abortController: AbortController | undefined;

// 生成会话 uuid（优先浏览器原生实现，降级手工拼接 v4 风格）
function genUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// 发送提问（SSE 流式渲染，复用 streamDifyChat 同款事件消费模式）
async function send() {
  const question = input.value.trim();
  if (!question || streaming.value) return;
  input.value = '';

  // 首次提问前端生成会话 ID 维持多轮
  if (!conversationId.value) {
    conversationId.value = genUuid();
  }

  messages.value.push({ role: 'user', content: question });
  messages.value.push({ role: 'assistant', content: '', question });
  const idx = messages.value.length - 1;

  streaming.value = true;
  abortController = new AbortController();
  try {
    await streamResearchQa(
      question,
      conversationId.value || undefined,
      {
        onAnswer: delta => {
          messages.value[idx].content += delta;
          scrollToBottom();
        },
        onDone: cid => {
          // 后端返回会话 ID 时以后端为准
          if (cid) conversationId.value = cid;
        },
        onError: message => {
          // 无合格候选等场景后端直接返回原因文本，照常展示
          if (!messages.value[idx].content) messages.value[idx].content = message;
        }
      },
      abortController.signal
    );
  } catch {
    if (!messages.value[idx].content) messages.value[idx].content = '对话已中断';
  } finally {
    streaming.value = false;
    scrollToBottom();
    // 回答完成后拉取问答审计记录，补充该条回答的引用校验状态
    refreshCitationStatus(question, idx);
  }
}

// 查询匹配问题的审计结果；引用失败必须替换正文，不保留流式草稿。
async function refreshCitationStatus(question: string, idx: number) {
  const cid = conversationId.value;
  const target = messages.value[idx];
  if (!cid || !target) return;
  try {
    const res = await listResearchQaHistory(cid);
    if (conversationId.value !== cid || messages.value[idx] !== target) return;
    const records = res.data ?? [];
    const matched = records.filter(r => r.question === question).pop();
    if (matched) {
      target.citationCheckStatus = matched.citationCheckStatus;
      if (matched.citationCheckStatus === 'FAILED') {
        target.content = matched.answerFinal || '（该回答引用校验未通过，内容待补充）';
      }
    }
  } catch {
    // 审计查询失败保持未核验状态，不宣称引用通过。
  }
}

// 停止当前流式回答
function stopStream() {
  abortController?.abort();
  streaming.value = false;
}

// 新会话（清空消息并重置会话 ID）
function newConversation() {
  stopStream();
  messages.value = [];
  conversationId.value = '';
}

// 从答案发起研究任务：跳转研究任务页新建向导并预填研究问题
function createTaskFromAnswer(msg: QaMessage) {
  router.push({ path: '/quant/research/task', query: { question: msg.question ?? msg.content } });
}

// 加载历史会话（支持通过路由参数 conversationId 恢复）
async function loadHistory(cid: string) {
  try {
    const res = await listResearchQaHistory(cid);
    const records = res.data ?? [];
    const restored: QaMessage[] = [];
    for (const r of records) {
      if (r.question) {
        restored.push({ role: 'user', content: r.question });
      }
      // 引用失败只展示后端安全降级正文，绝不回退到未经核验的草稿。
      const answer = r.citationCheckStatus === 'FAILED' ? r.answerFinal : r.answerFinal || r.answerDraft;
      restored.push({
        role: 'assistant',
        content: answer || '（该回答引用校验未通过，内容待补充）',
        citationCheckStatus: r.citationCheckStatus,
        question: r.question
      });
    }
    messages.value = restored;
    conversationId.value = cid;
    scrollToBottom();
  } catch {
    // 历史加载失败保持空会话
  }
}

function scrollToBottom() {
  nextTick(() => {
    if (bodyRef.value) {
      bodyRef.value.scrollTop = bodyRef.value.scrollHeight;
    }
  });
}

onMounted(() => {
  const cid = route.query.conversationId;
  if (typeof cid === 'string' && cid.trim()) {
    loadHistory(cid.trim());
  }
});

onBeforeUnmount(() => {
  // 离开页面中止未完成的流式请求
  abortController?.abort();
});
</script>

<template>
  <div class="app-container">
    <div class="qa-panel">
      <div class="qa-header">
        <span class="qa-title">研究问答</span>
        <span class="qa-sub">
          结论先行 · 证据可溯源 · 无合格候选时如实说明原因（AI 回答仅供参考，未经核验不构成事实）
        </span>
        <div class="qa-header-actions">
          <el-tag v-if="conversationId" size="small" type="info">会话：{{ conversationId.slice(0, 8) }}…</el-tag>
          <el-button size="small" @click="newConversation">新会话</el-button>
        </div>
      </div>

      <div ref="bodyRef" class="qa-body">
        <el-empty
          v-if="messages.length === 0"
          description="输入研究问题开始对话，例如：XX 品种当前有没有值得关注的研究机会？"
          class="qa-empty"
        />
        <div v-for="(msg, i) in messages" :key="i" class="qa-msg" :class="`is-${msg.role}`">
          <div class="qa-bubble-wrap">
            <div class="qa-bubble">{{ msg.content || (streaming && i === messages.length - 1 ? '…' : '') }}</div>

            <!-- 回答底部：引用校验状态 + 从答案发起研究任务 -->
            <div
              v-if="msg.role === 'assistant' && msg.content && !(streaming && i === messages.length - 1)"
              class="qa-footer"
            >
              <el-tag v-if="msg.citationCheckStatus === 'PASSED'" size="small" type="success">引用校验通过</el-tag>
              <el-tag v-else-if="msg.citationCheckStatus === 'FAILED'" size="small" type="danger">回答待补充</el-tag>
              <el-tag v-else size="small" type="info">引用校验中</el-tag>
              <el-button link type="primary" size="small" @click="createTaskFromAnswer(msg)">
                从答案发起研究任务
              </el-button>
            </div>
            <!-- 引用校验 FAILED 醒目警示（不作为有效回答） -->
            <el-alert
              v-if="msg.role === 'assistant' && msg.citationCheckStatus === 'FAILED'"
              type="warning"
              :closable="false"
              show-icon
              title="回答待补充：引用校验未通过，未核验正文已隐藏，请补充授权材料或发起研究任务深入核实。"
              class="qa-alert"
            />
          </div>
        </div>
      </div>

      <div class="qa-input">
        <el-input
          v-model="input"
          type="textarea"
          :autosize="{ minRows: 1, maxRows: 4 }"
          placeholder="输入研究问题，Enter 发送 / Shift+Enter 换行"
          :disabled="streaming"
          @keydown.enter.exact.prevent="send()"
        />
        <div class="qa-input-buttons">
          <el-button v-if="streaming" type="danger" plain @click="stopStream">停止</el-button>
          <el-button type="primary" :disabled="streaming || !input.trim()" @click="send()">发送</el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.qa-panel {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 140px);
  min-height: 420px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  overflow: hidden;
  background: var(--el-bg-color);
}
.qa-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.qa-title {
  font-size: 15px;
  font-weight: 600;
}
.qa-sub {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.qa-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.qa-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.qa-empty {
  margin: auto;
}
.qa-msg {
  display: flex;
}
.qa-msg.is-user {
  justify-content: flex-end;
}
.qa-msg.is-assistant {
  justify-content: flex-start;
}
.qa-bubble-wrap {
  max-width: 82%;
  display: flex;
  flex-direction: column;
}
.qa-bubble {
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 14px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
.is-user .qa-bubble {
  background: var(--el-color-primary);
  color: #fff;
  border-bottom-right-radius: 4px;
}
.is-assistant .qa-bubble {
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
  border-bottom-left-radius: 4px;
}
.qa-footer {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 6px;
}
.qa-alert {
  margin-top: 6px;
}
.qa-input {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.qa-input :deep(.el-textarea) {
  flex: 1;
}
.qa-input-buttons {
  display: flex;
  gap: 8px;
}
</style>
