import type { ConnectOptions } from "mongoose";

type MongoConnectionEnvironment = Readonly<Record<string, string | undefined>>;

/** Optional per-process bound; callers without it retain the driver default. */
export function getMongoConnectionOptions(environment: MongoConnectionEnvironment): ConnectOptions {
  const compression = environment.CONCLAVIA_MONGO_COMPRESSORS?.trim();
  if (compression && compression !== "zlib") {
    throw new Error("CONCLAVIA_MONGO_COMPRESSORS must be zlib when configured");
  }
  const configured = environment.CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS?.trim();
  let socketTimeoutMS: number | undefined;
  if (configured) {
    const milliseconds = Number(configured);
    if (!/^\d+$/u.test(configured) || !Number.isSafeInteger(milliseconds)
      || milliseconds < 1 || milliseconds > 300_000) {
      throw new Error("CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS must be an integer from 1 to 300000");
    }
    socketTimeoutMS = milliseconds;
  }

  return {
    ...(environment.MONGODB_DB_NAME ? { dbName: environment.MONGODB_DB_NAME } : {}),
    bufferCommands: false,
    serverSelectionTimeoutMS: 10_000,
    ...(compression === "zlib" ? { compressors: ["zlib" as const] } : {}),
    ...(socketTimeoutMS === undefined ? {} : { socketTimeoutMS }),
  };
}
