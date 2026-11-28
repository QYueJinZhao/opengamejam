// Official Poki SDK v2 Wrapper — Strict QA Compliance, 90s Interstitial Pacing & Anti-Back-to-Back Ad Protection
export class PokiBridge {
  constructor() {
    this.ready = false;
    this.gameplayActive = false;
    this.adInProgress = false;
    this.lastCommercialMs = 0;
    this.runsSinceBreak = 0;
    this.commercialCooldownMs = 90000; // Poki sweet spot: >= 90s between commercial breaks
    this.stats = { commercialShown: 0, rewardedShown: 0, rewardedGranted: 0 };
    this.hasSDK = typeof window !== 'undefined' && typeof window.PokiSDK !== 'undefined' && !window.__POKI_OFFLINE__ && !window.__POKI_PITCH_MODE__;
  }

  async init() {
    if (this.hasSDK && typeof window.PokiSDK.init === 'function') {
      try {
        await window.PokiSDK.init();
      } catch {
        // Adblock or local preview — game must remain 100% playable
      }
    }
    this.ready = true;
    this.loadingFinished();
  }

  loadingFinished() {
    if (this.hasSDK && typeof window.PokiSDK.gameLoadingFinished === 'function') {
      try { window.PokiSDK.gameLoadingFinished(); } catch { /* ignore */ }
    }
  }

  gameplayStart() {
    if (this.gameplayActive || this.adInProgress) return;
    this.gameplayActive = true;
    if (this.hasSDK && typeof window.PokiSDK.gameplayStart === 'function') {
      try { window.PokiSDK.gameplayStart(); } catch { /* ignore */ }
    }
  }

  gameplayStop() {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    if (this.hasSDK && typeof window.PokiSDK.gameplayStop === 'function') {
      try { window.PokiSDK.gameplayStop(); } catch { /* ignore */ }
    }
  }

  /** Only call on natural post-run transitions (Result -> Retry / Next Station), NEVER on mid-run reset! */
  async maybeCommercialBreak(onPause, onResume) {
    this.runsSinceBreak++;
    const now = Date.now();
    // Never show before 2nd completed run, and enforce >= 90s cooldown
    if (this.runsSinceBreak < 2 || (now - this.lastCommercialMs) < this.commercialCooldownMs) return false;
    if (this.adInProgress) return false;
    this.runsSinceBreak = 0;
    this.lastCommercialMs = now;
    if (!this.hasSDK || typeof window.PokiSDK.commercialBreak !== 'function') return false;

    this.adInProgress = true;
    this.gameplayStop();
    try {
      await window.PokiSDK.commercialBreak(() => { if (onPause) onPause(); });
      this.stats.commercialShown++;
    } catch { /* ignore */ }
    this.adInProgress = false;
    if (onResume) onResume();
    return true;
  }

  async rewardedBreak(onPause, onResume) {
    if (this.adInProgress) return false;
    this.adInProgress = true;
    this.gameplayStop();
    let granted = false;
    if (this.hasSDK && typeof window.PokiSDK.rewardedBreak === 'function') {
      try {
        this.stats.rewardedShown++;
        granted = Boolean(await window.PokiSDK.rewardedBreak(() => { if (onPause) onPause(); }));
      } catch {
        granted = false;
      }
    } else {
      // Local dev preview fallback: brief simulated ad grant
      if (onPause) onPause();
      await new Promise((r) => setTimeout(r, 180));
      this.stats.rewardedShown++;
      granted = true;
    }
    this.adInProgress = false;
    if (granted) {
      this.stats.rewardedGranted++;
      // Poki Golden Rule: Watching a voluntary Rewarded Ad resets the interstitial timer (no back-to-back ads!)
      this.lastCommercialMs = Date.now();
      this.runsSinceBreak = 0;
    }
    if (onResume) onResume();
    return granted;
  }
}
