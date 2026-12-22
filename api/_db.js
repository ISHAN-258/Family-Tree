import { MongoClient } from "mongodb";

// Reuse one connection across warm invocations
let clientPromise = null;
export function hasDb() { return !!process.env.MONGODB_URI; }
export async function getDb() {
  if (!clientPromise) {
    clientPromise = new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 }).connect()
      .catch((e) => { clientPromise = null; throw e; });
  }
  return (await clientPromise).db(process.env.MONGODB_DB || "parivar");
}
