(() => {
  const communityGrid = document.getElementById('communityGrid');
  const directoryStatus = document.getElementById('directoryStatus');
  const communityCount = document.getElementById('communityCount');
  const previewTitle = document.getElementById('previewTitle');
  const previewDescription = document.getElementById('previewDescription');
  const previewMessages = document.getElementById('previewMessages');
  let previewRequest = 0;

  function showPreviewMessage(text, className = 'preview-empty') {
    const message = document.createElement('p');
    message.className = className;
    message.textContent = text;
    previewMessages.replaceChildren(message);
  }

  function renderMessage(message) {
    const article = document.createElement('article');
    article.className = 'preview-message';
    const avatar = document.createElement('span');
    avatar.className = 'preview-message-avatar';
    avatar.textContent = (message.from || 'M').slice(0, 1).toUpperCase();

    const body = document.createElement('div');
    body.className = 'preview-message-body';
    const meta = document.createElement('div');
    meta.className = 'preview-message-meta';
    const author = document.createElement('strong');
    author.textContent = message.from || 'Community member';
    const time = document.createElement('time');
    time.dateTime = new Date(message.ts || Date.now()).toISOString();
    time.textContent = new Date(message.ts || Date.now()).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
    const text = document.createElement('p');
    text.textContent = message.text;
    meta.append(author, time);
    body.append(meta, text);
    article.append(avatar, body);
    return article;
  }

  async function previewCommunity(name, selectedButton) {
    const requestId = ++previewRequest;
    communityGrid.querySelectorAll('.community-card').forEach((button) => {
      button.classList.toggle('is-selected', button === selectedButton);
      button.setAttribute('aria-pressed', String(button === selectedButton));
    });
    previewTitle.textContent = name;
    previewDescription.textContent = `A read-only look inside ${name}. Sign in to join the conversation.`;
    showPreviewMessage('Loading recent messages…');

    try {
      const response = await fetch(`/api/communities/${encodeURIComponent(name)}/messages`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load this community preview.');
      if (requestId !== previewRequest) return;
      if (!result.length) {
        showPreviewMessage('No messages yet. Join the community and start the first conversation.');
        return;
      }
      previewMessages.replaceChildren(...result.map(renderMessage));
    } catch (error) {
      if (requestId === previewRequest) showPreviewMessage(error.message, 'preview-empty is-error');
    }
  }

  function renderCommunity(name, index) {
    const button = document.createElement('button');
    button.className = 'community-card';
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    const icon = document.createElement('span');
    icon.className = `community-card-icon icon-tone-${index % 4}`;
    icon.textContent = '#';
    const copy = document.createElement('span');
    copy.className = 'community-card-copy';
    const title = document.createElement('strong');
    title.textContent = name;
    const hint = document.createElement('small');
    hint.textContent = 'Open community';
    copy.append(title, hint);
    const arrow = document.createElement('span');
    arrow.className = 'community-card-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    button.append(icon, copy, arrow);
    button.addEventListener('click', () => previewCommunity(name, button));
    return button;
  }

  async function loadCommunities() {
    try {
      const response = await fetch('/api/communities');
      const communities = await response.json();
      if (!response.ok) throw new Error(communities.error || 'Could not load communities.');
      communityCount.textContent = String(communities.length);
      if (!communities.length) {
        directoryStatus.textContent = 'No communities are available yet. Check back soon.';
        return;
      }
      directoryStatus.remove();
      const buttons = communities.map(renderCommunity);
      communityGrid.replaceChildren(...buttons);
      previewCommunity(communities[0], buttons[0]);
    } catch (error) {
      directoryStatus.textContent = error.message;
      directoryStatus.classList.add('is-error');
    }
  }

  loadCommunities();
})();
