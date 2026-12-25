// Automatic daily backup inside the same MongoDB, because the free Atlas plan keeps none.
// Seven copies (one for each weekday): backup0_<name> is Sunday ... backup6_<name> is Saturday.
// It saves you from a wrong delete or a bug. It does not save you if the whole cluster is lost.
// To restore one collection, in mongosh:  db.backup3_<name>.aggregate([{ $out: "<name>" }])

const FULL = 350 * 1024 * 1024;      // the free plan stops at 512 MB, so leave room for real data

/** Runs at most once a day, however often it is called. Returns "done", "already" or "no space". */
export async function dailyBackup(db, names, now = new Date()) {
  const day = now.toISOString().slice(0, 10), slot = now.getUTCDay(), log = db.collection("backup_log");
  try { await log.updateOne({ _id: `slot${slot}`, day: { $ne: day } }, { $set: { day, at: now } }, { upsert: true }); }
  catch (e) { if (e.code === 11000) return "already"; throw e; }
  try {
    const { dataSize = 0 } = await db.command({ dbStats: 1 });
    if (dataSize > FULL) { console.warn(JSON.stringify({ level: "warn", msg: "backup skipped, database almost full", dataSize })); return "no space"; }
    for (const n of names) await db.collection(n).aggregate([{ $match: {} }, { $out: `backup${slot}_${n}` }]).toArray();
    return "done";
  } catch (e) { await log.updateOne({ _id: `slot${slot}` }, { $set: { day: "failed" } }).catch(() => {}); throw e; }
}
