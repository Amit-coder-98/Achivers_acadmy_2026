import { existsSync, readFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const website = 'http://127.0.0.1:5173'
const api = 'http://127.0.0.1:8000'

export function occupiedPort(port) {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', error => error.code === 'EADDRINUSE' ? resolve(true) : reject(error))
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => server.close(() => resolve(false)))
  })
}

export function startService(label, command, args, options = {}, onFailure = () => {}) {
  const child = spawn(command, args, { stdio: 'inherit', windowsHide: true, ...options })
  const service = { label, child, failure: null, intentionalStop: false }
  function fail(error) {
    if (service.intentionalStop || service.failure) return
    service.failure = error
    onFailure(error)
  }
  child.once('error', error => fail(new Error(`${label} could not start: ${error.message}`)))
  child.once('exit', (code, signal) => fail(new Error(`${label} exited unexpectedly (${signal ? `signal ${signal}` : `code ${code}`}). Check the service output above.`)))
  return service
}

export async function waitForService(service, check, timeout = 60000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (service.failure) throw service.failure
    if (service.intentionalStop) throw new Error(`${service.label} was stopped.`)
    const ready = await check()
    if (service.failure) throw service.failure
    if (ready) return
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  throw new Error(`${service.label} did not become ready within ${timeout / 1000} seconds. Check the service output above.`)
}

export function stopService(service) {
  service.intentionalStop = true
  const { child } = service
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
  if (process.platform === 'win32') {
    // The venv launcher can create a second Python process. Stop only our tree.
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
  } else child.kill('SIGTERM')
}

async function apiReady(base, qa, local) {
  try {
    const request = async endpoint => {
      const response = await fetch(`${base}/api/v1/${endpoint}`, { signal: AbortSignal.timeout(1500) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json()
    }
    const health = await request('health')
    const ready = await request('ready')
    return health.service === 'Achivers Academy' && health.qaPreview === qa && ready.status === 'ready'
      && (!(qa || local) || ready.database === 'sqlite')
  } catch { return false }
}

async function frontendReady(qa, local) {
  try {
    const response = await fetch(website, { signal: AbortSignal.timeout(1500) })
    const html = await response.text()
    const title = readFileSync(path.join(root, 'frontend/index.html'), 'utf8').match(/<title>(.*?)<\/title>/)?.[1]
    return response.ok && !!title && html.includes(`<title>${title}</title>`) && await apiReady(website, qa, local)
  } catch { return false }
}

function printReady(qa, alreadyRunning = false) {
  console.log(`\n${qa ? 'Testing preview' : 'Achivers Academy'} ${alreadyRunning ? 'is already running' : 'is ready'}.`)
  console.log(`Website: ${website}\nAPI docs: ${api}/docs`)
  if (qa) console.log('Student: student.preview / Student@12345\nTeacher: teacher.preview / Teacher@12345')
  console.log(alreadyRunning
    ? 'Open the website in your browser. No second server was started.\n'
    : 'Keep this terminal open. Press Ctrl+C to stop both services.\n')
}

async function main() {
  const python = path.join(root, 'backend', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
  const vite = path.join(root, 'frontend/node_modules/vite/bin/vite.js')
  if (!existsSync(python) || !existsSync(vite)) throw new Error('Dependencies are missing. Run npm run setup first.')
  const local = process.argv.includes('--local')
  const qa = process.argv.includes('--qa')
  const fresh = process.argv.includes('--fresh')
  const refresh = process.argv.includes('--refresh')
  if (qa && local) throw new Error('Choose --qa or --local, not both.')
  if ((fresh || refresh) && !qa) throw new Error('--fresh and --refresh require npm run dev:qa.')
  const [apiOccupied, frontendOccupied] = await Promise.all([occupiedPort(8000), occupiedPort(5173)])
  if (apiOccupied || frontendOccupied) {
    if (qa && !fresh && !refresh && apiOccupied && frontendOccupied && await apiReady(api, qa, local) && await frontendReady(qa, local)) {
      printReady(qa, true)
      return
    }
    throw new Error(`Port ${[apiOccupied && '8000', frontendOccupied && '5173'].filter(Boolean).join(' and ')} is already in use. Stop the existing development terminal with Ctrl+C, then run this command again.`)
  }
  let preview
  if (qa) {
    console.log('Preparing the testing preview...')
    const prepared = spawnSync(python, ['backend/scripts/prepare_qa_preview.py', ...(fresh ? ['--fresh'] : []), ...(refresh ? ['--refresh'] : [])], {
      cwd: root, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
    })
    if (prepared.error || prepared.status !== 0) throw new Error(prepared.error?.message || 'Testing preview preparation failed. See the message above.')
    preview = JSON.parse(prepared.stdout)
    console.log(`Testing preview: ${preview.testCount} full papers, ${preview.questionCount} questions.${preview.reused ? ' Existing test results retained.' : ' A new separate local copy was prepared.'}`)
    if (!preview.sourceRefreshed) console.log('To sync updated papers later, stop this preview and run: npm run dev:qa -- --refresh')
  }
  const backendEnvironment = qa
    ? { ...process.env, MONGODB_URI: '', APP_ENV: 'development', SEED_DEMO: 'true', QA_PREVIEW: 'true', SQLITE_PATH: preview.sqlitePath, JWT_SECRET: '' }
    : local
      ? { ...process.env, MONGODB_URI: '', APP_ENV: 'development', SEED_DEMO: 'true', QA_PREVIEW: 'false' }
      : process.env
  if (local) console.log('Explicit local mode: using the development SQLite database; Atlas settings are preserved in backend/.env.')
  const services = []
  let stopping = false
  let finish
  const ended = new Promise(resolve => { finish = resolve })
  function stop(code, message) {
    if (stopping) return
    stopping = true
    for (const service of services) service.intentionalStop = true
    if (message) (code ? console.error : console.log)(message)
    for (const service of services) stopService(service)
    process.exitCode = code
    finish()
  }
  const onSignal = () => stop(0, '\nStopped the development services.')
  const onFailure = error => stop(1, error.message)
  process.on('SIGINT', onSignal)
  process.on('SIGTERM', onSignal)
  try {
    console.log('Starting API on port 8000; waiting for database readiness...')
    const backend = startService('API', python, ['-m', 'uvicorn', 'app.main:app', '--app-dir', 'backend', '--host', '127.0.0.1', '--port', '8000'], { cwd: root, env: backendEnvironment }, onFailure)
    services.push(backend)
    await waitForService(backend, () => apiReady(api, qa, local))
    if (stopping) return
    console.log('API is ready. Starting website on port 5173...')
    const frontend = startService('Website', process.execPath, [vite, '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: path.join(root, 'frontend') }, onFailure)
    services.push(frontend)
    await waitForService(frontend, () => frontendReady(qa, local))
    if (stopping) return
    printReady(qa)
    await ended
  } catch (error) { stop(1, error.message) }
  finally {
    process.removeListener('SIGINT', onSignal)
    process.removeListener('SIGTERM', onSignal)
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1 })
}
