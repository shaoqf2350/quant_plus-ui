import HighLight from '@highlightjs/vue-plugin';
import { ElDialog, provideGlobalConfig } from 'element-plus';
import { createApp } from 'vue';
import VxeUIPlugin, { VxeUI } from 'vxe-pc-ui';
import VxeTablePlugin from 'vxe-table';
import 'virtual:uno.css';
import 'element-plus/theme-chalk/dark/css-vars.css';
import '@/assets/styles/index.scss';
import 'highlight.js/styles/atom-one-dark.css';
import 'highlight.js/lib/common';
import 'virtual:svg-icons-register';
import 'vxe-pc-ui/lib/style.css';
import 'vxe-table/lib/style.css';
import i18n from '@/lang/index';
import ElementIcons from '@/plugins/svgicon';
import App from './App.vue';
import directive from './directive';
import plugins from './plugins/index';
import './permission';
import router from './router';
import store from './store';

VxeUI.setConfig({
  zIndex: 999999
});

ElDialog.props.closeOnClickModal.default = false;

const app = createApp(App);

app.use(HighLight);
app.use(ElementIcons);
app.use(store);
app.use(router);
app.use(i18n);
app.use(VxeUIPlugin);
app.use(VxeTablePlugin);
app.use(plugins);
directive(app);

// 表格悬浮提示（show-overflow-tooltip）统一挂到全局 popper 容器：
// Element Plus 默认把表格 tooltip 挂进 tableWrapper（html{zoom} 缩放子树），会绕过
// assets/styles/tokens/_scale.scss 的弹层反向缩放修正，导致提示框错位；
// 此处收编到 el-popper-container-* 容器（id 前缀与 _scale.scss 的修正选择器一致）。
const tableTooltipContainer = document.createElement('div');
tableTooltipContainer.id = 'el-popper-container-table-tooltip';
document.body.appendChild(tableTooltipContainer);
provideGlobalConfig({ table: { tooltipOptions: { appendTo: '#el-popper-container-table-tooltip' } } } as any, app, true);

app.mount('#app');
