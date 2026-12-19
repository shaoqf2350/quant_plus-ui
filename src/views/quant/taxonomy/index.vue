<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus';
import { onMounted, reactive, ref } from 'vue';
import { addTaxonomy, delTaxonomy, listTaxonomy, updateTaxonomy } from '@/api/quant/taxonomy';
import type { TaxonomyVO } from '@/api/quant/taxonomy';

const activeType = ref<'INDUSTRY' | 'CONCEPT'>('INDUSTRY');
const loading = ref(false);
const rows = ref<TaxonomyVO[]>([]);
const keyword = ref('');

const dialogVisible = ref(false);
const isEdit = ref(false);
const form = reactive<Partial<TaxonomyVO>>({
  pkId: undefined,
  taxonomyType: 'INDUSTRY',
  code: '',
  name: '',
  parentCode: '',
  level: 1,
  source: 'MANUAL',
  status: '0',
  remark: ''
});

async function load() {
  loading.value = true;
  try {
    const res = await listTaxonomy({
      taxonomyType: activeType.value,
      keyword: (keyword.value ?? '').trim() || undefined
    });
    rows.value = res.data ?? [];
  } finally {
    loading.value = false;
  }
}

function openAdd() {
  isEdit.value = false;
  Object.assign(form, {
    pkId: undefined,
    taxonomyType: activeType.value,
    code: '',
    name: '',
    parentCode: '',
    level: 1,
    source: 'MANUAL',
    status: '0',
    remark: ''
  });
  dialogVisible.value = true;
}

function openEdit(row: TaxonomyVO) {
  isEdit.value = true;
  Object.assign(form, { ...row });
  dialogVisible.value = true;
}

async function submit() {
  if (!form.code?.trim() || !form.name?.trim()) {
    ElMessage.warning('编码与名称不能为空');
    return;
  }
  if (isEdit.value) {
    await updateTaxonomy(form);
    ElMessage.success('修改成功');
  } else {
    await addTaxonomy(form);
    ElMessage.success('新增成功');
  }
  dialogVisible.value = false;
  load();
}

async function handleDelete(row: TaxonomyVO) {
  await ElMessageBox.confirm(`确认删除「${row.name}」吗？`, '提示', { type: 'warning' });
  await delTaxonomy(row.pkId);
  ElMessage.success('删除成功');
  load();
}

onMounted(load);
</script>

<template>
  <div class="app-container">
    <el-alert
      type="info"
      :closable="false"
      title="行业与概念同表存储但严格分型：行业用于安全边际横向中位数校验（每只标的仅 1 个主行业），概念支持多对多标签。"
      class="mb-4"
    />
    <el-tabs v-model="activeType" @tab-change="load">
      <el-tab-pane label="行业分类（INDUSTRY）" name="INDUSTRY" />
      <el-tab-pane label="概念分类（CONCEPT）" name="CONCEPT" />
    </el-tabs>

    <el-form :inline="true" class="mb-3" @submit.prevent="load">
      <el-form-item label="关键字">
        <el-input v-model="keyword" placeholder="编码或名称" clearable @keyup.enter="load" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="load">查询</el-button>
        <el-button type="success" @click="openAdd">新增{{ activeType === 'INDUSTRY' ? '行业' : '概念' }}</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="rows" border>
      <el-table-column prop="code" label="分类编码" width="160" />
      <el-table-column prop="name" label="分类名称" min-width="180" />
      <el-table-column prop="parentCode" label="父级编码" width="140" />
      <el-table-column prop="level" label="层级" width="80" align="center" />
      <el-table-column prop="source" label="来源" width="100" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag :type="row.status === '0' ? 'success' : 'info'" size="small">
            {{ row.status === '0' ? '正常' : '停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip />
      <el-table-column label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑分类' : '新增分类'" width="480px">
      <el-form label-width="90px">
        <el-form-item label="体系">
          <el-tag>{{ form.taxonomyType === 'INDUSTRY' ? '行业（INDUSTRY）' : '概念（CONCEPT）' }}</el-tag>
        </el-form-item>
        <el-form-item label="分类编码">
          <el-input v-model="form.code" :disabled="isEdit" placeholder="如 SW_BANK / CONCEPT_AI" />
        </el-form-item>
        <el-form-item label="分类名称">
          <el-input v-model="form.name" placeholder="如 银行 / 人工智能" />
        </el-form-item>
        <el-form-item label="父级编码">
          <el-input v-model="form.parentCode" placeholder="可选，一级分类留空" />
        </el-form-item>
        <el-form-item label="层级">
          <el-input-number v-model="form.level" :min="1" :max="4" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>
