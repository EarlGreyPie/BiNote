import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
    // 무작위 곡을 수백 개 셈하는 시험은 따로 돌리면 2-4초지만, 파일 500개를 함께 돌리면 기본 5초를 넘긴다. 확인하는 것은 그대로다
    testTimeout: 20_000,
  },
});
