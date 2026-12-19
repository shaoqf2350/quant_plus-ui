import { defineConfig, loadEnv } from 'vite';
import createPlugins from './vite/plugins/index.js';
import autoprefixer from 'autoprefixer'; // css自动添加兼容性前缀

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd());
  return {
    // 部署生产环境和开发环境下的URL。
    // 默认情况下，vite 会假设你的应用是被部署在一个域名的根路径上
    // 例如 https://www.ruoyi.vip/。如果应用被部署在一个子路径上，你就需要用这个选项指定这个子路径。例如，如果你的应用被部署在 https://www.ruoyi.vip/admin/，则设置 baseUrl 为 /admin/。
    base: env.VITE_APP_CONTEXT_PATH,
    // 独立缓存目录：避免与历史 node_modules/.vite 缓存冲突时的批量清理
    cacheDir: env.VITE_APP_CACHE_DIR || 'node_modules/.vite-dev',
    resolve: {
      tsconfigPaths: true,
      extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.vue']
    },
    // https://cn.vitejs.dev/config/#resolve-extensions
    plugins: createPlugins(env, command === 'build'),
    build: {
      chunkSizeWarningLimit: 1500,
      rolldownOptions: {
        checks: {
          invalidAnnotation: false,
          pluginTimings: false
        }
      }
    },
    server: {
      host: '0.0.0.0',
      // 允许通过 cpolar 等内网穿透域名访问（vite 默认只放行 localhost，会报 Blocked request）
      // 只放行指定后缀，不要写 true，避免关闭 DNS rebinding 防护
      allowedHosts: ['.r59.cpolar.top'],
      port: Number(env.VITE_APP_PORT),
      open: true,
      proxy: {
        [env.VITE_APP_BASE_API]: {
          // 默认 8080 明文；后端只开 8443(TLS) 时由 .env.development 的 VITE_APP_PROXY_TARGET 覆盖
          target: env.VITE_APP_PROXY_TARGET || 'http://localhost:8080',
          changeOrigin: true,
          secure: false, // 允许自签证书（8443 场景）
          ws: true,
          rewrite: path => path.replace(new RegExp('^' + env.VITE_APP_BASE_API), '')
        }
      }
    },
    css: {
      preprocessorOptions: {
        scss: {
          // additionalData: '@use "@/assets/styles/variables.module.scss as *";'
          // javascriptEnabled: true
        }
      },
      postcss: {
        plugins: [
          // 浏览器兼容性
          autoprefixer(),
          {
            postcssPlugin: 'internal:charset-removal',
            AtRule: {
              charset: atRule => {
                atRule.remove();
              }
            }
          }
        ]
      }
    }
  };
});
