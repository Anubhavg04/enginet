(() => {
  const signupTab = document.getElementById('signupTab');
  const loginTab = document.getElementById('loginTab');
  const signupPanel = document.getElementById('signupPanel');
  const loginPanel = document.getElementById('loginPanel');
  const authError = document.getElementById('authError');
  const signupIdInput = document.getElementById('signupId');
  const signupPassword = document.getElementById('signupPassword');
  const signupBtn = document.getElementById('signupBtn');
  const signupResult = document.getElementById('signupResult');
  const finalIdText = document.getElementById('finalIdText');
  let pendingSession = null;

  function showError(message) {
    authError.textContent = message;
    authError.hidden = false;
  }

  function clearError() {
    authError.textContent = '';
    authError.hidden = true;
  }

  function selectTab(selected) {
    const showSignup = selected === 'signup';
    signupTab.classList.toggle('is-active', showSignup);
    loginTab.classList.toggle('is-active', !showSignup);
    signupTab.setAttribute('aria-selected', String(showSignup));
    loginTab.setAttribute('aria-selected', String(!showSignup));
    signupPanel.hidden = !showSignup;
    loginPanel.hidden = showSignup;
    clearError();
  }

  async function getSuggestedId() {
    signupIdInput.value = '';
    signupIdInput.placeholder = 'Generating your ID…';
    signupIdInput.disabled = true;
    const rerollButton = document.getElementById('rerollIdBtn');
    rerollButton.disabled = true;
    try {
      const response = await fetch('/api/suggest-id');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not generate an ID.');
      signupIdInput.value = result.id;
      signupIdInput.placeholder = 'Choose your community ID';
    } catch (error) {
      signupIdInput.placeholder = 'Choose your community ID';
      showError(error.message);
    } finally {
      signupIdInput.disabled = false;
      rerollButton.disabled = false;
    }
  }

  async function submitSignup() {
    clearError();
    const id = signupIdInput.value.trim().toLowerCase();
    const password = signupPassword.value;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length < 3 || id.length > 24) {
      showError('Use 3–24 letters or numbers, with single hyphens between groups.');
      return;
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,}$/.test(password)
        || new TextEncoder().encode(password).length > 72) {
      showError('Use at least 6 characters with a letter, number, and special character (maximum 72 UTF-8 bytes).');
      return;
    }

    signupBtn.disabled = true;
    try {
      const response = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, password })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not create your account.');
      pendingSession = result;
      signupIdInput.value = result.id;
      finalIdText.textContent = result.id;
      signupResult.hidden = false;
      signupIdInput.disabled = true;
      signupPassword.disabled = true;
      document.getElementById('rerollIdBtn').disabled = true;
    } catch (error) {
      showError(error.message);
      signupBtn.disabled = false;
    }
  }

  async function submitLogin() {
    clearError();
    const id = document.getElementById('loginId').value.trim();
    const password = document.getElementById('loginPassword').value;
    if (!id || !password) {
      showError('Enter your community ID and password.');
      return;
    }

    const button = document.getElementById('loginBtn');
    button.disabled = true;
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, password })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not sign in.');
      saveSession(result);
      window.location.assign('/app.html');
    } catch (error) {
      showError(error.message);
      button.disabled = false;
    }
  }

  function saveSession(session) {
    localStorage.setItem('enginet_id', session.id);
    localStorage.setItem('enginet_token', session.token);
  }

  signupTab.addEventListener('click', () => selectTab('signup'));
  loginTab.addEventListener('click', () => selectTab('login'));
  document.getElementById('rerollIdBtn').addEventListener('click', getSuggestedId);
  signupBtn.addEventListener('click', submitSignup);
  document.getElementById('loginBtn').addEventListener('click', submitLogin);
  document.getElementById('loginPassword').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') submitLogin();
  });
  document.getElementById('copyIdBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(finalIdText.textContent);
      document.getElementById('copyIdBtn').textContent = 'Copied';
    } catch {
      showError('Clipboard access is unavailable. Select and copy your ID instead.');
    }
  });
  document.getElementById('enterAppBtn').addEventListener('click', () => {
    if (!pendingSession) return;
    saveSession(pendingSession);
    window.location.assign('/app.html');
  });

  const token = localStorage.getItem('enginet_token');
  if (token) {
    fetch('/api/me', { headers: { 'x-enginet-token': token } })
      .then((response) => {
        if (response.ok) window.location.replace('/app.html');
      })
      .catch(() => {});
  }
  getSuggestedId();
})();
