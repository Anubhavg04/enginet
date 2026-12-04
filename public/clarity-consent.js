(() => {
  const projectId = window.ENGINET_CLARITY_PROJECT_ID;
  const panel = document.getElementById('analyticsConsent');
  const settingsButton = document.getElementById('analyticsSettings');
  const acceptButton = document.getElementById('acceptAnalytics');
  const rejectButton = document.getElementById('rejectAnalytics');
  const status = document.getElementById('analyticsConsentStatus');
  if (!projectId || !panel || !settingsButton || !acceptButton || !rejectButton || !status) return;

  const preferenceKey = 'enginet-analytics-consent';

  function setClarityConsent(value) {
    if (typeof window.clarity === 'function') {
      const consent = value === 'granted' ? 'granted' : 'denied';
      window.clarity('consentv2', {
        ad_Storage: 'denied',
        analytics_Storage: consent
      });
    }
  }

  function loadClarity() {
    if (typeof window.clarity === 'function') {
      setClarityConsent('granted');
      return;
    }

    window.clarity = function () {
      (window.clarity.q = window.clarity.q || []).push(arguments);
    };
    setClarityConsent('granted');

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
    script.onerror = () => {
      delete window.clarity;
      status.textContent = 'Microsoft Clarity could not be loaded. Your EngiNet experience is unaffected.';
      panel.hidden = false;
    };
    document.head.append(script);
  }

  function savePreference(value) {
    try {
      window.localStorage.setItem(preferenceKey, value);
    } catch (error) {
      status.textContent = 'Your choice could not be saved in this browser. Analytics was not changed.';
      return;
    }

    status.textContent = '';
    panel.hidden = true;
    if (value === 'granted') loadClarity();
    else setClarityConsent('denied');
  }

  settingsButton.hidden = false;
  settingsButton.addEventListener('click', () => {
    panel.hidden = false;
    acceptButton.focus();
  });
  acceptButton.addEventListener('click', () => savePreference('granted'));
  rejectButton.addEventListener('click', () => savePreference('denied'));

  let savedPreference = null;
  try {
    savedPreference = window.localStorage.getItem(preferenceKey);
  } catch (error) {
    status.textContent = 'This browser does not allow saving analytics choices. Analytics will remain off.';
  }

  if (savedPreference === 'granted') {
    loadClarity();
  } else if (savedPreference !== 'denied') {
    panel.hidden = false;
  }
})();
