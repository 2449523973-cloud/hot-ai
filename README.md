# HOT AI 热爱 - 社媒AI自动化营销平台

> v2.2.0 — 让 AI 接管你的社媒运营全流程

HOT AI 是一个全栈社媒 AI 自动化营销平台，覆盖内容创作、AIGC 图片/视频生成、
多平台发布、数据分析、账号管理和自动化任务调度。

**在线体验**: http://101.33.240.55:8090

---

## 功能全景

### 工作台
| 模块 | 功能 |
|------|------|
| 📊 数据概览 | Dashboard，Hero 轮播，热门趋势，核心指标卡片 |
| ✍️ 内容管理 | 内容 CRUD，发布状态追踪，精选管理 |
| 🤖 AI 创作 | 图文/视频帖子生成，多模型切换，参考素材嵌入 |
| 🎨 AI 画室 | 文生图/图生图/视频生成，10+ AI 模型可选 |
| 🖼️ 无限画布 | 可视化故事板编辑器，分镜脚本，视频拼接 |
| 📅 发布日历 | 内容排期，发布日历视图 |

### 管理
| 模块 | 功能 |
|------|------|
| 👤 账号中心 | 多平台账号管理（小红书/抖音/视频号/微博等13个平台） |
| ⏰ 自动化任务 | Cron 定时发布，内容自动生成，状态监控 |
| 🗂️ 素材库 | 图片/视频素材管理，在线编辑，去水印 |
| 📋 风格模板 | 内容模板 CRUD，多平台适配，一键使用 |

### 系统
| 模块 | 功能 |
|------|------|
| 🖥️ 模型设置 | AI 模型配置与测试（DeepSeek/GPT/Gemini/GLM/Doubao 等） |
| 📝 发帖日志 | 发布记录分页查看，状态追踪 |
| ⚙️ 后台管理 | 用户管理，角色权限，系统设置，Logo 上传 |

### 专业能力
| 能力 | 说明 |
|------|------|
| 🔗 链接解析 | 社媒链接内容提取，去水印下载，解析入库 |
| 📤 多平台发布 | 批量发布到小红书/抖音/微博等平台 |
| 📈 热门趋势 | 实时热点追踪，话题推荐 |
| 🤖 Agent 系统 | 后台自动任务执行，队列管理 |
| 🌓 深浅主题 | 浅色/灰色双主题切换，记忆用户偏好 |

---

## AI 模型支持

| 模型 | 用途 |
|------|------|
| DeepSeek V4 Flash / Pro | 文字生成，内容创作 |
| GPT-5 Chat / Nano | 多模态生成 |
| Gemini 3 Flash / Pro | 图片理解与生成 |
| GLM-5 | 文字生成 |
| Q3 Pro / Turbo | 文字生成 |
| Hy3 Preview | 文字生成 |
| Doubao Seedance 1.0 Lite / Pro | 视频生成 |
| GK-4.1 Fast Reasoning | 推理加速 |

---

## 技术栈

**前端**
- 原生 JavaScript SPA（12,588 行）
- CSS 变量主题系统（浅色/灰色双主题）
- localStorage 本地持久化
- 响应式设计（桌面+移动端）

**后端**
- Node.js + Express (ESM)
- JWT 认证（Bearer Token）
- bcryptjs 密码哈希
- multer 文件上传
- 内存存储（Map），演示够用
- CORS 跨域支持

**代码组织**
- `frontend/` — SPA 前端（CSS + JS 模块化拆分）
- `backend/` — Express API 服务
- 已有 React 复刻版见关联项目

---

## 快速启动

### 1. 后端

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

后端运行在 `http://localhost:3001`

### 2. 前端

开发时直接打开 `frontend/index.html` 或使用任意静态服务器：

```bash
cd frontend
npx serve .
```

生产模式后端会自动 serve 前端静态文件：

```bash
NODE_ENV=production npm start
```

### 3. 默认账号

- 邮箱: `admin@hotai.com`
- 密码: `admin123`

---

## API 端点

所有业务 API 在 `/api/social` 前缀下。Auth 和 Health 在根路径。

### 认证
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/register` | 注册 |
| POST | `/auth/login` | 登录 |
| GET | `/auth/me` | 当前用户 |
| POST | `/auth/change-password` | 修改密码 |

### 核心业务
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/social/dashboard` | 仪表盘数据 |
| GET | `/api/social/trending` | 热门趋势 |
| GET/POST | `/api/social/contents` | 内容管理 |
| GET/POST | `/api/social/media` | 素材库 |
| GET/POST | `/api/social/tasks` | 自动化任务 |
| GET/POST | `/api/social/templates` | 风格模板 |
| GET/POST | `/api/social/accounts` | 账号管理 |
| GET/POST | `/api/social/hero` | Hero 轮播 |

### AIGC
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/social/aigc/image` | AI 图片生成 |
| POST | `/api/social/aigc/video` | AI 视频生成 |
| POST | `/api/social/aigc/text` | AI 文字生成 |
| GET | `/api/social/aigc/video/models` | 可用视频模型 |

### 其他
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/social/ai/generate` | 通用 AI 生成 |
| POST | `/api/social/chat` | AI 聊天 |
| POST | `/api/social/edit/*` | 图片/视频编辑 |
| POST | `/api/social/parse-link/*` | 链接解析 |
| POST | `/api/social/publish` | 发布 |
| GET/POST | `/api/social/admin/*` | 后台管理 |
| GET | `/api/social/agent/*` | Agent 系统 |

---

## 关联项目

本项目基于公开页面的 clean-room 实现，已有两个 React 复刻版本：

| 项目 | 说明 | 仓库 |
|------|------|------|
| content-hub-replica | 内容中心 + AI 生产线（React + Express） | [GitHub](https://github.com/2449523973-cloud/content-hub-replica) |
| xhs-social-replica | 小红书工作流 + HOT AI 登录/Dashboard（React） | [GitHub](https://github.com/2449523973-cloud/xhs-social-replica) |

---

## 部署

### Vercel

后端通过 `vercel.json` 配置部署为 Serverless Functions：

```bash
vercel
vercel env add JWT_SECRET production
vercel --prod
```

### 阿里云函数计算

```bash
npm run package:aliyun
# 上传 .deploy/content-hub-aliyun.zip
```

---

## 合规说明

- 本项目基于公开可观察的页面行为做 clean-room 实现
- 不包含原站源码、私有接口、私有数据或登录绕过
- 所有 AI 端点默认返回演示数据，接入真实 Key 后自动切换
- 演示登录不请求原站，密码不保存到远程

---

## 工程结构

```
hotai/
├── frontend/
│   ├── index.html          # 主 SPA 页面
│   ├── login.html          # 独立登录页
│   ├── css/
│   │   └── main.css        # 主样式表（1,906 行）
│   └── js/
│       ├── core.js         # 认证、工具函数、导航（245 行）
│       ├── pages.js        # 所有页面渲染器（2,203 行）
│       └── chat.js         # 聊天、画室、画布（7,240 行）
├── backend/
│   ├── package.json
│   ├── src/
│   │   ├── index.js        # 主入口
│   │   ├── config/         # 环境配置
│   │   ├── middleware/     # JWT 认证中间件
│   │   └── routes/         # 19 个路由模块
│   └── .env.example
├── docs/                   # 文档
└── README.md
```

---

## License

MIT
