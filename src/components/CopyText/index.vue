<template>
  <span class="copy-text" :class="{ 'copy-text--truncate': truncate }">
    <span class="copy-text__value" :title="titleAttr">{{ display }}</span>
    <button
      v-if="showCopy && hasValue"
      type="button"
      class="copy-text__btn"
      :title="`复制${label}`"
      :aria-label="`复制${label}`"
      @click.stop="copy"
    >
      复制
    </button>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ElMessage } from 'element-plus';

/**
 * 可复制的文本展示组件。
 *
 * 为什么不用 el-tooltip 的 show-overflow-tooltip：
 * 表格嵌在 el-drawer 里时，popper 定位会跟随抽屉的 transform/滚动容器漂移，出现提示错位；
 * 且 popper 内容无法选中复制。这里改用原生 title（跟随光标、不会错位）+ 复制按钮，
 * 同时让文本本身保持可选中（user-select: text）。
 */
const props = withDefaults(
  defineProps<{
    /** 要展示/复制的原始文本 */
    text?: string | number | null;
    /** 字段名，用于复制成功提示与按钮提示 */
    label?: string;
    /** 没有值时的占位符 */
    placeholder?: string;
    /** 是否显示复制按钮 */
    showCopy?: boolean;
    /** 是否单行省略（表格内用） */
    truncate?: boolean;
    /** 是否输出原生 title 悬停提示 */
    showTitle?: boolean;
  }>(),
  {
    text: '',
    label: '内容',
    placeholder: '—',
    showCopy: true,
    truncate: false,
    showTitle: true
  }
);

const raw = computed(() => (props.text === null || props.text === undefined ? '' : String(props.text)).trim());
const hasValue = computed(() => raw.value !== '');
const display = computed(() => (hasValue.value ? raw.value : props.placeholder));
const titleAttr = computed(() => (props.showTitle && hasValue.value ? raw.value : undefined));

async function copy() {
  const value = raw.value;
  if (!value) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
    } else {
      fallbackCopy(value);
    }
    ElMessage.success(`${props.label}已复制`);
  } catch {
    try {
      fallbackCopy(value);
      ElMessage.success(`${props.label}已复制`);
    } catch {
      ElMessage.error('复制失败，请手动选中文本复制');
    }
  }
}

/** http 非安全上下文（如内网穿透 http 域名）下 navigator.clipboard 不可用时的兜底 */
function fallbackCopy(value: string) {
  const ta = document.createElement('textarea');
  ta.value = value;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, value.length);
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  if (!ok) throw new Error('execCommand copy failed');
}
</script>

<style scoped>
.copy-text {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  vertical-align: middle;
}

.copy-text--truncate {
  display: flex;
  width: 100%;
  min-width: 0;
}

.copy-text__value {
  /* 允许鼠标选中复制 */
  user-select: text;
  line-height: 1.4;
}

.copy-text--truncate .copy-text__value {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.copy-text__btn {
  flex: 0 0 auto;
  padding: 0 2px;
  border: none;
  background: transparent;
  color: var(--el-color-primary);
  font-size: 12px;
  line-height: 1.4;
  cursor: pointer;
  opacity: 0.85;
}

.copy-text__btn:hover {
  opacity: 1;
  text-decoration: underline;
}
</style>
