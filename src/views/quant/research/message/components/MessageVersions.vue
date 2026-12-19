<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { getMessageVersion, listMessageVersions } from '@/api/quant/research/message';
import type { MessageDetailVO, MessageDictionary, MessageVersion } from '@/api/quant/research/message/types';
import MessageDetail from './MessageDetail.vue';

const props = defineProps<{ id: string; dictionary: MessageDictionary }>();
const versions = ref<MessageVersion[]>([]);
const selected = ref<MessageDetailVO>();
const pageNum = ref(1);
const total = ref(0);
const loading = ref(false);
const detailLoading = ref(false);
let request = 0;

async function load() {
  loading.value = true;
  try {
    const { data } = await listMessageVersions(props.id, pageNum.value, 20);
    versions.value = data?.rows ?? [];
    total.value = data?.total ?? 0;
  } catch {
    versions.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

async function open(versionNo: number) {
  const token = ++request;
  selected.value = undefined;
  detailLoading.value = true;
  try {
    const { data } = await getMessageVersion(props.id, versionNo);
    if (token === request) selected.value = data;
  } catch {
    // Error displayed by request interceptor.
  } finally {
    if (token === request) detailLoading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <section>
    <el-table v-loading="loading" :data="versions" row-key="id" empty-text="暂无不可变发布版本">
      <el-table-column prop="versionNo" label="版本" width="75" />
      <el-table-column prop="publishedAt" label="发布时间 (UTC)" min-width="205" />
      <el-table-column prop="publishedBy" label="发布人 ID" min-width="125" />
      <el-table-column prop="contentHash" label="快照哈希" min-width="150" show-overflow-tooltip />
      <el-table-column label="操作" width="90">
        <template #default="{ row }"><el-button link type="primary" @click="open(row.versionNo)">查看快照</el-button></template>
      </el-table-column>
    </el-table>
    <el-pagination v-if="total > 20" v-model:current-page="pageNum" :page-size="20" :total="total" layout="prev, pager, next" @current-change="load" />
    <div v-loading="detailLoading" :style="{ minHeight: detailLoading ? '80px' : undefined }">
      <MessageDetail v-if="selected" :value="selected" :dictionary="dictionary" />
    </div>
  </section>
</template>
