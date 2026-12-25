// One JSON line per API request for the Vercel logs: route, status and time only. No names, emails, tree links or tokens.
export function withLog(name, fn) {
  return async (req, res) => {
    const start = Date.now();
    try { await fn(req, res); }
    finally {
      const status = res.statusCode || 200;
      if (process.env.VERCEL) console.log(JSON.stringify({ level: status >= 500 ? "error" : "info", msg: "request", route: name, method: req.method, status, ms: Date.now() - start }));
    }
  };
}
