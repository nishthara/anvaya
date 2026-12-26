import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { describe, expect, it, vi } from 'vitest'
import { clearAway, endsWholly } from '../../scripts/integrate/afterwards.js'

const newFolder = () => mkdtemp(join(tmpdir(), 'anvaya-afterwards-'))
/** Like Chrome, whose helpers go on for a moment after it has ended itself. */
const starts = (code: string, ...given: string[]) =>
  spawn('sh', ['-c', code, 'sh', ...given], { stdio: ['ignore', 'ignore', 'pipe'] })

describe('ending Chrome', () => {
  it('waits for its helpers too, as they still write into its folder', async () => {
    const file = join(await newFolder(), 'late')
    const end = endsWholly(starts('(sleep 0.5; echo x > "$1") & wait', file))
    await sleep(100)
    await end()
    expect(existsSync(file)).toBe(true)
    await clearAway(join(file, '..'))
  })

  it('doesn’t wait for ever for one that never ends', async () => {
    const end = endsWholly(starts('trap "" TERM; sleep 5 & wait; wait'), 300)
    await sleep(100)
    const begun = Date.now()
    await end()
    expect(Date.now() - begun).toBeLessThan(3000)
  })

  it('has nothing to wait for when it ended before, or never began', async () => {
    const before = starts('exit 1')
    const [end, never] = [endsWholly(before), endsWholly(spawn('/nowhere/chrome', { stdio: 'pipe' }))]
    await sleep(300)
    await Promise.all([end(), never()])
    expect(before.exitCode).toBe(1)
  })
})

describe('clearing a folder away', () => {
  it('tries again while something is still written into it', async () => {
    const folder = await newFolder()
    await mkdir(join(folder, 'Default'))
    const writes = starts('i=0; while [ -d "$1" ]; do i=$((i+1)); : > "$1/$i" || exit; done', join(folder, 'Default'))
    await sleep(100)
    void sleep(600).then(() => writes.kill())
    await clearAway(folder).finally(() => writes.kill())
    expect(existsSync(folder)).toBe(false)
  })

  it('says which one can’t be cleared, and makes nothing fail for it', async () => {
    const folder = await newFolder()
    await writeFile(join(folder, 'file'), 'x')
    const says = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
    // Below a file there is no folder.
    await clearAway(join(folder, 'file', 'below'))
    const said = says.mock.calls.join('')
    says.mockRestore()
    expect(said).toContain(`${join(folder, 'file', 'below')} couldn’t be cleared away`)
    await clearAway(folder)
  })
})
