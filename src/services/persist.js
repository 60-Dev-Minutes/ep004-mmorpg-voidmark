function fireAndForget(promise) {
  Promise.resolve(promise).catch((err) => {
    console.error('DB persist error:', err.message || err);
  });
}

module.exports = { fireAndForget };
