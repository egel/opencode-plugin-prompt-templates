import { defineConfig } from "vitest/config"

export default defineConfig({
  // Worker forks crash (OOM/SIGSEGV) under Node 26; in-band/threads is stable.
  pool: "threads",
  test: {
    include: ["src/*.test.ts"],
  },
})
