/**
 * 脚本名称：WebDAV 监控视频自动清理 (文件名日期识别版)
 * 适用环境：青龙面板 + CloudDrive2 / 123网盘
 * * 环境变量配置：
 * WEBDAV_URL: WebDAV服务地址 (如 http://192.168.1.5:19798/dav/123Pan)
 * WEBDAV_USER: 用户名
 * WEBDAV_PASS: 密码
 * TARGET_DIR: 监控视频根目录 (如 /仓库后)
 * TOTAL_CAPACITY_GB: 网盘总容量GB (如 2048)
 * SAFE_THRESHOLD: 清理目标比例 (如 0.85 代表清理到85%停止)
 */
const { createClient } = require("webdav");
const dayjs = require("dayjs");

// --- 1. 配置初始化 ---
const config = {
    url: process.env.WEBDAV_URL,
    user: process.env.WEBDAV_USER,
    pass: process.env.WEBDAV_PASS,
    targetDir: process.env.TARGET_DIR || "/",
    maxThreshold: 0.9, // 90% 触发
    safeThreshold: parseFloat(process.env.SAFE_THRESHOLD) || 0.85, // 清理到 85% 停止
    totalCapacityBytes: (parseInt(process.env.TOTAL_CAPACITY_GB) || 2048) * 1024 * 1024 * 1024 
};

// --- 2. 启动日志打印 (完整保留) ---
console.log("======= 🚀 脚本初始化配置 =======");
console.log(`📍 WebDAV地址: ${config.url}`);
console.log(`👤 用户名: ${config.user}`);
console.log(`📂 目标目录: ${config.targetDir}`);
console.log(`📊 预设总容量: ${(config.totalCapacityBytes / 1024**3).toFixed(2)} GB`);
console.log(`⚠️ 触发阈值: ${config.maxThreshold * 100}% / 停止阈值: ${config.safeThreshold * 100}%`);
console.log("================================\n");

// --- 3. 日期解析核心逻辑 ---
function parseDateFromFilename(item) {
    const filename = item.filename;
    // 匹配格式: 20260225-233747
    const match = filename.match(/(\d{8})-(\d{6})/);
    
    if (match) {
        const d = match[1]; // 20260225
        const t = match[2]; // 233747
        const isoStr = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)} ${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}`;
        return dayjs(isoStr).unix();
    }
    // 匹配失败则保底使用文件修改时间
    return dayjs(item.lastmod).unix();
}

async function run() {
    // 校验基础变量
    if (!config.url || !config.user || !config.pass) {
        console.error("❌ 错误: 环境变量 WEBDAV_URL, WEBDAV_USER 或 WEBDAV_PASS 未配置！");
        return;
    }

    const client = createClient(config.url, {
        username: config.user,
        password: config.pass
    });

    try {
        let allFiles = []; 
        let mp4Files = [];

        // 4. 深度递归扫描
        console.log(`🔍 正在深度扫描目录: ${config.targetDir} ...`);
        async function scanDirectory(path) {
            const items = await client.getDirectoryContents(path);
            for (const item of items) {
                if (item.type === "directory") {
                    await scanDirectory(item.filename);
                } else if (item.type === "file") {
                    allFiles.push(item);
                    if (item.basename.toLowerCase().endsWith(".mp4")) {
                        item.realTimestamp = parseDateFromFilename(item);
                        mp4Files.push(item);
                    }
                }
            }
        }

        await scanDirectory(config.targetDir);
        
        console.log(`✅ 扫描完成！`);
        console.log(`总计文件数: ${allFiles.length} 个`);
        console.log(`MP4文件数: ${mp4Files.length} 个`);

        // 5. 排序（按解析出的时间，由旧到新）
        mp4Files.sort((a, b) => a.realTimestamp - b.realTimestamp);

        // 6. 打印前10个最旧文件 (调试用)
        console.log("\n📜 最旧的10个MP4文件列表 (待清理序列):");
        mp4Files.slice(0, 10).forEach((f, index) => {
            const timeStr = dayjs.unix(f.realTimestamp).format("YYYY-MM-DD HH:mm:ss");
            console.log(`[${index + 1}] ${timeStr} | ${f.filename}`);
        });
        if (mp4Files.length > 10) console.log(`... 还有 ${mp4Files.length - 10} 个文件未列出`);
        console.log("");

        // 7. 循环删除逻辑
        let deletedCount = 0;
        let isFirstCheck = true;

        while (true) {
            let usedBytes = 0;
            let totalBytes = config.totalCapacityBytes;

            // 实时获取或模拟容量
            try {
                const quota = await client.getQuota();
                if (quota && quota.used > 0) {
                    usedBytes = quota.used;
                    if (quota.total > 0) totalBytes = quota.total;
                } else { throw new Error(); }
            } catch (e) {
                // 如果API不支持配额，通过扫描的文件列表累加
                usedBytes = allFiles.reduce((acc, f) => acc + (f.size || 0), 0);
            }

            const currentRatio = usedBytes / totalBytes;
            const currentGB = (usedBytes / 1024**3).toFixed(2);
            const ratioPercent = (currentRatio * 100).toFixed(2);
            
            console.log(`📊 当前容量占用: ${currentGB} GB (${ratioPercent}%)`);

            if (isFirstCheck) {
                if (currentRatio < config.maxThreshold) {
                    console.log(`✅ 占用未达 ${config.maxThreshold * 100}%，任务安全结束。`);
                    break;
                }
                console.log(`🚨 占用超过阈值，开始清理直到降至 ${config.safeThreshold * 100}%...`);
                isFirstCheck = false;
            } else if (currentRatio < config.safeThreshold) {
                console.log(`✨ 已降至安全线 ${config.safeThreshold * 100}% 以下，清理任务完成。`);
                break;
            }

            // 执行逐个删除
            if (mp4Files.length > 0) {
                const target = mp4Files.shift(); 
                console.log(`🗑️ 正在删除 [${++deletedCount}]: ${target.filename} (${(target.size / 1024**2).toFixed(2)} MB)`);
                
                await client.deleteFile(target.filename);
                
                // 实时更新模拟列表
                allFiles = allFiles.filter(f => f.filename !== target.filename);
                // 保护性延迟
                await new Promise(r => setTimeout(r, 600));
            } else {
                console.log("❌ 警告: 已无更多 .mp4 文件可供删除，但空间仍未达标。");
                break;
            }
        }

        console.log(`\n🏁 脚本运行结束，共清理文件: ${deletedCount} 个。`);

    } catch (error) {
        console.error("\n🔥 脚本运行发生异常:");
        console.error(error.message);
    }
}

run();