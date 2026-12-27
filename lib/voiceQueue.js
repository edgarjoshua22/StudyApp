// The voice engine makes one piece at a time. This keeps the order: what the
// student is waiting for goes first, and the same piece is never made twice.
export function makeQueue(work) {
  const jobs = new Map(); // key -> { key, owners, promise, resolve, reject, running }
  let order = [];
  let busy = false;

  function next() {
    if (busy || !order.length) return;
    const job = order.shift();
    busy = job.running = true;
    Promise.resolve()
      .then(() => work(job.key))
      .then(job.resolve, job.reject)
      .finally(() => {
        jobs.delete(job.key);
        busy = false;
        next();
      });
  }

  return {
    add(key, owner, urgent = false) {
      let job = jobs.get(key);
      if (!job) {
        job = { key, owners: new Set() };
        job.promise = new Promise((resolve, reject) => Object.assign(job, { resolve, reject }));
        jobs.set(key, job);
        order.push(job);
      }
      job.owners.add(owner);
      if (urgent && !job.running) order = [job, ...order.filter((j) => j !== job)];
      next();
      return job.promise;
    },
    // Forget this owner's waiting jobs, unless someone else still needs them.
    drop(owner) {
      order = order.filter((job) => {
        job.owners.delete(owner);
        if (job.owners.size) return true;
        jobs.delete(job.key);
        job.reject(new Error('stopped'));
        return false;
      });
    },
  };
}
