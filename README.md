---

# WebDAV-Monitor-Cleaner

🚀 **一款专为监控视频设计的 WebDAV 自动清理工具**。基于 Node.js 开发，完美适配青龙面板、Docker 等环境，支持根据文件名日期精准识别并循环清理过期的 .mp4 文件。

## 🌟 项目亮点

* **📅 智能日期识别**：不同于常规脚本依赖不可靠的系统修改时间（mtime），本项目通过**正则表达式**直接从文件名（如 `20260225-233747`）中提取原始拍摄时间，排序更精准。
* **📂 深度递归扫描**：全量遍历所有子文件夹，无论监控视频藏得多深都能精准定位。
* **♻️ 双阈值循环清理**：支持设置“触发阈值（如90%）”与“安全目标（如85%）”。一旦触发，自动循环删除最旧文件，直到空间达标，无需多次手动干预。
* **🛠️ 强健的容错机制**：当 WebDAV 接口无法返回容量信息（如 123 网盘）时，程序会自动累加扫描到的文件大小，结合预设总容量进行智能计算。
* **📊 详细日志输出**：启动即打印核心变量，展示扫描统计及待删除队列前 10 位，运维状态一目了然。

---

## 🏗️ 架构设计

程序遵循 **“扫描 -> 评估 -> 排序 -> 循环清理”** 的闭环逻辑：

1. **Init**: 加载环境变量，初始化 WebDAV 客户端。
2. **Scan**: 递归遍历 `TARGET_DIR`，利用正则引擎解析文件名中的 Unix 时间戳。
3. **Evaluate**: 调用 `getQuota` 获取配额，若失败则切换为手动计算模式。
4. **Process**:
* 若 `Used > maxThreshold` $\rightarrow$ 开始清理。
* `While (Used > safeThreshold)` $\rightarrow$ 逐个删除 `mp4Files[0]`。


5. **Finish**: 输出清理总数并结束任务。


```markdown
### 🔄 工作流图解 (Workflow)

```mermaid
graph TD
    A[开始任务] --> B{读取环境变量}
    B --> C[初始化 WebDAV 客户端]
    C --> D[深度递归扫描目录]
    D --> E[解析文件名日期并排序]
    E --> F{获取容量配额}
    F -- 失败 --> G[累加文件大小计算占用]
    F -- 成功 --> H[获取实时占用百分比]
    G --> I{占用 > 90% ?}
    H --> I
    I -- 否 --> J[结束任务]
    I -- 是 --> K[删除队列中最旧的一个 MP4]
    K --> L[更新/模拟当前占用比例]
    L --> M{占用 < 85% ?}
    M -- 否 --> K
    M -- 是 --> J

```


---

## 🚀 快速上手

### 1. 依赖准备

项目依赖 `webdav` 和 `dayjs` 库。在青龙面板或本地环境中执行：

```bash
npm install webdav dayjs

```

### 2. 环境变量配置

在 GitHub Action、青龙面板或 Docker 环境变量中添加以下参数：

| 变量名 | 示例值 | 说明 |
| --- | --- | --- |
| `WEBDAV_URL` | `http://1.2.3.4:19798/dav/123Pan` | WebDAV 服务完整地址 |
| `WEBDAV_USER` | `admin` | 用户名 |
| `WEBDAV_PASS` | `password` | 密码 |
| `TARGET_DIR` | `/仓库后` | 监控文件存放的根目录 |
| `TOTAL_CAPACITY_GB` | `2048` | 网盘总容量 (单位 GB) |
| `SAFE_THRESHOLD` | `0.8` | 清理到此比例停止 (0.8 代表 80%) |

---

## 💻 使用示例

### 青龙面板配置

1. 新建脚本 `cleaner.js` 并粘贴代码。
2. 在**依赖管理**安装 `webdav` 和 `dayjs`。
3. 添加**定时任务**：`task cleaner.js`。
4. 设置 **Cron 表达式**：`0 0 12 * * *` (每天中午12点执行)。

---

## 🛠️ 依赖库

* [webdav](https://www.google.com/search?q=https://www.npmjs.com/package/webdav) - 强大的 WebDAV 客户端库。
* [dayjs](https://www.npmjs.com/package/dayjs) - 轻量级日期处理库。

---

## ⚖️ 开源协议

[MIT License](https://www.google.com/search?q=LICENSE)

---
