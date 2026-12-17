import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, type Socket } from "node:net";
import { performance } from "node:perf_hooks";
import test, { type TestContext } from "node:test";
import mongoose from "mongoose";
import { getMongoConnectionOptions } from "../../src/lib/mongodb-options";

test("an unset optional socket bound preserves every existing connection option", () => {
  const expected = { bufferCommands: false, serverSelectionTimeoutMS: 10_000 };
  assert.deepEqual(getMongoConnectionOptions({}), expected);
  assert.deepEqual(getMongoConnectionOptions({ CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS: "  " }), expected);
  assert.deepEqual(getMongoConnectionOptions({ MONGODB_DB_NAME: "conclavia_e2e_options" }), {
    ...expected, dbName: "conclavia_e2e_options",
  });
});

test("the opt-in timeout is bounded and retains the configured database and selection timeout", () => {
  assert.deepEqual(getMongoConnectionOptions({
    MONGODB_DB_NAME: "conclavia_e2e_options", CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS: "60000",
  }), { dbName: "conclavia_e2e_options", bufferCommands: false, serverSelectionTimeoutMS: 10_000, socketTimeoutMS: 60_000 });
  assert.equal(getMongoConnectionOptions({ CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS: "1" }).socketTimeoutMS, 1);
  assert.equal(getMongoConnectionOptions({ CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS: "300000" }).socketTimeoutMS, 300_000);
});

test("invalid configuration cannot disable the timeout or leak the supplied value", () => {
  for (const value of ["0", "-1", "1.5", "1e3", "0x10", "Infinity", "NaN", "300001", "9007199254740993", "private-invalid-value"]) {
    assert.throws(() => getMongoConnectionOptions({ CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS: value }), {
      message: "CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS must be an integer from 1 to 300000",
    });
  }
});

async function stalledMongoPeer(t: TestContext, stall: (command: Record<string, unknown>) => boolean) {
  // A synthetic wire peer, not a database. It performs hello, then withholds
  // selected replies while keeping TCP open, reproducing a blackholed tunnel.
  // Never contact the configured production URI or take over an occupied port.
  const sockets = new Set<Socket>();
  const state = { commands: [] as Record<string, unknown>[], stalledAt: undefined as number | undefined };
  const server = createServer(socket => {
    sockets.add(socket);socket.on("close", () => sockets.delete(socket));socket.on("error", () => {});
    let pending = Buffer.alloc(0);
    socket.on("data", bytes => {
      pending = Buffer.concat([pending, bytes]);
      while (pending.length >= 4) {
        const length = pending.readInt32LE(0);
        if (length < 21 || length > 1_000_000) { socket.destroy();return; }
        if (pending.length < length) return;
        const packet = pending.subarray(0, length);pending = pending.subarray(length);
        const opcode = packet.readInt32LE(12),requestId = packet.readInt32LE(4);
        let offset = 21;
        if (opcode === 2004) {
          offset = 20;
          while (offset < packet.length && packet[offset] !== 0) offset++;
          offset += 9;
        } else if (opcode !== 2013) { socket.destroy();return; }
        const command = mongoose.mongo.BSON.deserialize(packet.subarray(offset));
        state.commands.push(command);
        if (stall(command)) { state.stalledAt ??= performance.now();continue; }
        const hello = "hello" in command || "ismaster" in command || "isMaster" in command;
        const response = mongoose.mongo.BSON.serialize(hello
          ? { ok: 1, ismaster: true, isWritablePrimary: true, helloOk: true, minWireVersion: 0, maxWireVersion: 17 }
          : { ok: 1 });
        const prefix = Buffer.alloc(opcode === 2004 ? 20 : 5);
        if (opcode === 2004) prefix.writeInt32LE(1, 16);
        const header = Buffer.alloc(16);
        header.writeInt32LE(16 + prefix.length + response.length, 0);
        header.writeInt32LE(1, 4);header.writeInt32LE(requestId, 8);header.writeInt32LE(opcode === 2004 ? 1 : 2013, 12);
        socket.write(Buffer.concat([header, prefix, response]));
      }
    });
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);server.listen(27018, "127.0.0.1", resolve);
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EADDRINUSE") {
      t.skip("Isolated port27018 already belongs to another local test service; it was not contacted");return;
    }
    throw error;
  }
  t.after(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  return state;
}

test("an established Mongo socket that stops answering rejects within its opt-in bound", { timeout: 8_000 }, async t => {
  const peer = await stalledMongoPeer(t, command => Boolean(command.ping));
  if (!peer) return;
  const connection = mongoose.createConnection();
  t.after(async () => {
    await connection.close(true);
  });
  await connection.openUri("mongodb://127.0.0.1:27018/conclavia_e2e_socket_timeout", {
    ...getMongoConnectionOptions({ CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS: "300" }),
    directConnection: true, retryReads: false, retryWrites: false, heartbeatFrequencyMS: 60_000,
  });
  const started = performance.now();
  await assert.rejects(connection.db!.command({ ping: 1 }), { name: "MongoNetworkTimeoutError" });
  const elapsed = performance.now() - started;
  assert.equal(peer.commands.filter(command => command.ping).length, 1, "the driver sent exactly one ping on an established socket");
  assert.ok(elapsed >= 200 && elapsed < 3_000, "the stalled operation must finish near its300ms socket bound");
});

test("the real worker exits after a timed-out startup heartbeat without retaining its Mongo client", { timeout: 15_000 }, async t => {
  const peer = await stalledMongoPeer(t, command => command.update === "tg_workers");
  if (!peer) return;
  // Explicit isolated URI, no env-file loader or inherited provider credentials.
  const child = spawn(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/tg/worker.ts", "--once", "--no-schedule", "--no-publish"], {
    cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"],
    env: {
      PATH: process.env.PATH, NODE_ENV: "test", TG_WORKER_ENABLED: "true",
      MONGODB_URI: "mongodb://127.0.0.1:27018/conclavia_e2e_worker_socket_timeout?directConnection=true",
      MONGODB_DB_NAME: "conclavia_e2e_worker_socket_timeout", CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS: "300",
      TG_AI_ENABLED: "false", PODCAST_AI_ENABLED: "false", PODCAST_SPEECH_ENABLED: "false",
      TG_PUBLISH_ENABLED: "false", TG_EDITORIAL_ONLY: "true",
      OPENAI_API_KEY: "", INWORLD_API_KEY: "", ELEVENLABS_API_KEY: "",
    },
  });
  let stderr = "", stdout = "", expired = false;
  child.stderr.on("data", bytes => { stderr = (stderr + String(bytes)).slice(-4_000); });
  child.stdout.on("data", bytes => { stdout = (stdout + String(bytes)).slice(-4_000); });
  const guard = setTimeout(() => { expired = true;child.kill("SIGKILL"); }, 8_000);
  t.after(() => {
    clearTimeout(guard);
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  });
  const [code, signal] = await once(child, "close");
  clearTimeout(guard);
  assert.ok(peer.stalledAt !== undefined, "the real worker reached its startup heartbeat write");
  assert.equal(expired, false, "the worker must release its client and exit without the test watchdog");
  assert.equal(signal, null);
  assert.equal(code, 1);
  assert.match(stderr, /TG worker non disponibile/u);
  assert.ok(performance.now() - peer.stalledAt < 3_000, "the failed startup must release the process within a few seconds");
  assert.equal(peer.commands.some(command => command.findAndModify), false, "no job was claimed after startup failure");
  assert.doesNotMatch(stdout, /tg_started/u);
});
