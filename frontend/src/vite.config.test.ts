/// <reference types="node" />

import { readFileSync } from 'fs'
import { dirname, resolve } from 'path'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'

describe('vite config', () => {
  it('proxies api and cover requests to the backend', () => {
    const configPath = resolve(dirname(fileURLToPath(import.meta.url)), '../vite.config.ts')
    const contents = readFileSync(configPath, 'utf-8')

    expect(contents).toMatch(/['"]\/api['"]\s*:\s*{/)
    expect(contents).toMatch(/['"]\/covers['"]\s*:\s*{/)
  })
})
