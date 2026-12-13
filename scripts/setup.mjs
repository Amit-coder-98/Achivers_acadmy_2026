import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const python = path.join(root, 'backend', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
function run(command, args, cwd = root) {
  const child = spawnSync(command, args, { cwd, stdio: 'inherit', windowsHide: true })
  if (child.error || child.status !== 0) { console.error(child.error?.message || 'Setup failed. Check the command output above.'); process.exit(child.status || 1) }
}
if (!existsSync(python)) run(process.platform === 'win32' ? 'python' : 'python3', ['-m', 'venv', 'backend/.venv'])
run(python, ['-m', 'pip', 'install', '-r', 'backend/requirements.txt'])
const npmEntry = process.env.npm_execpath
if (!npmEntry) { console.error('Run this script with npm run setup.'); process.exit(1) }
run(process.execPath, [npmEntry, '--prefix', 'frontend', 'ci'])
console.log('\nSetup complete. Run npm run dev to start the API and frontend together.\n')
