process.env.NODE_ENV = 'test'

const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { startServer } = require('../src/server')

function fakeServer(onListen) {
  const server = new EventEmitter()
  server.listen = (_port, _host, callback) => {
    onListen()
    queueMicrotask(callback)
  }
  server.close = (callback) => callback?.()
  return server
}

test('server waits for Kipps deduplication index initialization before listening', async () => {
  const calls = []
  let releaseIndexes
  let markIndexesStarted
  const indexesStarted = new Promise((resolve) => { markIndexesStarted = resolve })
  const indexesReady = new Promise((resolve) => { releaseIndexes = resolve })
  const server = fakeServer(() => calls.push('listen'))
  const processRef = new EventEmitter()

  const starting = startServer({
    connect: async () => calls.push('connect'),
    initializeIndexes: async () => {
      calls.push('indexes-started')
      markIndexesStarted()
      await indexesReady
      calls.push('indexes-ready')
    },
    createServer: () => {
      calls.push('create-server')
      return server
    },
    processRef,
  })

  await indexesStarted
  assert.deepEqual(calls, ['connect', 'indexes-started'])
  releaseIndexes()
  assert.equal(await starting, server)
  assert.deepEqual(calls, ['connect', 'indexes-started', 'indexes-ready', 'create-server', 'listen'])
})

test('server does not create or listen on an HTTP server when index initialization fails', async () => {
  let serverCreated = false
  let listened = false
  const failure = new Error('A database error that must not be logged verbatim')
  failure.code = 'INDEX_BUILD_FAILED'

  await assert.rejects(startServer({
    connect: async () => {},
    initializeIndexes: async () => { throw failure },
    createServer: () => {
      serverCreated = true
      return fakeServer(() => { listened = true })
    },
    processRef: new EventEmitter(),
  }), (error) => {
    assert.equal(error.startupStage, 'MongoDB index initialization')
    return true
  })

  assert.equal(serverCreated, false)
  assert.equal(listened, false)
})
