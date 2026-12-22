# DSP 管理系统

基于 Next.js、React、TypeScript 和项目自有 shadcn/ui 组件构建的 DSP 管理项目，包含数据驾驶舱、实时看板和个人设置等页面。可运行的 Web demo 位于 `web-demo/`，项目资料保留在仓库根目录。

## 本地开发

安装 Node.js 24，并启用 Corepack，使用 `web-demo/package.json` 指定的 pnpm 版本。

```sh
corepack enable
cd web-demo
pnpm install --frozen-lockfile
pnpm dev
```

访问 http://localhost:3000。

## 消息中心联动演示

在 `web-demo/` 运行 `pnpm dev --hostname 127.0.0.1 --port 8766` 后打开系统管理的「消息中心管理」。在「系统消息」编辑已登记规则。点击页头「重置演示数据」旁的「模拟消息」，选择问题件超时提醒、理赔申诉需补充材料或派送异常提醒，再点击「打开车队收件箱」查看结果。在「人工消息」保存公告草稿、发布和查看记录，在「用户反馈」查阅对话。 [打开消息中心管理](http://127.0.0.1:8766/system/message-center)

在「消息主体」维护发送者的中文、英文、西班牙文名称、头像和状态。禁用主体会停用关联的系统消息，重新启用主体后需到「系统消息」逐条恢复发送。

在[车队工作空间](http://127.0.0.1:8766/?org=org-1)点击顶部铃铛打开消息抽屉，点击右下角 GOFO AI 助手提交反馈。总部在「用户反馈」查阅对话并批量或按人导出。DSP 管理 App 沿用自己的静态演示入口及启动方式，默认读取 Web 8766 端口的共享数据。本地开发未连接数据库时，公告、预警、消息主体、收件状态和反馈保存在 Web 演示服务进程中，可在「消息中心管理」重置。

## 检查与生产运行

```sh
cd web-demo
pnpm lint
pnpm build
pnpm start
```

## Vercel 发布

在现有 Vercel 项目的 **Build and Deployment → Root Directory** 中填写 `web-demo`。设置从下一次部署起生效，生产域名和页面路径保持不变。

### 消息中心联动演示

Web 与 App 维持各自的 Vercel 项目。Web 的 Production 环境需要以下变量。仅使用演示数据，不要接入真实业务库。

| 名称 | 值或用途 |
| --- | --- |
| `NEXT_PUBLIC_DSP_MESSAGE_DEMO` | 构建前设置为 `1`，修改后重新构建 |
| `DSP_MESSAGE_DATABASE_URL` | 专属 Neon PostgreSQL 的池化连接串，使用 TLS。使用 Vercel CLI 创建资源时指定 `--prefix DSP_MESSAGE`，确认生成的变量名为 `DSP_MESSAGE_DATABASE_URL`。账号需有首次创建表及读写权限 |
| `DSP_MESSAGE_ADMIN_PASSWORD` | 单独生成的强随机密码，仅服务端可见。在消息中心管理页用 `admin` 及该密码登录。登录会话有效期为 8 小时，退出登录时清除 |
| `DSP_MESSAGE_DEMO_ORIGINS` | `https://dsp-fleet-app-demo.vercel.app`，额外域名以半角逗号分隔，不加结尾斜杠 |

先部署 Web，确认管理页认证和车队收件箱正常后再部署 App。App 的 `vercel.json` 将消息接口、主体头像和示例图片转发至 Web 生产域名。不要将数据库连接串或密码写入 App、Git 或公开环境变量。两个站点仅用于受控演示，车队端仍使用模拟账号。预览与生产数据应隔离，禁止使用线上库运行测试或重置。

PostgreSQL 首次访问自动初始化 `dsp_message_demo_v1`。本地 `pnpm dev` 不配置数据库时沿用内存模式。测试时用 `NEXT_PUBLIC_DSP_MESSAGE_DEMO=1 pnpm build`，用相同的隔离测试库和管理密码启动两个 Next.js 本地实例，设置 `DSP_TEST_PORTS` 为两个端口（如 `18931,18932`），在 `web-demo/` 运行 `node --test scripts/test-message-deployment.mjs`。该测试会在专用测试库内创建并撤回测试消息、写入反馈和修改免打扰偏好。

## 项目目录

- `web-demo/src/app`：路由与全局样式
- `web-demo/src/components`：基础组件与布局
- `web-demo/src/features`：业务功能
- `web-demo/src/services`、`web-demo/src/mocks`：服务接口与模拟数据
- `web-demo/public/assets`：页面静态资源
- `web-demo/demo`：独立 HTML 预览
- `参考文档`、`切图`：需求参考与设计资源

当前项目包含模拟数据，接入真实业务服务前请检查服务实现。UI 开发遵循 `AGENTS.md` 和 `ui-standards.md`。
