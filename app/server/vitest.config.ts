import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// 本地从仓库根目录 .env 读取 DATABASE_URL；CI 直接提供环境变量。
try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
} catch {
  // 没有 .env 时使用已有环境变量。
}

export default defineConfig({
  test: {
    // 集成测试共用一个数据库，串行执行，避免互相干扰。
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
