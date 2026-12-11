(() => {
  'use strict';

  let deferredInstallPrompt = null;
  let waitingWorker = null;
  let wakeLockSentinel = null;
  let wakeLockWanted = false;
  let toastTimer = null;
  let isRefreshing = false;

  const els = {
    installBtn: document.getElementById('install-btn'),
    iosInstallHint: document.getElementById('ios-install-hint'),
    toast: document.getElementById('app-toast'),
    toastMsg: document.getElementById('app-toast-msg'),
    toastAction: document.getElementById('app-toast-action'),
    toastClose: document.getElementById('app-toast-close'),
  };

  function isStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function isIosSafari() {
    const ua = navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua);
    const isWebkit = /webkit/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
    return isIos && isWebkit;
  }

  function showToast(message, options = {}) {
    if (!els.toast || !els.toastMsg) return;
    const { actionLabel = '', onAction = null, persist = false, duration = 2600 } = options;

    clearTimeout(toastTimer);
    els.toastMsg.textContent = message;

    if (actionLabel && typeof onAction === 'function') {
      els.toastAction.textContent = actionLabel;
      els.toastAction.hidden = false;
      els.toastAction.onclick = () => {
        onAction();
        if (!persist) hideToast();
      };
    } else {
      els.toastAction.hidden = true;
      els.toastAction.onclick = null;
    }

    if (els.toastClose) {
      els.toastClose.hidden = !persist;
    }

    els.toast.hidden = false;
    if (!persist) {
      toastTimer = setTimeout(hideToast, duration);
    }
  }

  function hideToast() {
    clearTimeout(toastTimer);
    if (els.toast) els.toast.hidden = true;
  }

  if (els.toastClose) {
    els.toastClose.addEventListener('click', hideToast);
  }

  // Install prompt flow
  function initInstallUI() {
    if (isStandalone()) {
      if (els.installBtn) els.installBtn.hidden = true;
      if (els.iosInstallHint) els.iosInstallHint.hidden = true;
      return;
    }

    if (isIosSafari() && els.iosInstallHint) {
      els.iosInstallHint.hidden = false;
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (els.installBtn) {
        els.installBtn.hidden = false;
      }
      if (els.iosInstallHint) {
        els.iosInstallHint.hidden = true;
      }
    });

    if (els.installBtn) {
      els.installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        try {
          const choice = await deferredInstallPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') {
            els.installBtn.hidden = true;
            showToast('홈 화면에 앱을 설치하고 있어요.');
          }
        } catch {
          // ignore prompt rejection
        }
        deferredInstallPrompt = null;
      });
    }

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      if (els.installBtn) els.installBtn.hidden = true;
      if (els.iosInstallHint) els.iosInstallHint.hidden = true;
      showToast('AETHER SLASH 앱 설치 완료!');
    });
  }

  // Service worker registration + live update prompt
  function notifyUpdateReady(worker) {
    if (!worker) return;
    waitingWorker = worker;
    showToast('새 버전이 준비됐습니다.', {
      actionLabel: '업데이트',
      persist: true,
      onAction: () => {
        if (waitingWorker) {
          waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        }
      },
    });
  }

  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (isRefreshing) return;
      isRefreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          notifyUpdateReady(reg.waiting);
        }

        reg.addEventListener('updatefound', () => {
          const next = reg.installing;
          if (!next) return;
          next.addEventListener('statechange', () => {
            if (next.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdateReady(next);
            }
          });
        });

        // Periodically check for updates when returning to the app
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) {
            reg.update().catch(() => {});
          }
        });
      })
      .catch(() => {});
  }

  // Screen Wake Lock API (prevents phone screen dim/sleep during play)
  async function acquireWakeLock() {
    if (!wakeLockWanted) return;
    if (document.hidden) return;
    if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
    if (wakeLockSentinel) return;

    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    } catch {
      wakeLockSentinel = null;
    }
  }

  async function releaseWakeLock() {
    if (!wakeLockSentinel) return;
    try {
      await wakeLockSentinel.release();
    } catch {
      // ignore release failure
    }
    wakeLockSentinel = null;
  }

  function setWakeLock(active) {
    wakeLockWanted = Boolean(active);
    if (wakeLockWanted) {
      acquireWakeLock();
    } else {
      releaseWakeLock();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      releaseWakeLock();
    } else if (wakeLockWanted) {
      acquireWakeLock();
    }
  });

  initInstallUI();
  initServiceWorker();

  window.AetherPWA = {
    showToast,
    hideToast,
    setWakeLock,
    isStandalone,
  };
})();
