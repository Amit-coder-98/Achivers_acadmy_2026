import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import test from 'node:test'
import { occupiedPort, startService, stopService, waitForService } from './dev.mjs'

test('a service exiting with code zero before readiness is reported as a failure', async () => {
  const service = startService('API', process.execPath, ['-e', 'process.exit(0)'], { stdio: 'ignore' })
  try {
    await assert.rejects(waitForService(service, async () => false, 3000), /API exited unexpectedly \(code 0\)/)
  } finally { stopService(service) }
})

test('a process that never becomes ready times out and can be stopped', async () => {
  const service = startService('Website', process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
  try {
    await assert.rejects(waitForService(service, async () => false, 100), /Website did not become ready/)
  } finally { stopService(service) }
})

test('port checks detect an existing listener and release their own probe', async () => {
  const server = createServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  try { assert.equal(await occupiedPort(port), true) }
  finally { await new Promise(resolve => server.close(resolve)) }
  assert.equal(await occupiedPort(port), false)
  assert.equal(await occupiedPort(port), false)
})
