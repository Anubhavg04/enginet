(() => {
  const projectId = window.ENGINET_CLARITY_PROJECT_ID;
  if (!projectId) return;

  window.clarity = window.clarity || function () {
    (window.clarity.q = window.clarity.q || []).push(arguments);
  };
  window.clarity('consentv2', {
    ad_Storage: 'denied',
    analytics_Storage: 'denied'
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
  script.onerror = () => console.error('Microsoft Clarity could not be loaded.');
  document.head.append(script);
})();
