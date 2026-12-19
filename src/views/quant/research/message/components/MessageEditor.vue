<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { createMessage, messageCountries, messageProvinces, reviewMessageAuthenticity, updateMessage } from '@/api/quant/research/message';
import type { AuthenticityReview, CountryOption, MessageDetailVO, MessageDictionary, MessageDraft, ProvinceOption } from '@/api/quant/research/message/types';

const props = defineProps<{ initial?: MessageDetailVO; dictionary: MessageDictionary }>();
const emit = defineEmits<{ saved: []; cancel: [] }>();
const metadata = props.initial?.metadata;
const now = new Date();
const msgTime = ref<Date | null>(metadata?.msgTime ? new Date(metadata.msgTime) : now);
const availableAt = ref<Date | null>(metadata?.availableAt ? new Date(metadata.availableAt) : now);
const form = reactive({
  msgType: metadata?.msgType ?? props.dictionary.msgTypes[0]?.value ?? '', subType: metadata?.subType ?? '',
  title: metadata?.title ?? '', summary: metadata?.summary ?? '', regionScope: metadata?.regionScope ?? 'DOMESTIC',
  countryCode: metadata?.countryCode ?? '', adminRegionCode: metadata?.adminRegionCode ?? '', localityName: metadata?.localityName ?? '',
  eventType: metadata?.eventType ?? '', displayTimezone: metadata?.displayTimezone ?? 'Asia/Shanghai',
  refUrl: metadata?.refUrl ?? '', primaryOssId: metadata?.primaryOssId ?? '',
  content: props.initial?.detail.content ?? '', background: props.initial?.detail.background ?? '',
  influence: props.initial?.detail.influence ?? '', communityDiscussion: props.initial?.detail.communityDiscussion ?? '',
  beneficiarySummary: metadata?.beneficiarySummary ?? '', loserSummary: metadata?.loserSummary ?? '',
  authenticityScore: metadata?.authenticityScore == null ? '' : String(metadata.authenticityScore),
  authenticityBasis: metadata?.authenticityBasis ?? '', authenticityMethod: metadata?.authenticityMethod ?? ''
});
const countries = ref<CountryOption[]>([]);
const provinces = ref<ProvinceOption[]>([]);
const busy = ref(false);
let provinceRequest = 0;

async function loadProvinces() {
  const request = ++provinceRequest;
  provinces.value = [];
  if (!form.countryCode || (form.regionScope !== 'LOCAL' && form.regionScope !== 'REGIONAL')) return;
  const res = await messageProvinces(form.countryCode).catch(() => undefined);
  if (request === provinceRequest) provinces.value = (res?.data?.items ?? []).filter(item => item.enabled);
}

watch(() => form.regionScope, () => {
  form.adminRegionCode = '';
  if (form.regionScope !== 'LOCAL') form.localityName = '';
  if (form.regionScope === 'DOMESTIC') form.countryCode = '';
  void loadProvinces();
});
watch(() => form.countryCode, () => {
  form.adminRegionCode = '';
  void loadProvinces();
});

onMounted(async () => {
  const res = await messageCountries().catch(() => undefined);
  countries.value = (res?.data?.items ?? []).filter(item => item.enabled);
  void loadProvinces();
});

async function save() {
  if (!form.title.trim() || !form.msgType || !msgTime.value || !availableAt.value) return ElMessage.warning('请填写类型、标题和两项时间');
  if ((form.regionScope === 'LOCAL' || form.regionScope === 'REGIONAL') && !form.countryCode) return ElMessage.warning('请选择国家');
  if (form.regionScope === 'REGIONAL' && !form.adminRegionCode) return ElMessage.warning('请选择行政区');
  if (form.regionScope === 'LOCAL' && !form.localityName.trim()) return ElMessage.warning('请填写具体地点');
  const score = form.authenticityScore.trim();
  const basis = form.authenticityBasis.trim();
  const method = form.authenticityMethod.trim();
  if (score && (!/^(100|[1-9]?\d)(\.\d{1,2})?$/.test(score) || Number(score) > 100)) {
    return ElMessage.warning('请输入 0–100 分，最多两位小数');
  }
  if (score ? !basis || !method : basis || method) return ElMessage.warning('评分、依据和方法/版本必须一并填写或全部留空');
  const body: MessageDraft = {
    ...form,
    authenticityScore: score || null, authenticityBasis: basis || null, authenticityMethod: method || null,
    countryCode: form.regionScope === 'DOMESTIC' ? 'CN' : form.countryCode || null,
    adminRegionCode: form.adminRegionCode || null,
    localityName: form.localityName || null,
    msgTime: msgTime.value.toISOString(), availableAt: availableAt.value.toISOString()
  };
  const saveAsDraft = async () => {
    if (props.initial) {
      if (props.initial.rowVersion == null) throw new Error('草稿版本缺失，请重新打开');
      return updateMessage(props.initial.id, { ...body, authenticityScore: null, authenticityBasis: null, authenticityMethod: null,
        expectedVersion: props.initial.rowVersion });
    }
    return createMessage({ ...body, authenticityScore: null, authenticityBasis: null, authenticityMethod: null });
  };
  busy.value = true;
  try {
    if (score) {
      if (!props.initial?.id || !props.initial.editable) {
        ElMessage.warning('先保存自己的人工消息草稿，再使用独立的人工评分操作');
        return;
      }
      const draft = await saveAsDraft();
      const review: AuthenticityReview = { expectedVersion: draft.data.rowVersion, score, basis, method, reason: `人工真实性评估：${method}` };
      await reviewMessageAuthenticity(props.initial.id, review);
    } else {
      await saveAsDraft();
    }
    ElMessage.success(score ? '人工评分及内容修改已保存' : '草稿已保存');
    emit('saved');
  } catch {
    // Shared request interceptor owns API error notifications.
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <el-form :model="form" label-position="top" @submit.prevent="save">
    <el-alert v-if="initial?.publishedVersionNo" title="保存修订后，原公开版本保持不变；发布新版后才会替换。" type="info" :closable="false" />
    <el-form-item label="标题" required><el-input v-model="form.title" maxlength="500" show-word-limit /></el-form-item>
    <div class="fields">
      <el-form-item label="类型" required><el-select v-model="form.msgType"><el-option v-for="item in dictionary.msgTypes" :key="item.value" v-bind="item" /></el-select></el-form-item>
      <el-form-item label="子类"><el-select v-model="form.subType" clearable><el-option v-for="item in dictionary.subTypes" :key="item.value" v-bind="item" /></el-select></el-form-item>
      <el-form-item label="事件属性"><el-select v-model="form.eventType" clearable><el-option v-for="item in dictionary.events" :key="item.value" v-bind="item" /></el-select></el-form-item>
      <el-form-item label="地域"><el-select v-model="form.regionScope"><el-option v-for="item in dictionary.regions" :key="item.value" v-bind="item" /></el-select></el-form-item>
      <el-form-item v-if="form.regionScope !== 'DOMESTIC'" label="国家">
        <el-select v-model="form.countryCode" clearable filterable :placeholder="form.regionScope === 'INTERNATIONAL' ? '留空表示全球' : '选择国家'">
          <el-option v-for="item in countries" :key="item.countryCode" :value="item.countryCode" :label="`${item.nameZh} · ${item.countryCode}`" />
        </el-select>
      </el-form-item>
      <el-form-item v-if="form.regionScope === 'REGIONAL' || form.regionScope === 'LOCAL'" label="行政区">
        <el-select v-model="form.adminRegionCode" clearable filterable :disabled="!form.countryCode">
          <el-option v-for="item in provinces" :key="item.adminRegionCode" :value="item.adminRegionCode" :label="item.displayName" />
        </el-select>
      </el-form-item>
      <el-form-item v-if="form.regionScope === 'LOCAL'" label="具体地点"><el-input v-model="form.localityName" maxlength="255" /></el-form-item>
      <el-form-item label="消息发生时间（设备时区）" required><el-date-picker v-model="msgTime" type="datetime" /></el-form-item>
      <el-form-item label="本系统首次合法可得时间（设备时区）" required><el-date-picker v-model="availableAt" type="datetime" /></el-form-item>
    </div>
    <el-form-item label="内容概览"><el-input v-model="form.summary" type="textarea" maxlength="2000" /></el-form-item>
    <el-form-item label="正文（发布必需）"><el-input v-model="form.content" type="textarea" :rows="8" maxlength="100000" /></el-form-item>
    <el-form-item label="背景"><el-input v-model="form.background" type="textarea" :rows="3" maxlength="30000" /></el-form-item>
    <el-form-item label="影响分析"><el-input v-model="form.influence" type="textarea" :rows="3" maxlength="30000" /></el-form-item>
    <el-form-item label="社区讨论（观点线索）"><el-input v-model="form.communityDiscussion" type="textarea" :rows="3" maxlength="30000" /></el-form-item>
    <fieldset class="evaluation">
      <legend>人工可信度参考（可选）</legend>
      <p>此分数不是概率或正式事实认定。保存评分时，系统记录当前操作者和评估时间。</p>
      <el-form-item label="可信度评分（0–100）"><el-input v-model="form.authenticityScore" inputmode="decimal" maxlength="6" placeholder="如 87.25，留空表示未评估" clearable /></el-form-item>
      <el-form-item label="评分依据及证据引用" :required="!!form.authenticityScore"><el-input v-model="form.authenticityBasis" type="textarea" :rows="3" maxlength="4000" show-word-limit /></el-form-item>
      <el-form-item label="评估方法及版本" :required="!!form.authenticityScore"><el-input v-model="form.authenticityMethod" maxlength="64" placeholder="填写采用的人工评估方法和版本" /></el-form-item>
    </fieldset>
    <el-collapse>
      <el-collapse-item title="可选：参考链接、地域显示、受益／受损摘要及附件">
        <el-form-item label="显示时区（IANA）"><el-input v-model="form.displayTimezone" maxlength="64" /></el-form-item>
        <el-form-item label="参考链接（HTTPS，不含查询或片段）"><el-input v-model="form.refUrl" maxlength="2048" /></el-form-item>
        <el-form-item label="受益对象摘要"><el-input v-model="form.beneficiarySummary" type="textarea" maxlength="2000" /></el-form-item>
        <el-form-item label="受损对象摘要"><el-input v-model="form.loserSummary" type="textarea" maxlength="2000" /></el-form-item>
        <el-form-item label="已有附件 OSS ID（可选）"><el-input v-model="form.primaryOssId" maxlength="19" placeholder="仅本人上传到私有存储的附件" /></el-form-item>
      </el-collapse-item>
    </el-collapse>
    <div class="actions"><el-button :disabled="busy" @click="emit('cancel')">取消</el-button><el-button type="primary" native-type="submit" :loading="busy">保存草稿</el-button></div>
  </el-form>
</template>

<style scoped>
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); column-gap: 16px; }
.evaluation { margin: 16px 0; border: 1px solid var(--el-border-color); padding: 0 16px; }
.actions { margin-top: 20px; display: flex; justify-content: flex-end; }
</style>
