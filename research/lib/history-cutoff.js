// UTC exclusive end. CI must use the same fixed window as the reference results.
module.exports = function historyCutoff() {
  const today = Math.floor(Date.now() / 86400000) * 86400;
  const cutoff = Number(process.env.RESEARCH_CUTOFF || today);
  if (!(cutoff > 0 && cutoff <= today && cutoff % 86400 === 0)) throw Error('Invalid RESEARCH_CUTOFF');
  return cutoff;
};
