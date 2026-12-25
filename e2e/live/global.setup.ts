import { test as setup } from '@playwright/test'
import { seed } from './seed.ts'

setup('seed the live stack', async () => {
  setup.setTimeout(180_000)
  await seed()
})
