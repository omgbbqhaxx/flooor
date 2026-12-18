// Sekme görünürlüğüne duyarlı periyodik iş — RPC (Alchemy) tasarrufu için.
//
// - Görünürken her `visibleMs`'de bir çalışır.
// - Gizliyken: `hiddenMs` null ise hiç çalışmaz; sayı ise o aralıkla çalışır
//   (örn. event takibi gizliyken de bid sesini kaçırmasın diye seyrek koşar).
// - Sekme geri geldiğinde son çalışmanın üzerinden `visibleMs` geçtiyse
//   hemen bir kez çalışır; kullanıcı eski veriye bakmaz.
//
// İlk çalışma hemen yapılır. Dönen fonksiyon her şeyi temizler.
export function startVisibleInterval(
  fn: () => unknown,
  visibleMs: number,
  hiddenMs: number | null,
): () => void {
  let last = 0;
  const run = () => {
    last = Date.now();
    void fn();
  };
  const tick = () => {
    const since = Date.now() - last;
    if (document.hidden) {
      if (hiddenMs !== null && since >= hiddenMs) run();
      return;
    }
    // Görünürlük dönüşünde az önce çalıştıysa çift çalışmasın
    if (since >= visibleMs - 1000) run();
  };
  const onVisibility = () => {
    if (!document.hidden && Date.now() - last >= visibleMs) run();
  };
  run();
  const id = setInterval(tick, visibleMs);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
