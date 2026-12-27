// Runs start(moved) and gives up when nothing has moved for `ms`: a connection that hangs
// never fails by itself, and the student would wait forever.
export async function untilStalled(start, ms) {
  let timer;
  let giveUp;
  const stalled = new Promise((_, reject) => {
    giveUp = () => reject(new Error('stalled'));
  });
  const moved = () => {
    clearTimeout(timer);
    timer = setTimeout(giveUp, ms);
  };
  moved();
  try {
    return await Promise.race([start(moved), stalled]);
  } finally {
    clearTimeout(timer);
  }
}
