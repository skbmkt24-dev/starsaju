const config = window.STARSAJU_CONFIG || {};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="' + src + '"]');
    if (existing) return resolve();
    const script = document.createElement("script");
    script.async = true;
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

export async function mountGeneralAd(container) {
  if (config.adMode !== "live" || !config.adsenseClientId || !config.adsenseSlotId) return false;
  try {
    await loadScript("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(config.adsenseClientId));
    const ad = document.createElement("ins");
    ad.className = "adsbygoogle";
    ad.style.display = "block";
    ad.dataset.adClient = config.adsenseClientId;
    ad.dataset.adSlot = config.adsenseSlotId;
    ad.dataset.adFormat = "auto";
    ad.dataset.fullWidthResponsive = "true";
    container.append(ad);
    container.hidden = false;
    (window.adsbygoogle = window.adsbygoogle || []).push({});
    return true;
  } catch {
    container.hidden = true;
    return false;
  }
}

export async function requestRewardedAd() {
  if (config.adMode === "mock" && ["localhost", "127.0.0.1"].includes(location.hostname)) {
    await new Promise((resolve) => setTimeout(resolve, 900));
    return { status: "mock_complete", granted: true };
  }
  if (config.adMode !== "live" || !config.gamRewardedAdUnitPath) return { status: "unavailable", granted: true };
  try {
    await loadScript("https://securepubads.g.doubleclick.net/tag/js/gpt.js");
  } catch {
    return { status: "unavailable", granted: true };
  }
  return new Promise((resolve) => {
    window.googletag = window.googletag || { cmd: [] };
    let settled = false;
    const finish = (value) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    const timer = setTimeout(() => finish({ status: "unavailable", granted: true }), 8000);
    window.googletag.cmd.push(() => {
      const slot = window.googletag.defineOutOfPageSlot(config.gamRewardedAdUnitPath, window.googletag.enums.OutOfPageFormat.REWARDED);
      if (!slot) {
        clearTimeout(timer);
        finish({ status: "unavailable", granted: true });
        return;
      }
      slot.addService(window.googletag.pubads());
      window.googletag.pubads().addEventListener("rewardedSlotGranted", (event) => {
        if (event.slot === slot) {
          clearTimeout(timer);
          finish({ status: "complete", granted: true });
        }
      });
      window.googletag.pubads().addEventListener("rewardedSlotClosed", (event) => {
        if (event.slot === slot) {
          clearTimeout(timer);
          finish({ status: "closed", granted: false });
          window.googletag.destroySlots([slot]);
        }
      });
      window.googletag.enableServices();
      window.googletag.display(slot);
    });
  });
}
