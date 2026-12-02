/** Explicit loading: native lazy loading cannot distinguish overlapping pinned scenes. */
export function initSceneImages(journey: HTMLElement, refresh: () => void) {
  const chapters = Array.from(journey.querySelectorAll<HTMLElement>('.chapter'));
  const pending = new Map<number, Promise<void>>();
  let disposed = false;
  let active = Math.max(0, chapters.findIndex(chapter => `#${chapter.id}` === location.hash));
  let firstReady = false;
  const ensure = (index: number): Promise<void> => {
    if (disposed || !chapters[index]) return Promise.resolve();
    const existing = pending.get(index);
    if (existing) return existing;
    const chapter = chapters[index];
    const template = chapter.querySelector<HTMLTemplateElement>('template[data-scene-image]');
    if (template) template.replaceWith(template.content.cloneNode(true));
    const image = chapter.querySelector<HTMLImageElement>('.chapter-art > img');
    if (!image) return Promise.resolve();
    // Wait for the load event first: decode() alone can reject when responsive
    // source selection is still settling, which must not release the neighbour early.
    const loaded = new Promise<void>(resolve => {
      if (image.complete) { resolve(); return; }
      const done = () => {
        image.removeEventListener('load', done);
        image.removeEventListener('error', done);
        resolve();
      };
      image.addEventListener('load', done);
      image.addEventListener('error', done);
    });
    const ready = loaded.then(() => image.decode().catch(() => {
      // Preserve the alt text on failure and allow navigation to continue.
    })).then(() => { if (!disposed) refresh(); });
    pending.set(index, ready);
    return ready;
  };
  const warmNext = (index: number) => {
    void ensure(index).then(() => {
      // No recursive prefetch: only the current scene's immediate neighbour.
      if (!disposed && firstReady && active === index) void ensure(index + 1);
    });
  };
  const first = ensure(0);
  if (active > 0) void ensure(active); // A fragment must not wait behind the first scene.
  const observer = new IntersectionObserver(entries => {
    if (journey.classList.contains('is-live')) return;
    for (const entry of entries) if (entry.isIntersecting) {
      void ensure(chapters.indexOf(entry.target as HTMLElement));
    }
  }, { rootMargin: '200px 0px' });
  void first.then(() => {
    if (disposed) return;
    firstReady = true;
    // Always warm scene two after scene one, even on a direct fragment entry.
    void ensure(1);
    warmNext(active);
    chapters.forEach(chapter => observer.observe(chapter));
  });
  const onAnchor = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const anchor = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    const index = chapters.findIndex(chapter => `#${chapter.id}` === anchor?.hash);
    if (index >= 0) void ensure(index);
  };
  const onHash = () => {
    const index = chapters.findIndex(chapter => `#${chapter.id}` === location.hash);
    if (index >= 0) { active = index; warmNext(index); }
  };
  document.addEventListener('click', onAnchor, true);
  window.addEventListener('hashchange', onHash);
  return {
    ensure,
    setCurrent(index: number) { active = index; warmNext(index); },
    // Both layers may be visible before the nearest chapter changes.
    showAt(time: number) {
      if (!firstReady && window.scrollY < 1) return;
      void ensure(Math.floor(time)); void ensure(Math.ceil(time));
    },
    cleanup() {
      disposed = true;
      observer.disconnect();
      document.removeEventListener('click', onAnchor, true);
      window.removeEventListener('hashchange', onHash);
    },
  };
}
