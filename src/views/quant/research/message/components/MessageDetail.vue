<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { saveBlob } from '@/utils/save';
import { downloadMessageFile, reviewMessageAuthenticity } from '@/api/quant/research/message';
import type { MessageDetailVO, MessageDictionary, Option } from '@/api/quant/research/message/types';

const props = defineProps<{ value: MessageDetailVO; dictionary: MessageDictionary; scoreHint?: number }>();
const emit = defineEmits<{ (e: 'refresh'): void }>();
const busy = ref(false);
const scoreOpen = ref(false);
const saving = ref(false);
const scoreForm = reactive({ score: '', basis: '', method: '' });
const currentScore = computed(() => props.value.authenticityScore ?? props.value.metadata.authenticityScore ?? null);
const currentBasis = computed(() => props.value.authenticityBasis ?? props.value.metadata.authenticityBasis ?? null);
const currentMethod = computed(() => props.value.authenticityMethod ?? props.value.metadata.authenticityMethod ?? null);
const currentReviewerId = computed(() => props.value.authenticityReviewerId ?? props.value.metadata.authenticityReviewerId ?? null);
const currentReviewedAt = computed(() => props.value.authenticityReviewedAt ?? props.value.metadata.authenticityReviewedAt ?? null);
watch(() => props.scoreHint, (hint) => {
  if (hint && hint > 0) openScore();
});

function openScore() {
  scoreForm.score = currentScore.value == null ? '' : String(currentScore.value);
  scoreForm.basis = currentBasis.value ?? '';
  scoreForm.method = currentMethod.value ?? '';
  scoreOpen.value = true;
}
async function saveScore() {
  const score = scoreForm.score.trim();
  const basis = scoreForm.basis.trim();
  const method = scoreForm.method.trim();
  if (!score || !basis || !method) {
    ElMessage.warning('评分、依据和方法/版本必须一并填写');
    return;
  }
  saving.value = true;
  try {
    await reviewMessageAuthenticity(props.value.id, {
      expectedVersion: props.value.rowVersion ?? undefined,
      score,
      basis,
      method,
      reason: `人工可信度评估：${method}`,
    });
    ElMessage.success('评分已保存');
    scoreOpen.value = false;
    emit('refresh');
  } catch (err) {
    if (!(err as { isHandled?: boolean } | undefined)?.isHandled) ElMessage.error('评分保存失败，请刷新后重试');
  } finally {
    saving.value = false;
  }
}
const label = (options: Option[], value?: string | null) => options.find(item => item.value === value)?.label ?? value ?? '—';
function formatTime(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  try { return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'medium', timeZone: props.value.metadata.displayTimezone }).format(date); }
  catch { return value; }
}
function safeLink(value?: string) {
  if (!value) return undefined;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && !url.hash ? value : undefined; }
  catch { return undefined; }
}

async function download() {
  if (!props.value.fileUrl) return;
  busy.value = true;
  try {
    const data = await downloadMessageFile(props.value.fileUrl);
    if (data.type.includes('json')) {
      const failure = JSON.parse(await data.text()) as { msg?: string };
      ElMessage.error(failure.msg || '附件暂不可用');
      return;
    }
    const name = props.value.references.find(ref => ref.kind === 'ATTACHMENT')?.title;
    saveBlob(data, name || `${props.value.metadata.msgCode}-附件`);
  } catch (err) {
    if (!(err as { isHandled?: boolean } | undefined)?.isHandled) ElMessage.error('未能下载附件，请刷新消息后重试');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section>
    <h2>{{ value.metadata.title }}</h2>
    <el-tag v-if="value.metadata.originType === 'MANUAL'" effect="plain">人工编辑内容</el-tag>
    <el-tag v-else-if="value.metadata.originType === 'AI'" type="warning">AI 来源</el-tag>
    <el-descriptions :column="2" border class="facts">
      <el-descriptions-item label="编码">{{ value.metadata.msgCode }}</el-descriptions-item>
      <el-descriptions-item label="状态">{{ label(dictionary.statuses, value.status) }}</el-descriptions-item>
      <el-descriptions-item label="类型 / 子类">{{ label(dictionary.msgTypes, value.metadata.msgType) }} / {{ label(dictionary.subTypes, value.metadata.subType) }}</el-descriptions-item>
      <el-descriptions-item label="事件属性">{{ label(dictionary.events, value.metadata.eventType) }}</el-descriptions-item>
      <el-descriptions-item label="地域">{{ label(dictionary.regions, value.metadata.regionScope) }} {{ value.metadata.countryCode }} {{ value.metadata.adminRegionCode }} {{ value.metadata.localityName }}</el-descriptions-item>
      <el-descriptions-item label="版本">{{ value.contentVersion }}</el-descriptions-item>
      <el-descriptions-item label="消息时间">{{ formatTime(value.metadata.msgTime) }} · {{ value.metadata.displayTimezone }}</el-descriptions-item>
      <el-descriptions-item label="首次合法可得">{{ formatTime(value.metadata.availableAt) }}</el-descriptions-item>
      <el-descriptions-item v-if="value.publishedAt" label="版本发布时间">{{ formatTime(value.publishedAt) }}</el-descriptions-item>
    </el-descriptions>
    <div v-if="value.contentHash" class="digest">SHA-256: {{ value.contentHash }}</div>
    <p v-if="value.publishReason">发布理由：{{ value.publishReason }}</p>
    <p v-if="value.withdrawReason">最近一次撤回理由：{{ value.withdrawReason }}</p>
    <div v-for="[title, text] in [['内容概览', value.metadata.summary], ['正文', value.detail.content], ['背景', value.detail.background], ['影响分析', value.detail.influence], ['受益对象', value.metadata.beneficiarySummary], ['受损对象', value.metadata.loserSummary], ['社区讨论（观点线索，不作事实）', value.detail.communityDiscussion]]" :key="title">
      <template v-if="text"><h3>{{ title }}</h3><div class="body">{{ text }}</div></template>
    </div>
    <h3>可信度依据<el-button link type="primary" style="margin-left: 8px" @click="openScore">评分</el-button></h3>
    <p v-if="currentScore == null">未评估</p>
    <template v-else>
      <p>{{ Number(currentScore).toFixed(2) }} 分 · {{ currentMethod }}</p>
      <p class="body">{{ currentBasis }}</p>
      <p v-if="currentReviewedAt">评估时间：{{ currentReviewedAt }}<template v-if="currentReviewerId"> · 评价人 ID：{{ currentReviewerId }}</template></p>
    </template>
    <el-dialog v-model="scoreOpen" title="人工可信度评分" width="520px" append-to-body>
      <el-form label-width="120px">
        <el-form-item label="评分（0–100）"><el-input v-model="scoreForm.score" inputmode="decimal" maxlength="6" placeholder="如 87.25" /></el-form-item>
        <el-form-item label="依据及证据引用"><el-input v-model="scoreForm.basis" type="textarea" :rows="3" maxlength="4000" show-word-limit /></el-form-item>
        <el-form-item label="评估方法及版本"><el-input v-model="scoreForm.method" maxlength="64" placeholder="如 manual-v1" /></el-form-item>
        <p class="body">评分写入主表并留审计，不改变已发布的不可变版本；AI 草稿不允许自评。</p>
      </el-form>
      <template #footer>
        <el-button @click="scoreOpen = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveScore">保存评分</el-button>
      </template>
    </el-dialog>
    <p v-if="!value.detail.content && value.references.length" class="body">本站只保存公告标题、时间与官方链接，不复制正文；请点下方「官方原文」查看完整公告。</p>
    <h3 v-if="value.references.length">参考与附件</h3>
    <ul v-if="value.references.length">
      <li v-for="(item, index) in value.references" :key="index">
        <a v-if="safeLink(item.refUrl)" :href="safeLink(item.refUrl)" target="_blank" rel="noopener noreferrer">{{ item.title || item.refUrl }}</a>
        <span v-else>{{ item.title || item.kind }}</span>
      </li>
    </ul>
    <el-button v-if="value.fileUrl" :loading="busy" @click="download">下载已授权附件</el-button>
  </section>
</template>

<style scoped>
.facts { margin: 16px 0; }
.body { white-space: pre-wrap; overflow-wrap: anywhere; }
.digest, a { overflow-wrap: anywhere; }
</style>
