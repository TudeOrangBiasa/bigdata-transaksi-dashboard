export const fmtFull = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export const fmt1 = (v) =>
  new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(v);

export const fmtAxis = (v) => {
  if (Math.abs(v) >= 1e6) return `${fmt1(v / 1e6)} jt`;
  if (Math.abs(v) >= 1e3) return `${fmt1(v / 1e3)} rb`;
  return `${v}`;
};

export const fmtPrice = (v) =>
  v == null ? "-" : "Rp " + fmtFull.format(v);
