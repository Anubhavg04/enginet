(() => {
  const session = {
    id: localStorage.getItem('enginet_id'),
    token: localStorage.getItem('enginet_token')
  };
  if (!session.id || !session.token) {
    window.location.replace('/auth.html');
    return;
  }

  const elements = {
    sidebar: document.getElementById('sidebar'),
    detailsPanel: document.getElementById('detailsPanel'),
    peoplePanelBackdrop: document.getElementById('peoplePanelBackdrop'),
    careerView: document.getElementById('careerView'),
    careerTargetRole: document.getElementById('careerTargetRole'),
    careerHeadline: document.getElementById('careerHeadline'),
    careerAbout: document.getElementById('careerAbout'),
    careerEducation: document.getElementById('careerEducation'),
    careerSkills: document.getElementById('careerSkills'),
    careerProjects: document.getElementById('careerProjects'),
    careerPreviewName: document.getElementById('careerPreviewName'),
    careerPreviewRole: document.getElementById('careerPreviewRole'),
    careerPreviewHeadline: document.getElementById('careerPreviewHeadline'),
    careerPreviewAbout: document.getElementById('careerPreviewAbout'),
    careerPreviewEducation: document.getElementById('careerPreviewEducation'),
    careerPreviewSkills: document.getElementById('careerPreviewSkills'),
    careerPreviewProjects: document.getElementById('careerPreviewProjects'),
    resumeSkillsSection: document.getElementById('resumeSkillsSection'),
    resumeProjectsSection: document.getElementById('resumeProjectsSection'),
    communityList: document.getElementById('communityList'),
    adminFeedbackList: document.getElementById('adminFeedbackList'),
    adminRegisteredCount: document.getElementById('adminRegisteredCount'),
    adminFeedbackCount: document.getElementById('adminFeedbackCount'),
    adminError: document.getElementById('adminError'),
    adminLoadMessage: document.getElementById('adminLoadMessage'),
    loadMoreAdminFeedbackBtn: document.getElementById('loadMoreAdminFeedbackBtn'),
    friendsList: document.getElementById('friendsList'),
    friendsEmpty: document.getElementById('friendsEmpty'),
    requestsSection: document.getElementById('requestsSection'),
    requestsList: document.getElementById('requestsList'),
    requestCount: document.getElementById('requestCount'),
    presenceCount: document.getElementById('presenceCount'),
    detailOnlineCount: document.getElementById('detailOnlineCount'),
    welcomeView: document.getElementById('welcomeView'),
    chatView: document.getElementById('chatView'),
    communityTabs: document.getElementById('communityTabs'),
    communityChatTab: document.getElementById('communityChatTab'),
    communityJourneyTab: document.getElementById('communityJourneyTab'),
    communityBoardTab: document.getElementById('communityBoardTab'),
    buildJourneyView: document.getElementById('buildJourneyView'),
    journeyList: document.getElementById('journeyList'),
    journeyEmpty: document.getElementById('journeyEmpty'),
    journeyWorkspace: document.getElementById('journeyWorkspace'),
    journeyStatus: document.getElementById('journeyStatus'),
    journeyDuration: document.getElementById('journeyDuration'),
    journeyTitle: document.getElementById('journeyTitle'),
    journeyCreator: document.getElementById('journeyCreator'),
    journeyProblem: document.getElementById('journeyProblem'),
    journeyDeliverables: document.getElementById('journeyDeliverables'),
    journeyTags: document.getElementById('journeyTags'),
    journeyMilestones: document.getElementById('journeyMilestones'),
    journeyMilestoneCount: document.getElementById('journeyMilestoneCount'),
    journeyMemberCount: document.getElementById('journeyMemberCount'),
    journeyMembers: document.getElementById('journeyMembers'),
    journeyTimeline: document.getElementById('journeyTimeline'),
    joinJourneyBtn: document.getElementById('joinJourneyBtn'),
    completeJourneyBtn: document.getElementById('completeJourneyBtn'),
    chatTitle: document.getElementById('chatTitle'),
    chatSubtitle: document.getElementById('chatSubtitle'),
    chatHeadingIcon: document.getElementById('chatHeadingIcon'),
    chatHeaderMeta: document.getElementById('chatHeaderMeta'),
    breadcrumbCurrent: document.getElementById('breadcrumbCurrent'),
    chatContext: document.getElementById('chatContext'),
    contextText: document.getElementById('contextText'),
    messages: document.getElementById('messages'),
    composer: document.getElementById('composer'),
    messageInput: document.getElementById('messageInput'),
    projectBoardView: document.getElementById('projectBoardView'),
    todoTasks: document.getElementById('todoTasks'),
    progressTasks: document.getElementById('progressTasks'),
    doneTasks: document.getElementById('doneTasks'),
    todoTaskCount: document.getElementById('todoTaskCount'),
    progressTaskCount: document.getElementById('progressTaskCount'),
    doneTaskCount: document.getElementById('doneTaskCount'),
    myIdLabel: document.getElementById('myIdLabel'),
    myDisplayName: document.getElementById('myDisplayName'),
    myAvatar: document.getElementById('myAvatar'),
    profileDisplayName: document.getElementById('profileDisplayName'),
    profileBio: document.getElementById('profileBio'),
    toastRegion: document.getElementById('toastRegion')
  };

  const state = {
    socket: null,
    profile: { displayName: '', bio: '' },
    isAdmin: false,
    adminOffset: 0,
    adminFeedbackCount: 0,
    adminLoading: false,
    mode: null,
    community: null,
    friend: null,
    communityPane: 'chat',
    tasks: [],
    journeys: [],
    selectedJourneyId: null,
    careerProfile: {
      targetRole: '',
      headline: '',
      about: '',
      education: '',
      skills: [],
      projects: []
    },
    viewVersion: 0
  };

  const taskColumns = [
    { status: 'todo', label: 'To do', list: elements.todoTasks, count: elements.todoTaskCount },
    { status: 'in_progress', label: 'In progress', list: elements.progressTasks, count: elements.progressTaskCount },
    { status: 'done', label: 'Done', list: elements.doneTasks, count: elements.doneTaskCount }
  ];

  async function api(url, options = {}) {
    const headers = Object.assign({}, options.headers, { 'x-enginet-token': session.token });
    if (options.body) headers['Content-Type'] = 'application/json';
    const response = await fetch(url, Object.assign({}, options, { headers }));
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401) signOut(false);
      throw new Error(result.error || 'Something went wrong. Please try again.');
    }
    return result;
  }

  function showToast(message, isError = false, action = null) {
    const toast = document.createElement('div');
    toast.className = `toast${isError ? ' is-error' : ''}${action ? ' has-action' : ''}`;
    const text = document.createElement('span');
    text.className = 'toast-message';
    text.textContent = message;
    toast.appendChild(text);
    if (action) {
      const button = document.createElement('button');
      button.className = 'toast-action';
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click', () => {
        action.onClick();
        toast.remove();
      });

      toast.appendChild(button);
    }
    elements.toastRegion.appendChild(toast);
    window.setTimeout(() => toast.remove(), 4200);
  }

  function setFormError(id, message) {
    const element = document.getElementById(id);
    element.textContent = message;
    element.hidden = !message;
  }

  function getDisplayName(id, profile) {
    return profile && profile.displayName ? profile.displayName : id;
  }

  function createInitials(label) {
    const words = label.split(/[\s-]+/).filter(Boolean);
    return words.slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?';
  }

  function renderCommunities(communities) {
    elements.communityList.replaceChildren();
    communities.forEach((name) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `channel-link${state.mode === 'community' && state.community === name ? ' is-active' : ''}`;
      button.dataset.community = name;
      const hash = document.createElement('span');
      hash.className = 'hash-icon';
      hash.textContent = '#';
      const label = document.createElement('span');
      label.className = 'channel-name';
      label.textContent = name;
      button.append(hash, label);
      item.appendChild(button);
      elements.communityList.appendChild(item);
    });
  }

  async function loadCommunities() {
    const communities = await api('/api/communities');
    renderCommunities(communities);
  }

  async function renderFriend(friendId) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `person-link${state.mode === 'private' && state.friend === friendId ? ' is-active' : ''}`;
    button.dataset.friend = friendId;
    const avatar = document.createElement('span');
    avatar.className = `person-avatar color-${Math.abs(friendId.charCodeAt(0)) % 4}`;
    avatar.textContent = createInitials(friendId);
    const copy = document.createElement('span');
    copy.className = 'person-copy';
    const name = document.createElement('strong');
    name.className = 'person-name';
    name.textContent = friendId;
    const id = document.createElement('small');
    id.className = 'person-id';
    id.textContent = friendId;
    const openIcon = document.createElement('span');
    openIcon.className = 'person-open-icon';
    openIcon.setAttribute('aria-hidden', 'true');
    openIcon.textContent = '↗';
    copy.append(name, id);
    button.append(avatar, copy, openIcon);
    button.title = `Open direct message with ${friendId}`;
    button.setAttribute('aria-label', `Open direct message with ${friendId}`);

    try {
      const friend = await api(`/api/users/${encodeURIComponent(friendId)}`);
      name.textContent = getDisplayName(friendId, friend.profile);
    } catch (error) {
      showToast(error.message, true);
    }
    return button;
  }

  async function loadProfile() {
    const profile = await api('/api/me');
    state.isAdmin = profile.isAdmin === true;
    document.getElementById('openAdminBtn').hidden = !state.isAdmin;
    state.profile = profile.profile || { displayName: '', bio: '' };
    elements.myIdLabel.textContent = profile.id;
    const displayName = getDisplayName(profile.id, state.profile);
    elements.myDisplayName.textContent = displayName;
    elements.myAvatar.textContent = createInitials(displayName);
    elements.profileDisplayName.value = state.profile.displayName || '';
    elements.profileBio.value = state.profile.bio || '';
    renderCareerResume();

    elements.friendsList.replaceChildren();
    elements.friendsEmpty.hidden = profile.friends.length > 0;
    const friendButtons = await Promise.all(profile.friends.map(renderFriend));
    friendButtons.forEach((button) => {
      const item = document.createElement('li');
      item.appendChild(button);
      elements.friendsList.appendChild(item);
    });
    elements.friendsList.scrollTop = 0;

    elements.requestsList.replaceChildren();
    elements.requestsList.scrollTop = 0;
    elements.requestsSection.hidden = profile.requests.length === 0;
    elements.requestCount.textContent = String(profile.requests.length);
    profile.requests.forEach((requesterId) => {
      const item = document.createElement('li');
      item.className = 'request-item';
      item.dataset.requestFrom = requesterId;
      const label = document.createElement('p');
      label.textContent = requesterId;
      label.title = `Friend request from ${requesterId}`;
      const actions = document.createElement('div');
      actions.className = 'request-actions';
      [['Accept', true], ['Decline', false]].forEach(([text, accept]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = accept ? 'accept-request' : '';
        button.dataset.respondTo = requesterId;
        button.dataset.accept = String(accept);
        button.textContent = text;
        actions.appendChild(button);
      });
      item.append(label, actions);
      elements.requestsList.appendChild(item);
    });
  }

  function displayMessage(message, isMine = message.from === session.id) {
    const item = document.createElement('article');
    item.className = `message${isMine ? ' mine' : ''}`;
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    const authorName = isMine
      ? getDisplayName(session.id, state.profile)
      : (message.from || 'Member');
    avatar.textContent = createInitials(authorName);

    const body = document.createElement('div');
    body.className = 'message-body';
    const meta = document.createElement('div');
    meta.className = 'message-meta';
    const author = document.createElement('span');
    author.className = 'message-author';
    author.textContent = authorName;
    const time = document.createElement('time');
    time.className = 'message-time';
    time.dateTime = new Date(message.ts || Date.now()).toISOString();
    time.textContent = new Date(message.ts || Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const text = document.createElement('p');
    text.className = 'message-text';
    text.textContent = message.text;
    meta.append(author, time);
    body.append(meta, text);
    item.append(avatar, body);
    elements.messages.appendChild(item);
    elements.messages.scrollTop = elements.messages.scrollHeight;
  }

  function displaySystemMessage(text) {
    const item = document.createElement('div');
    item.className = 'system-message';
    item.textContent = text;
    elements.messages.appendChild(item);
    elements.messages.scrollTop = elements.messages.scrollHeight;
  }

  function createTaskCard(task) {
    const card = document.createElement('article');
    card.className = 'task-card';
    const title = document.createElement('h4');
    title.textContent = task.title;
    card.appendChild(title);

    if (task.description) {
      const description = document.createElement('p');
      description.className = 'task-card-description';
      description.textContent = task.description;
      card.appendChild(description);
    }

    if (task.dueDate) {
      const dueDate = document.createElement('time');
      dueDate.className = 'task-card-due';
      dueDate.dateTime = task.dueDate;
      dueDate.textContent = `Due ${new Date(`${task.dueDate}T00:00:00`).toLocaleDateString()}`;
      card.appendChild(dueDate);
    }

    const footer = document.createElement('div');
    footer.className = 'task-card-footer';
    const creator = document.createElement('span');
    creator.className = 'task-card-creator';
    creator.textContent = `Added by ${task.createdBy}`;
    const status = document.createElement('select');
    status.className = 'task-status-select';
    status.dataset.taskId = task.id;
    status.setAttribute('aria-label', `Status for ${task.title}`);
    taskColumns.forEach((column) => {
      const option = document.createElement('option');
      option.value = column.status;
      option.textContent = column.label;
      status.appendChild(option);
    });
    status.value = task.status;
    footer.append(creator, status);
    card.appendChild(footer);
    return card;
  }

  function renderProjectBoard() {
    taskColumns.forEach((column) => {
      column.list.replaceChildren();
      const tasks = state.tasks.filter((task) => task.status === column.status);
      column.count.textContent = String(tasks.length);
      tasks.forEach((task) => column.list.appendChild(createTaskCard(task)));
      if (!tasks.length) {
        const empty = document.createElement('p');
        empty.className = 'task-empty';
        empty.textContent = column.status === 'todo' ? 'No tasks yet. Add the first next step.' : 'Tasks will appear here as work moves along.';
        column.list.appendChild(empty);
      }
    });
  }

  const skillLevelLabels = {
    learning: 'Learning',
    practicing: 'Practicing',
    confident: 'Confident'
  };

  function careerEmptyMessage(container, message) {
    const empty = document.createElement('p');
    empty.className = 'career-empty';
    empty.textContent = message;
    container.appendChild(empty);
  }

  function renderCareerSkills() {
    elements.careerSkills.replaceChildren();
    state.careerProfile.skills.forEach((skill) => {
      const item = document.createElement('article');
      item.className = 'career-item';
      const copy = document.createElement('div');
      copy.className = 'career-item-copy';
      const name = document.createElement('strong');
      name.textContent = skill.name;
      const level = document.createElement('span');
      level.className = 'career-item-level';
      level.textContent = skillLevelLabels[skill.level];
      copy.append(name, level);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'career-remove-button';
      remove.dataset.removeSkill = skill.id;
      remove.setAttribute('aria-label', `Remove ${skill.name}`);
      remove.textContent = 'Remove';
      item.append(copy, remove);
      elements.careerSkills.appendChild(item);
    });
    if (!state.careerProfile.skills.length) {
      careerEmptyMessage(elements.careerSkills, 'Add a skill you are learning or want to use in your next project.');
    }
  }

  function renderCareerProjects() {
    elements.careerProjects.replaceChildren();
    state.careerProfile.projects.forEach((project) => {
      const item = document.createElement('article');
      item.className = 'career-item';
      const copy = document.createElement('div');
      copy.className = 'career-item-copy';
      const title = document.createElement('strong');
      title.textContent = project.title;
      copy.appendChild(title);
      if (project.description) {
        const description = document.createElement('p');
        description.textContent = project.description;
        copy.appendChild(description);
      }
      if (project.technologies.length) {
        const technologies = document.createElement('div');
        technologies.className = 'career-item-tools';
        project.technologies.forEach((technology) => {
          const tag = document.createElement('span');
          tag.textContent = technology;
          technologies.appendChild(tag);
        });
        copy.appendChild(technologies);
      }
      if (project.link) {
        const link = document.createElement('a');
        link.className = 'career-item-link';
        link.href = project.link;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = project.link;
        copy.appendChild(link);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'career-remove-button';
      remove.dataset.removeProject = project.id;
      remove.setAttribute('aria-label', `Remove ${project.title}`);
      remove.textContent = 'Remove';
      item.append(copy, remove);
      elements.careerProjects.appendChild(item);
    });
    if (!state.careerProfile.projects.length) {
      careerEmptyMessage(elements.careerProjects, 'Add a class, personal, or work project to start your portfolio.');
    }
  }

  function renderCareerResume() {
    const displayName = getDisplayName(session.id, state.profile);
    elements.careerPreviewName.textContent = displayName;
    elements.careerPreviewRole.textContent = state.careerProfile.targetRole
      ? `Target role: ${state.careerProfile.targetRole}`
      : '';
    elements.careerPreviewHeadline.textContent = state.careerProfile.headline;
    elements.careerPreviewAbout.textContent = state.careerProfile.about;
    elements.careerPreviewEducation.textContent = state.careerProfile.education;
    elements.careerPreviewEducation.hidden = !state.careerProfile.education;

    elements.careerPreviewSkills.replaceChildren();
    state.careerProfile.skills.forEach((skill) => {
      const tag = document.createElement('span');
      tag.className = 'resume-skill';
      const name = document.createElement('span');
      name.textContent = skill.name;
      const level = document.createElement('small');
      level.textContent = skillLevelLabels[skill.level];
      tag.append(name, level);
      elements.careerPreviewSkills.appendChild(tag);
    });
    elements.resumeSkillsSection.hidden = !state.careerProfile.skills.length;

    elements.careerPreviewProjects.replaceChildren();
    state.careerProfile.projects.forEach((project) => {
      const item = document.createElement('article');
      item.className = 'resume-project';
      const title = document.createElement('h4');
      title.textContent = project.title;
      item.appendChild(title);
      if (project.description) {
        const description = document.createElement('p');
        description.textContent = project.description;
        item.appendChild(description);
      }
      if (project.technologies.length) {
        const technologies = document.createElement('div');
        technologies.className = 'resume-project-tech';
        project.technologies.forEach((technology) => {
          const tag = document.createElement('span');
          tag.textContent = technology;
          technologies.appendChild(tag);
        });
        item.appendChild(technologies);
      }
      if (project.link) {
        const link = document.createElement('a');
        link.href = project.link;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = project.link;
        item.appendChild(link);
      }
      elements.careerPreviewProjects.appendChild(item);
    });
    elements.resumeProjectsSection.hidden = !state.careerProfile.projects.length;
  }

  function renderCareerStudio() {
    elements.careerTargetRole.value = state.careerProfile.targetRole;
    elements.careerHeadline.value = state.careerProfile.headline;
    elements.careerAbout.value = state.careerProfile.about;
    elements.careerEducation.value = state.careerProfile.education;
    renderCareerSkills();
    renderCareerProjects();
    renderCareerResume();
  }

  async function loadCareerProfile() {
    state.careerProfile = await api('/api/growth');
    renderCareerStudio();
  }

  function createAdminFeedbackCard(report) {
    const card = document.createElement('article');
    card.className = 'admin-feedback-card';
    const header = document.createElement('div');
    header.className = 'admin-feedback-header';
    const type = document.createElement('span');
    type.className = 'admin-feedback-type';
    type.textContent = ({ bug: 'Bug report', idea: 'Idea', other: 'Other' })[report.type] || 'Feedback';
    const date = document.createElement('time');
    const timestamp = new Date(Number(report.createdAt));
    date.textContent = Number.isNaN(timestamp.getTime()) ? 'Date unavailable' : timestamp.toLocaleString();
    if (!Number.isNaN(timestamp.getTime())) date.dateTime = timestamp.toISOString();
    header.append(type, date);

    const summary = document.createElement('h3');
    summary.className = 'admin-feedback-summary';
    summary.textContent = report.summary;
    const details = document.createElement('p');
    details.className = 'admin-feedback-details';
    details.textContent = report.details;

    const metadata = document.createElement('p');
    metadata.className = 'admin-feedback-metadata';
    const submittedBy = report.userId || 'Account no longer available';
    const context = [report.currentView, report.viewport].filter(Boolean).join(' · ');
    metadata.textContent = context ? `From ${submittedBy} · ${context}` : `From ${submittedBy}`;

    const statusLabel = document.createElement('label');
    statusLabel.className = 'admin-feedback-status-label';
    statusLabel.textContent = 'Status';
    const status = document.createElement('select');
    status.className = 'text-field admin-feedback-status';
    status.dataset.feedbackId = report.id;
    status.dataset.status = report.status || 'new';
    status.setAttribute('aria-label', `Status for ${report.summary}`);
    [
      ['new', 'New'],
      ['in_progress', 'In progress'],
      ['resolved', 'Resolved']
    ].forEach(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      status.appendChild(option);
    });
    status.value = report.status || 'new';
    statusLabel.appendChild(status);
    card.append(header, summary, details, metadata, statusLabel);
    return card;
  }

  async function loadAdminOverview(reset = false) {
    if (state.adminLoading) return;
    elements.adminError.hidden = true;
    if (reset) {
      state.adminOffset = 0;
      elements.adminFeedbackList.replaceChildren();
    }
    state.adminLoading = true;
    elements.adminLoadMessage.hidden = false;
    elements.adminLoadMessage.textContent = 'Loading feedback…';
    elements.loadMoreAdminFeedbackBtn.disabled = true;
    try {
      const result = await api(`/api/admin/overview?limit=25&offset=${state.adminOffset}`);
      elements.adminRegisteredCount.textContent = result.registeredCount.toLocaleString();
      elements.adminFeedbackCount.textContent = result.feedbackCount.toLocaleString();
      state.adminFeedbackCount = result.feedbackCount;
      result.feedback.forEach((report) => {
        elements.adminFeedbackList.appendChild(createAdminFeedbackCard(report));
      });
      state.adminOffset += result.feedback.length;
      elements.loadMoreAdminFeedbackBtn.hidden = state.adminOffset >= state.adminFeedbackCount;
      elements.adminLoadMessage.textContent = state.adminFeedbackCount
        ? ''
        : 'No feedback reports yet.';
      elements.adminLoadMessage.hidden = Boolean(state.adminFeedbackCount);
    } catch (error) {
      setFormError('adminError', error.message);
      elements.adminLoadMessage.hidden = true;
    } finally {
      state.adminLoading = false;
      elements.loadMoreAdminFeedbackBtn.disabled = false;
    }
  }

  async function updateAdminFeedbackStatus(select) {
    const previousStatus = select.dataset.status;
    select.disabled = true;
    try {
      await api(`/api/admin/feedback/${encodeURIComponent(select.dataset.feedbackId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: select.value })
      });
      select.dataset.status = select.value;
      showToast('Feedback status updated.');
    } catch (error) {
      select.value = previousStatus;
      showToast(error.message, true);
    } finally {
      select.disabled = false;
    }
  }

  async function saveCareerProfile(profile) {
    const saved = await api('/api/growth', {
      method: 'PUT',
      body: JSON.stringify(profile)
    });
    state.careerProfile = saved;
    renderCareerStudio();
    return saved;
  }

  const journeyStatusLabels = {
    recruiting: 'Finding teammates',
    active: 'In progress',
    completed: 'Completed'
  };
  const journeyUpdateLabels = {
    design: 'Design note',
    experiment: 'Test / experiment',
    decision: 'Engineering decision',
    reflection: 'What we learned'
  };

  function getSelectedJourney() {
    return state.journeys.find((journey) => journey.id === state.selectedJourneyId) || null;
  }

  function isJourneyMember(journey) {
    return journey.members.some((member) => member.id === session.id);
  }

  function renderJourneyList() {
    elements.journeyList.replaceChildren();
    state.journeys.forEach((journey) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `journey-card${journey.id === state.selectedJourneyId ? ' is-selected' : ''}`;
      card.dataset.journeyId = journey.id;
      const heading = document.createElement('div');
      heading.className = 'journey-card-heading';
      const title = document.createElement('h3');
      title.textContent = journey.title;
      const status = document.createElement('span');
      status.className = `journey-status${journey.status === 'active' ? ' is-active' : ''}${journey.status === 'completed' ? ' is-completed' : ''}`;
      status.textContent = journeyStatusLabels[journey.status];
      heading.append(title, status);
      const problem = document.createElement('p');
      problem.textContent = journey.problem;
      const meta = document.createElement('div');
      meta.className = 'journey-card-meta';
      const team = document.createElement('span');
      team.textContent = `${journey.members.length} ${journey.members.length === 1 ? 'teammate' : 'teammates'}`;
      const duration = document.createElement('span');
      duration.textContent = `${journey.durationWeeks} ${journey.durationWeeks === 1 ? 'week' : 'weeks'}`;
      meta.append(team, duration);
      card.append(heading, problem, meta);
      elements.journeyList.appendChild(card);
    });
  }

  function renderJourneyDetail() {
    const journey = getSelectedJourney();
    elements.journeyWorkspace.hidden = !journey;
    if (!journey) return;

    const member = isJourneyMember(journey);
    const completed = journey.status === 'completed';
    const allMilestonesComplete = journey.milestones.every((milestone) => milestone.completedAt);
    elements.journeyStatus.className = `journey-status${journey.status === 'active' ? ' is-active' : ''}${completed ? ' is-completed' : ''}`;
    elements.journeyStatus.textContent = journeyStatusLabels[journey.status];
    elements.journeyDuration.textContent = `${journey.durationWeeks} ${journey.durationWeeks === 1 ? 'week' : 'weeks'}`;
    elements.journeyTitle.textContent = journey.title;
    elements.journeyCreator.textContent = `Started by ${journey.createdBy === session.id
      ? getDisplayName(journey.createdBy, state.profile)
      : journey.createdBy}`;
    elements.journeyProblem.textContent = journey.problem;
    elements.journeyDeliverables.textContent = journey.deliverables;
    elements.joinJourneyBtn.hidden = member || completed;
    elements.completeJourneyBtn.hidden = journey.createdBy !== session.id || completed;
    elements.completeJourneyBtn.disabled = !allMilestonesComplete;
    elements.completeJourneyBtn.title = allMilestonesComplete
      ? 'Mark this project as complete'
      : 'Complete every milestone before closing this journey.';
    document.getElementById('journeyUpdateForm').hidden = !member || completed;

    elements.journeyTags.replaceChildren();
    journey.skills.forEach((label) => {
      const tag = document.createElement('span');
      tag.className = 'journey-tag';
      tag.textContent = `Skill · ${label}`;
      elements.journeyTags.appendChild(tag);
    });
    journey.tools.forEach((label) => {
      const tag = document.createElement('span');
      tag.className = 'journey-tag is-tool';
      tag.textContent = `Tool · ${label}`;
      elements.journeyTags.appendChild(tag);
    });

    elements.journeyMilestones.replaceChildren();
    const completeCount = journey.milestones.filter((milestone) => milestone.completedAt).length;
    elements.journeyMilestoneCount.textContent = `${completeCount}/${journey.milestones.length}`;
    journey.milestones.forEach((milestone, index) => {
      const item = document.createElement('li');
      item.className = `journey-milestone${milestone.completedAt ? ' is-complete' : ''}`;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'milestone-toggle';
      toggle.dataset.milestoneId = milestone.id;
      toggle.disabled = !member || completed || Boolean(milestone.completedAt);
      toggle.setAttribute('aria-label', `${milestone.completedAt ? 'Completed' : 'Complete'} milestone: ${milestone.title}`);
      toggle.textContent = milestone.completedAt ? '✓' : String(index + 1);
      const copy = document.createElement('div');
      copy.className = 'journey-milestone-copy';
      const title = document.createElement('strong');
      title.textContent = milestone.title;
      copy.appendChild(title);
      if (milestone.completedAt) {
        const detail = document.createElement('small');
        detail.textContent = `Completed by ${milestone.completedBy} · ${new Date(milestone.completedAt).toLocaleDateString()}`;
        copy.appendChild(detail);
      }
      item.append(toggle, copy);
      elements.journeyMilestones.appendChild(item);
    });

    elements.journeyMembers.replaceChildren();
    elements.journeyMemberCount.textContent = String(journey.members.length);
    journey.members.forEach((memberInfo) => {
      const memberTag = document.createElement('span');
      memberTag.className = 'journey-member';
      memberTag.textContent = memberInfo.id === journey.createdBy
        ? `${memberInfo.id} · creator`
        : memberInfo.id;
      elements.journeyMembers.appendChild(memberTag);
    });

    elements.journeyTimeline.replaceChildren();
    journey.updates.slice().reverse().forEach((update) => {
      const item = document.createElement('article');
      item.className = 'journey-update';
      const meta = document.createElement('div');
      meta.className = 'journey-update-meta';
      const author = document.createElement('strong');
      author.textContent = update.author === session.id
        ? getDisplayName(update.author, state.profile)
        : update.author;
      const kind = document.createElement('span');
      kind.textContent = journeyUpdateLabels[update.kind];
      const timestamp = document.createElement('time');
      timestamp.dateTime = new Date(update.createdAt).toISOString();
      timestamp.textContent = new Date(update.createdAt).toLocaleString();
      meta.append(author, kind, timestamp);
      const message = document.createElement('p');
      message.textContent = update.message;
      item.append(meta, message);
      elements.journeyTimeline.appendChild(item);
    });
    if (!journey.updates.length) {
      const empty = document.createElement('p');
      empty.className = 'career-empty';
      empty.textContent = member
        ? 'No build notes yet. Record the first design choice or test.'
        : 'Join the team to add design notes, experiments, and lessons learned.';
      elements.journeyTimeline.appendChild(empty);
    }
  }

  function renderBuildJourneys() {
    renderJourneyList();
    const empty = state.journeys.length === 0;
    elements.journeyEmpty.hidden = !empty;
    elements.journeyWorkspace.hidden = empty || !getSelectedJourney();
    if (!empty) renderJourneyDetail();
  }

  async function loadBuildJourneys(name, version) {
    const journeys = await api(`/api/communities/${encodeURIComponent(name)}/journeys`);
    if (state.viewVersion !== version || state.mode !== 'community' || state.community !== name) return;
    state.journeys = journeys;
    if (!journeys.some((journey) => journey.id === state.selectedJourneyId)) {
      state.selectedJourneyId = journeys.length ? journeys[0].id : null;
    }
    renderBuildJourneys();
  }

  async function refreshBuildJourneys(name) {
    if (state.mode !== 'community' || state.community !== name) return;
    await loadBuildJourneys(name, state.viewVersion);
  }

  function upsertTask(task) {
    if (state.mode !== 'community' || state.community !== task.community) return;
    const index = state.tasks.findIndex((current) => current.id === task.id);
    if (index === -1) state.tasks.push(task);
    else state.tasks[index] = task;
    renderProjectBoard();
  }

  async function loadCommunityTasks(name, version) {
    const tasks = await api(`/api/communities/${encodeURIComponent(name)}/tasks`);
    if (state.viewVersion !== version || state.mode !== 'community' || state.community !== name) return;
    state.tasks = tasks;
    renderProjectBoard();
  }

  function showChatHeader({ title, subtitle, icon, direct = false, meta = '' }) {
    elements.welcomeView.hidden = true;
    elements.chatView.hidden = false;
    elements.careerView.hidden = true;
    document.getElementById('careerBtn').classList.remove('is-active');
    document.getElementById('homeBtn').classList.remove('is-active');
    elements.communityTabs.hidden = direct;
    if (direct) {
      elements.projectBoardView.hidden = true;
      elements.buildJourneyView.hidden = true;
      elements.messages.hidden = false;
      elements.chatContext.hidden = false;
      elements.composer.hidden = false;
    }
    elements.chatTitle.textContent = title;
    elements.chatSubtitle.textContent = subtitle;
    elements.chatHeadingIcon.textContent = icon;
    elements.chatHeadingIcon.classList.toggle('is-direct', direct);
    elements.messages.classList.toggle('is-direct', direct);
    elements.chatHeaderMeta.replaceChildren();
    if (direct) {
      const createCommunityButton = document.createElement('button');
      createCommunityButton.className = 'button button-quiet direct-community-button';
      createCommunityButton.type = 'button';
      createCommunityButton.textContent = '＋ Community';
      createCommunityButton.title = 'Create a public community your friend can join';
      createCommunityButton.addEventListener('click', () => openModal('communityModal'));
      elements.chatHeaderMeta.appendChild(createCommunityButton);
    } else {
      elements.chatHeaderMeta.textContent = meta;
    }
    elements.breadcrumbCurrent.textContent = title;
    elements.contextText.textContent = direct
      ? 'This conversation is only visible to you and your friend.'
      : 'A shared space to ask questions, exchange ideas, and help each other grow.';
    elements.messageInput.placeholder = direct ? `Message ${title}…` : `Message #${title}…`;
  }

  async function openCommunity(name) {
    state.mode = 'community';
    state.community = name;
    state.friend = null;
    state.tasks = [];
    state.journeys = [];
    state.selectedJourneyId = null;
    const version = ++state.viewVersion;
    renderCommunities(await api('/api/communities'));
    showChatHeader({
      title: name,
      subtitle: 'A shared space to exchange ideas',
      icon: '#',
      meta: 'Community'
    });
    setCommunityPane('chat');
    elements.messages.replaceChildren();
    renderProjectBoard();
    renderBuildJourneys();
    if (state.socket && state.socket.connected) state.socket.emit('community:join', name);
    loadCommunityTasks(name, version).catch((error) => showToast(error.message, true));
    loadBuildJourneys(name, version).catch((error) => showToast(error.message, true));
    elements.messageInput.focus();
    elements.sidebar.classList.remove('is-open');
  }

  async function openDirectMessage(friendId) {
    const version = ++state.viewVersion;
    state.mode = 'private';
    state.friend = friendId;
    state.community = null;
    state.tasks = [];
    state.journeys = [];
    state.selectedJourneyId = null;
    state.communityPane = 'chat';
    renderCommunities(await api('/api/communities'));
    const friend = await api(`/api/users/${encodeURIComponent(friendId)}`);
    if (version !== state.viewVersion) return;
    const displayName = getDisplayName(friendId, friend.profile);
    showChatHeader({
      title: displayName,
      subtitle: `EngiNet ID: ${friendId}`,
      icon: createInitials(displayName),
      direct: true,
      meta: 'Direct message'
    });
    elements.messages.replaceChildren();
    const messages = await api(`/api/direct-messages/${encodeURIComponent(friendId)}`);
    if (version !== state.viewVersion) return;
    messages.forEach((message) => displayMessage(message));
    if (!messages.length) displaySystemMessage('This is the start of your conversation. Say hello!');
    elements.sidebar.scrollTop = 0;
    elements.detailsPanel.scrollTop = 0;
    elements.friendsList.scrollTop = 0;
    elements.messageInput.focus();
    closePeoplePanel();
    elements.sidebar.classList.remove('is-open');
  }

  function showHome() {
    state.viewVersion += 1;
    state.mode = null;
    state.community = null;
    state.friend = null;
    state.tasks = [];
    elements.communityTabs.hidden = true;
    elements.projectBoardView.hidden = true;
    elements.buildJourneyView.hidden = true;
    elements.chatView.hidden = true;
    elements.careerView.hidden = true;
    elements.welcomeView.hidden = false;
    elements.breadcrumbCurrent.textContent = 'Overview';
    document.getElementById('homeBtn').classList.add('is-active');
    document.getElementById('careerBtn').classList.remove('is-active');
    elements.sidebar.classList.remove('is-open');
  }

  function openCareerStudio() {
    state.viewVersion += 1;
    state.mode = 'career';
    state.community = null;
    state.friend = null;
    state.tasks = [];
    elements.welcomeView.hidden = true;
    elements.chatView.hidden = true;
    elements.careerView.hidden = false;
    elements.breadcrumbCurrent.textContent = 'Career Studio';
    document.getElementById('homeBtn').classList.remove('is-active');
    document.getElementById('careerBtn').classList.add('is-active');
    elements.sidebar.classList.remove('is-open');
  }

  function setCommunityPane(pane) {
    if (state.mode !== 'community') return;
    state.communityPane = pane;
    const showBoard = pane === 'board';
    const showJourneys = pane === 'journeys';
    const showChat = !showBoard && !showJourneys;
    elements.projectBoardView.hidden = !showBoard;
    elements.buildJourneyView.hidden = !showJourneys;
    elements.messages.hidden = !showChat;
    elements.chatContext.hidden = !showChat;
    elements.composer.hidden = !showChat;
    elements.communityChatTab.classList.toggle('is-active', showChat);
    elements.communityJourneyTab.classList.toggle('is-active', showJourneys);
    elements.communityBoardTab.classList.toggle('is-active', showBoard);
    elements.communityChatTab.setAttribute('aria-pressed', String(showChat));
    elements.communityJourneyTab.setAttribute('aria-pressed', String(showJourneys));
    elements.communityBoardTab.setAttribute('aria-pressed', String(showBoard));
  }

  function openModal(id) {
    document.getElementById(id).hidden = false;
    const input = document.getElementById(id).querySelector('input');
    if (input) window.setTimeout(() => input.focus(), 0);
  }

  function closeModal(id) {
    document.getElementById(id).hidden = true;
    const form = document.getElementById(id).querySelector('form');
    if (form) form.reset();
    if (id === 'friendModal') {
      document.getElementById('friendSubmitBtn').hidden = false;
      document.getElementById('openFriendChatBtn').hidden = true;
      document.getElementById('friendError').classList.remove('is-success');
    }
    document.getElementById('communityError').hidden = true;
    document.getElementById('friendError').hidden = true;
    document.getElementById('profileError').hidden = true;
    document.getElementById('taskError').hidden = true;
    document.getElementById('journeyError').hidden = true;
    document.getElementById('skillError').hidden = true;
    document.getElementById('careerProjectError').hidden = true;
    document.getElementById('feedbackError').hidden = true;
  }

  function openPeoplePanel() {
    if (!window.matchMedia('(max-width: 960px)').matches) return;
    elements.sidebar.classList.remove('is-open');
    elements.detailsPanel.classList.add('is-open');
    elements.peoplePanelBackdrop.hidden = false;
    document.getElementById('openPeoplePanelBtn').setAttribute('aria-expanded', 'true');
  }

  function closePeoplePanel() {
    elements.detailsPanel.classList.remove('is-open');
    elements.peoplePanelBackdrop.hidden = true;
    document.getElementById('openPeoplePanelBtn').setAttribute('aria-expanded', 'false');
  }

  async function sendMessage() {
    const text = elements.messageInput.value.trim();
    if (!text || !state.mode) return;
    const message = { from: session.id, text, ts: Date.now() };
    if (state.mode === 'community' && state.community) {
      state.socket.emit('community:message', { community: state.community, text });
      displayMessage(message, true);
    } else if (state.mode === 'private' && state.friend) {
      state.socket.emit('private:message', { to: state.friend, text });
      displayMessage(message, true);
    }
    elements.messageInput.value = '';
    elements.messageInput.style.height = 'auto';
  }

  async function signOut(notifyServer = true) {
    if (notifyServer) {
      try {
        await fetch('/api/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-enginet-token': session.token },
          body: JSON.stringify({ token: session.token })
        });
      } catch (error) {
        console.warn('Could not notify the server about sign out:', error);
      }
    }
    if (state.socket) state.socket.disconnect();
    localStorage.removeItem('enginet_id');
    localStorage.removeItem('enginet_token');
    window.location.replace('/');
  }

  elements.communityList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-community]');
    if (button) openCommunity(button.dataset.community).catch((error) => showToast(error.message, true));
  });

  elements.communityChatTab.addEventListener('click', () => setCommunityPane('chat'));
  elements.communityJourneyTab.addEventListener('click', () => setCommunityPane('journeys'));
  elements.communityBoardTab.addEventListener('click', () => setCommunityPane('board'));
  document.getElementById('createTaskBtn').addEventListener('click', () => openModal('taskModal'));

  function openJourneyModal() {
    document.getElementById('journeyInputTitle').value = 'Campus equipment checkout tracker';
    document.getElementById('journeyInputProblem').value = 'Students often cannot tell what equipment is available, who has borrowed it, or when it will be returned.';
    document.getElementById('journeyInputDeliverables').value = 'A small prototype that tracks equipment availability, a short test with students, and a note explaining privacy and usability trade-offs.';
    document.getElementById('journeyInputSkills').value = 'Problem framing, Team collaboration, Testing';
    document.getElementById('journeyInputTools').value = '';
    document.getElementById('journeyInputWeeks').value = '2';
    document.getElementById('journeyInputMilestones').value = [
      'Talk to potential users and confirm the problem',
      'Sketch a solution and split the work',
      'Build a small prototype and test it',
      'Demo the result and record what the team learned'
    ].join('\n');
    openModal('journeyModal');
  }

  document.getElementById('createJourneyBtn').addEventListener('click', openJourneyModal);
  document.getElementById('emptyCreateJourneyBtn').addEventListener('click', openJourneyModal);

  elements.journeyList.addEventListener('click', (event) => {
    const card = event.target.closest('[data-journey-id]');
    if (!card) return;
    state.selectedJourneyId = card.dataset.journeyId;
    renderBuildJourneys();
  });

  document.getElementById('journeyForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('journeyError', '');
    const submitButton = event.currentTarget.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    const commaSeparated = (id) => document.getElementById(id).value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    try {
      const journey = await api(`/api/communities/${encodeURIComponent(state.community)}/journeys`, {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('journeyInputTitle').value,
          problem: document.getElementById('journeyInputProblem').value,
          deliverables: document.getElementById('journeyInputDeliverables').value,
          skills: commaSeparated('journeyInputSkills'),
          tools: commaSeparated('journeyInputTools'),
          durationWeeks: Number(document.getElementById('journeyInputWeeks').value),
          milestones: document.getElementById('journeyInputMilestones').value
            .split(/\r?\n/)
            .map((milestone) => milestone.trim())
            .filter(Boolean)
        })
      });
      state.selectedJourneyId = journey.id;
      const existing = state.journeys.findIndex((item) => item.id === journey.id);
      if (existing === -1) state.journeys.unshift(journey);
      else state.journeys[existing] = journey;
      renderBuildJourneys();
      setCommunityPane('journeys');
      closeModal('journeyModal');
      showToast('Build journey started. Invite others in this community to join your team.');
    } catch (error) {
      setFormError('journeyError', error.message);
    } finally {
      submitButton.disabled = false;
    }
  });

  document.getElementById('joinJourneyBtn').addEventListener('click', async () => {
    const journey = getSelectedJourney();
    if (!journey) return;
    const button = elements.joinJourneyBtn;
    button.disabled = true;
    try {
      const joined = await api(
        `/api/communities/${encodeURIComponent(state.community)}/journeys/${encodeURIComponent(journey.id)}/join`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      state.journeys = state.journeys.map((item) => item.id === joined.id ? joined : item);
      renderBuildJourneys();
      showToast('You joined the project team.');
    } catch (error) {
      showToast(error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  elements.journeyMilestones.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-milestone-id]');
    const journey = getSelectedJourney();
    if (!button || !journey) return;
    button.disabled = true;
    try {
      const updated = await api(
        `/api/communities/${encodeURIComponent(state.community)}/journeys/${encodeURIComponent(journey.id)}/milestones/${encodeURIComponent(button.dataset.milestoneId)}`,
        { method: 'PATCH', body: JSON.stringify({}) }
      );
      state.journeys = state.journeys.map((item) => item.id === updated.id ? updated : item);
      renderBuildJourneys();
    } catch (error) {
      showToast(error.message, true);
      button.disabled = false;
    }
  });

  document.getElementById('journeyUpdateForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const journey = getSelectedJourney();
    if (!journey) return;
    const form = event.currentTarget;
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      const updated = await api(
        `/api/communities/${encodeURIComponent(state.community)}/journeys/${encodeURIComponent(journey.id)}/updates`,
        {
          method: 'POST',
          body: JSON.stringify({
            kind: document.getElementById('journeyUpdateKind').value,
            message: document.getElementById('journeyUpdateMessage').value
          })
        }
      );
      state.journeys = state.journeys.map((item) => item.id === updated.id ? updated : item);
      form.reset();
      renderBuildJourneys();
      showToast('Added to the team build log.');
    } catch (error) {
      showToast(error.message, true);
    } finally {
      submitButton.disabled = false;
    }
  });

  elements.completeJourneyBtn.addEventListener('click', async () => {
    const journey = getSelectedJourney();
    if (!journey) return;
    elements.completeJourneyBtn.disabled = true;
    try {
      const completed = await api(
        `/api/communities/${encodeURIComponent(state.community)}/journeys/${encodeURIComponent(journey.id)}/complete`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      state.journeys = state.journeys.map((item) => item.id === completed.id ? completed : item);
      renderBuildJourneys();
      showToast('Journey complete.');
    } catch (error) {
      showToast(error.message, true);
      elements.completeJourneyBtn.disabled = false;
    }
  });

  document.getElementById('taskForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('taskError', '');
    const submitButton = event.currentTarget.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      const task = await api(`/api/communities/${encodeURIComponent(state.community)}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('taskTitle').value,
          description: document.getElementById('taskDescription').value,
          dueDate: document.getElementById('taskDueDate').value
        })
      });
      upsertTask(task);
      closeModal('taskModal');
      showToast('Task added to the community board.');
    } catch (error) {
      setFormError('taskError', error.message);
    } finally {
      submitButton.disabled = false;
    }
  });

  document.getElementById('careerProfileForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('careerError', '');
    const profile = Object.assign({}, state.careerProfile, {
      targetRole: elements.careerTargetRole.value,
      headline: elements.careerHeadline.value,
      about: elements.careerAbout.value,
      education: elements.careerEducation.value
    });
    try {
      await saveCareerProfile(profile);
      showToast('Career story saved privately.');
    } catch (error) {
      setFormError('careerError', error.message);
    }
  });

  document.getElementById('skillForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('skillError', '');
    const skill = {
      name: document.getElementById('skillName').value,
      level: document.getElementById('skillLevel').value
    };
    try {
      await saveCareerProfile(Object.assign({}, state.careerProfile, {
        skills: [...state.careerProfile.skills, skill]
      }));
      closeModal('skillModal');
      showToast('Skill added to your growth plan.');
    } catch (error) {
      setFormError('skillError', error.message);
    }
  });

  document.getElementById('careerProjectForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('careerProjectError', '');
    const project = {
      title: document.getElementById('careerProjectTitle').value,
      description: document.getElementById('careerProjectDescription').value,
      technologies: document.getElementById('careerProjectTech').value
        .split(',')
        .map((technology) => technology.trim())
        .filter(Boolean),
      link: document.getElementById('careerProjectLink').value
    };
    try {
      await saveCareerProfile(Object.assign({}, state.careerProfile, {
        projects: [...state.careerProfile.projects, project]
      }));
      closeModal('projectModal');
      showToast('Project added to your portfolio.');
    } catch (error) {
      setFormError('careerProjectError', error.message);
    }
  });

  elements.careerSkills.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-remove-skill]');
    if (!button) return;
    const skills = state.careerProfile.skills.filter((skill) => skill.id !== button.dataset.removeSkill);
    try {
      await saveCareerProfile(Object.assign({}, state.careerProfile, { skills }));
      showToast('Skill removed.');
    } catch (error) {
      showToast(error.message, true);
    }
  });

  elements.careerProjects.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-remove-project]');
    if (!button) return;
    const projects = state.careerProfile.projects.filter((project) => project.id !== button.dataset.removeProject);
    try {
      await saveCareerProfile(Object.assign({}, state.careerProfile, { projects }));
      showToast('Project removed from your portfolio.');
    } catch (error) {
      showToast(error.message, true);
    }
  });

  elements.projectBoardView.addEventListener('change', async (event) => {
    const select = event.target.closest('[data-task-id]');
    if (!select) return;
    const currentTask = state.tasks.find((task) => task.id === select.dataset.taskId);
    if (!currentTask) return;
    const previousStatus = currentTask.status;
    select.disabled = true;
    try {
      const task = await api(`/api/communities/${encodeURIComponent(state.community)}/tasks/${encodeURIComponent(currentTask.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: select.value })
      });
      upsertTask(task);
    } catch (error) {
      select.value = previousStatus;
      showToast(error.message, true);
    } finally {
      select.disabled = false;
    }
  });

  elements.friendsList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-friend]');
    if (button) openDirectMessage(button.dataset.friend).catch((error) => showToast(error.message, true));
  });

  elements.requestsList.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-respond-to]');
    if (!button) return;
    button.disabled = true;
    try {
      await api('/api/friend-respond', {
        method: 'POST',
        body: JSON.stringify({ from: button.dataset.respondTo, accept: button.dataset.accept === 'true' })
      });
      await loadProfile();
      if (button.dataset.accept === 'true') {
        await openDirectMessage(button.dataset.respondTo);
        showToast('You’re connected. Say hello!');
      } else {
        showToast('Friend request declined.');
      }
    } catch (error) {
      showToast(error.message, true);
      button.disabled = false;
    }
  });

  document.getElementById('communityForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('communityError', '');
    const input = document.getElementById('newCommunityInput');
    try {
      await api('/api/communities', {
        method: 'POST',
        body: JSON.stringify({ name: input.value })
      });
      closeModal('communityModal');
      showToast(`Community “${input.value.trim()}” is ready. Friends can join it from Communities.`);
      await loadCommunities();
    } catch (error) {
      setFormError('communityError', error.message);
    }
  });

  const friendInput = document.getElementById('sendFriendInput');
  const friendSubmitButton = document.getElementById('friendSubmitBtn');
  const openFriendChatButton = document.getElementById('openFriendChatBtn');
  const friendError = document.getElementById('friendError');

  friendInput.addEventListener('input', () => {
    friendSubmitButton.hidden = false;
    openFriendChatButton.hidden = true;
    friendError.classList.remove('is-success');
    setFormError('friendError', '');
  });

  openFriendChatButton.addEventListener('click', () => {
    const friendId = friendInput.value.trim();
    closeModal('friendModal');
    openDirectMessage(friendId).catch((error) => showToast(error.message, true));
  });

  document.getElementById('friendForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('friendError', '');
    try {
      await api('/api/friend-request', {
        method: 'POST',
        body: JSON.stringify({ to: friendInput.value })
      });
      closeModal('friendModal');
      showToast('Friend request sent.');
    } catch (error) {
      if (error.message === 'You are already friends.') {
        friendSubmitButton.hidden = true;
        openFriendChatButton.hidden = false;
        friendError.classList.add('is-success');
        setFormError('friendError', 'You are already connected. Open your direct message below.');
        return;
      }
      setFormError('friendError', error.message);
    }
  });

  document.getElementById('profileForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('profileError', '');
    try {
      const result = await api('/api/profile', {
        method: 'POST',
        body: JSON.stringify({
          profile: {
            displayName: elements.profileDisplayName.value,
            bio: elements.profileBio.value
          }
        })
      });
      state.profile = result.profile;
      closeModal('profileModal');
      await loadProfile();
      showToast('Profile updated.');
    } catch (error) {
      setFormError('profileError', error.message);
    }
  });

  document.getElementById('feedbackForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setFormError('feedbackError', '');
    const submitButton = document.getElementById('feedbackSubmitBtn');
    submitButton.disabled = true;
    try {
      await api('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({
          type: document.getElementById('feedbackType').value,
          summary: document.getElementById('feedbackSummary').value,
          details: document.getElementById('feedbackDetails').value,
          currentView: elements.breadcrumbCurrent.textContent.trim(),
          viewport: `${window.innerWidth}x${window.innerHeight}`
        })
      });
      closeModal('feedbackModal');
      showToast('Thanks for helping make EngiNet better.');
    } catch (error) {
      setFormError('feedbackError', error.message);
    } finally {
      submitButton.disabled = false;
    }
  });

  document.getElementById('createCommunityBtn').addEventListener('click', () => openModal('communityModal'));
  document.getElementById('welcomeCreateBtn').addEventListener('click', () => openModal('communityModal'));
  document.getElementById('addFriendBtn').addEventListener('click', () => openModal('friendModal'));
  document.getElementById('addFriendShortcut').addEventListener('click', () => openModal('friendModal'));
  document.getElementById('openPeoplePanelBtn').addEventListener('click', openPeoplePanel);
  document.getElementById('closePeoplePanelBtn').addEventListener('click', closePeoplePanel);
  elements.peoplePanelBackdrop.addEventListener('click', closePeoplePanel);
  window.addEventListener('resize', () => {
    if (!window.matchMedia('(max-width: 960px)').matches) closePeoplePanel();
  });
  document.getElementById('welcomeFindBtn').addEventListener('click', () => openModal('friendModal'));
  document.getElementById('openProfileBtn').addEventListener('click', () => openModal('profileModal'));
  document.getElementById('openAdminBtn').addEventListener('click', () => {
    if (!state.isAdmin) return;
    openModal('adminModal');
    document.querySelector('#adminModal .dialog-close').focus();
    loadAdminOverview(true);
  });
  elements.loadMoreAdminFeedbackBtn.addEventListener('click', () => loadAdminOverview());
  elements.adminFeedbackList.addEventListener('change', (event) => {
    const select = event.target.closest('[data-feedback-id]');
    if (select) updateAdminFeedbackStatus(select);
  });
  document.getElementById('openFeedbackBtn').addEventListener('click', () => {
    const view = elements.breadcrumbCurrent.textContent.trim();
    document.getElementById('feedbackContext').textContent =
      `Context included: ${view} · ${window.innerWidth} × ${window.innerHeight}`;
    openModal('feedbackModal');
  });
  document.getElementById('careerBtn').addEventListener('click', openCareerStudio);
  document.getElementById('addSkillBtn').addEventListener('click', () => openModal('skillModal'));
  document.getElementById('addProjectBtn').addEventListener('click', () => openModal('projectModal'));
  document.getElementById('printCareerBtn').addEventListener('click', () => window.print());
  document.getElementById('homeBtn').addEventListener('click', showHome);
  document.getElementById('logoutBtn').addEventListener('click', () => signOut());
  document.getElementById('openSidebarBtn').addEventListener('click', () => {
    closePeoplePanel();
    elements.sidebar.classList.add('is-open');
  });
  document.getElementById('closeSidebarBtn').addEventListener('click', () => elements.sidebar.classList.remove('is-open'));

  document.querySelectorAll('[data-close]').forEach((button) => {
    button.addEventListener('click', () => closeModal(button.dataset.close));
  });
  document.querySelectorAll('.overlay').forEach((overlay) => {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) closeModal(overlay.id);
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      document.querySelectorAll('.overlay:not([hidden])').forEach((overlay) => closeModal(overlay.id));
      elements.sidebar.classList.remove('is-open');
    }
  });

  elements.composer.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage();
  });
  elements.messageInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });
  elements.messageInput.addEventListener('input', () => {
    elements.messageInput.style.height = 'auto';
    elements.messageInput.style.height = `${Math.min(elements.messageInput.scrollHeight, 110)}px`;
  });

  state.socket = window.io();
  state.socket.on('connect', () => state.socket.emit('auth', session.token));
  state.socket.on('auth:error', () => signOut(false));
  state.socket.on('presence:count', (count) => {
    elements.presenceCount.textContent = String(count);
    elements.detailOnlineCount.textContent = String(count);
  });
  state.socket.on('community:new', () => loadCommunities().catch((error) => showToast(error.message, true)));
  state.socket.on('community:task:new', upsertTask);
  state.socket.on('community:task:updated', upsertTask);
  state.socket.on('community:journey:changed', ({ community }) => {
    refreshBuildJourneys(community).catch((error) => showToast(error.message, true));
  });
  state.socket.on('history', ({ community, messages }) => {
    if (state.mode !== 'community' || state.community !== community) return;
    elements.messages.replaceChildren();
    messages.forEach((message) => displayMessage(message));
    if (!messages.length) displaySystemMessage(`Welcome to ${community}. Start the conversation.`);
  });
  state.socket.on('message', (message) => {
    if (state.mode === 'community') displayMessage(message);
  });
  state.socket.on('system', (message) => {
    if (state.mode === 'community') displaySystemMessage(message);
  });
  state.socket.on('private:message', (message) => {
    if (state.mode === 'private' && state.friend === message.from) displayMessage(message, false);
    else showToast(`New message from ${message.from}`);
  });
  state.socket.on('friend:request', async ({ from }) => {
    try {
      await loadProfile();
      showToast(`Friend request from ${from}`, false, {
        label: 'View request',
        onClick: () => {
          openPeoplePanel();
          const item = Array.from(elements.requestsList.children)
            .find((request) => request.dataset.requestFrom === from);
          if (item) item.scrollIntoView({ block: 'nearest' });
        }
      });
    } catch (error) {
      showToast(error.message, true);
    }
  });
  state.socket.on('friend:responded', async ({ from, accept }) => {
    try {
      await loadProfile();
      if (accept) {
        showToast(`${from} accepted your request.`, false, {
          label: 'View friend',
          onClick: () => {
            openPeoplePanel();
            const button = Array.from(elements.friendsList.querySelectorAll('[data-friend]'))
              .find((friend) => friend.dataset.friend === from);
            if (button) button.scrollIntoView({ block: 'nearest' });
          }
        });
      } else {
        showToast(`${from} declined your friend request.`);
      }
    } catch (error) {
      showToast(error.message, true);
    }
  });
  state.socket.on('chat:error', (message) => showToast(message, true));

  Promise.all([loadCommunities(), loadProfile(), loadCareerProfile()])
    .catch((error) => showToast(error.message, true));
})();
