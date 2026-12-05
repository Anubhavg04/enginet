const fs = require('fs');
const path = require('path');

const dataDirectory = path.join(__dirname, '..', '..', 'data');
const files = {
  users: path.join(dataDirectory, 'users.json'),
  communities: path.join(dataDirectory, 'communities.json'),
  messages: path.join(dataDirectory, 'messages.json'),
  conversations: path.join(dataDirectory, 'conversations.json'),
  tasks: path.join(dataDirectory, 'tasks.json'),
  careerProfiles: path.join(dataDirectory, 'career-profiles.json'),
  buildJourneys: path.join(dataDirectory, 'build-journeys.json'),
  feedback: path.join(dataDirectory, 'feedback.json')
};

const defaultCommunities = [
  'Software Developer',
  'DevOps / SRE',
  'Data Analyst',
  'Data Scientist',
  'QA Engineer',
  'Product Manager',
  'UI/UX Designer',
  'Security Engineer',
  'Mobile Developer',
  'Cloud Engineer'
];
const sessions = new Map();

function createError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function initializeStorage() {
  fs.mkdirSync(dataDirectory, { recursive: true });
  const defaults = {
    users: {},
    communities: defaultCommunities,
    messages: {},
    conversations: {},
    tasks: {},
    careerProfiles: {},
    buildJourneys: {},
    feedback: []
  };
  Object.keys(files).forEach((key) => {
    if (!fs.existsSync(files[key])) {
      fs.writeFileSync(files[key], JSON.stringify(defaults[key], null, 2));
    }
  });
}

async function healthCheck() {
  return 'json';
}

async function close() {}

function readData(key) {
  return JSON.parse(fs.readFileSync(files[key], 'utf8'));
}

function writeData(key, value) {
  fs.writeFileSync(files[key], JSON.stringify(value, null, 2));
}

function conversationKey(firstId, secondId) {
  return [firstId, secondId].sort().join(':');
}

function areFriends(users, firstId, secondId) {
  return Boolean(users[firstId] && users[secondId]
    && (users[firstId].friends || []).includes(secondId)
    && (users[secondId].friends || []).includes(firstId));
}

function userProfile(userId, user) {
  return { id: userId, profile: user.profile || { displayName: '', bio: '' } };
}

async function userExists(userId) {
  return Object.keys(readData('users')).some((id) => id.toLowerCase() === userId.toLowerCase());
}

async function createUser(userId, user) {
  const users = readData('users');
  if (Object.keys(users).some((id) => id.toLowerCase() === userId.toLowerCase())) {
    throw createError(409, 'That ID is already taken. Choose another or generate one.');
  }
  users[userId] = user;
  writeData('users', users);
}

async function getAuthUser(userId) {
  return readData('users')[userId] || null;
}

async function getProfile(userId) {
  const user = readData('users')[userId];
  if (!user) return null;
  return {
    id: userId,
    profile: user.profile || { displayName: '', bio: '' },
    friends: user.friends || [],
    requests: user.requests || []
  };
}

async function getPublicProfile(userId) {
  const user = readData('users')[userId];
  return user ? userProfile(userId, user) : null;
}

async function updateProfile(userId, profile) {
  const users = readData('users');
  const user = users[userId];
  if (!user) return null;
  user.profile = profile;
  writeData('users', users);
  return user.profile;
}

async function sendFriendRequest(fromId, toId) {
  const users = readData('users');
  const sender = users[fromId];
  const recipient = users[toId];
  if (!sender || !recipient) throw createError(404, 'No account exists with that ID.');
  sender.friends = sender.friends || [];
  sender.requests = sender.requests || [];
  recipient.friends = recipient.friends || [];
  recipient.requests = recipient.requests || [];
  if (areFriends(users, fromId, toId)) throw createError(409, 'You are already friends.');
  if (recipient.requests.includes(fromId)) throw createError(409, 'Your request is already pending.');
  if (sender.requests.includes(toId)) {
    throw createError(409, 'This person has already sent you a request. Accept it instead.');
  }
  recipient.requests.push(fromId);
  writeData('users', users);
  return { from: fromId, to: toId };
}

async function respondToFriendRequest(userId, fromId, accept) {
  const users = readData('users');
  const user = users[userId];
  if (!user || !(user.requests || []).includes(fromId)) {
    throw createError(404, 'That friend request is no longer available.');
  }
  user.requests = user.requests.filter((id) => id !== fromId);
  if (accept) {
    user.friends = user.friends || [];
    users[fromId].friends = users[fromId].friends || [];
    if (!user.friends.includes(fromId)) user.friends.push(fromId);
    if (!users[fromId].friends.includes(userId)) users[fromId].friends.push(userId);
  }
  writeData('users', users);
  return { from: fromId, to: userId, accept };
}

async function areUserFriends(firstId, secondId) {
  return areFriends(readData('users'), firstId, secondId);
}

async function listCommunities() {
  return readData('communities');
}

async function createCommunity(name) {
  const communities = readData('communities');
  if (communities.some((community) => community.toLowerCase() === name.toLowerCase())) {
    throw createError(409, 'That community already exists.');
  }
  communities.push(name);
  writeData('communities', communities);
}

async function communityExists(name) {
  return readData('communities').includes(name);
}

async function getCommunityHistory(community, limit = 200) {
  return (readData('messages')[community] || []).slice(-limit);
}

async function saveCommunityMessage(community, message) {
  const messages = readData('messages');
  messages[community] = messages[community] || [];
  messages[community].push(message);
  if (messages[community].length > 200) messages[community].shift();
  writeData('messages', messages);
}

async function getDirectHistory(firstId, secondId, limit = 500) {
  return (readData('conversations')[conversationKey(firstId, secondId)] || []).slice(-limit);
}

async function saveDirectMessage(firstId, secondId, message) {
  const conversations = readData('conversations');
  const key = conversationKey(firstId, secondId);
  conversations[key] = conversations[key] || [];
  conversations[key].push(message);
  if (conversations[key].length > 500) conversations[key].shift();
  writeData('conversations', conversations);
}

async function listCommunityTasks(community) {
  return (readData('tasks')[community] || [])
    .slice()
    .sort((first, second) => second.updatedAt - first.updatedAt);
}

async function createCommunityTask(task) {
  const tasks = readData('tasks');
  tasks[task.community] = tasks[task.community] || [];
  tasks[task.community].push(task);
  writeData('tasks', tasks);
  return task;
}

async function updateCommunityTaskStatus(community, taskId, status, updatedAt) {
  const tasks = readData('tasks');
  const task = (tasks[community] || []).find((item) => item.id === taskId);
  if (!task) throw createError(404, 'That task no longer exists.');
  task.status = status;
  task.updatedAt = updatedAt;
  writeData('tasks', tasks);
  return task;
}

async function listBuildJourneys(community) {
  return (readData('buildJourneys')[community] || [])
    .slice()
    .sort((first, second) => second.updatedAt - first.updatedAt);
}

async function getBuildJourney(community, journeyId) {
  return (readData('buildJourneys')[community] || [])
    .find((journey) => journey.id === journeyId) || null;
}

async function createBuildJourney(journey) {
  const users = readData('users');
  if (!users[journey.createdBy]) return null;
  const journeys = readData('buildJourneys');
  journeys[journey.community] = journeys[journey.community] || [];
  journeys[journey.community].push(journey);
  writeData('buildJourneys', journeys);
  return journey;
}

async function joinBuildJourney(community, journeyId, userId, joinedAt) {
  const users = readData('users');
  if (!users[userId]) return null;
  const journeys = readData('buildJourneys');
  const journey = (journeys[community] || []).find((item) => item.id === journeyId);
  if (!journey) return null;
  if (journey.status === 'completed') {
    throw createError(409, 'This build journey is complete and no longer accepting members.');
  }
  journey.members = journey.members || [];
  if (!journey.members.some((member) => member.id === userId)) {
    journey.members.push({ id: userId, joinedAt });
    journey.status = 'active';
    journey.updatedAt = joinedAt;
    writeData('buildJourneys', journeys);
  }
  return journey;
}

async function completeBuildJourneyMilestone(community, journeyId, milestoneId, userId, completedAt) {
  const journeys = readData('buildJourneys');
  const journey = (journeys[community] || []).find((item) => item.id === journeyId);
  if (!journey) return null;
  if (journey.status === 'completed'
      || !(journey.members || []).some((member) => member.id === userId)) return null;
  const milestone = journey.milestones.find((item) => item.id === milestoneId);
  if (!milestone) return null;
  if (!milestone.completedAt) {
    milestone.completedAt = completedAt;
    milestone.completedBy = userId;
    journey.updatedAt = completedAt;
    writeData('buildJourneys', journeys);
  }
  return journey;
}

async function addBuildJourneyUpdate(community, journeyId, update) {
  const journeys = readData('buildJourneys');
  const journey = (journeys[community] || []).find((item) => item.id === journeyId);
  if (!journey) return null;
  if (journey.status === 'completed'
      || !(journey.members || []).some((member) => member.id === update.author)) return null;
  journey.updates = journey.updates || [];
  journey.updates.push(update);
  if (journey.updates.length > 100) journey.updates.shift();
  journey.updatedAt = update.createdAt;
  writeData('buildJourneys', journeys);
  return journey;
}

async function completeBuildJourney(community, journeyId, userId, completedAt) {
  const journeys = readData('buildJourneys');
  const journey = (journeys[community] || []).find((item) => item.id === journeyId);
  if (!journey) return null;
  if (journey.createdBy !== userId) {
    throw createError(403, 'Only the journey creator can mark it complete.');
  }
  journey.status = 'completed';
  journey.updatedAt = completedAt;
  writeData('buildJourneys', journeys);
  return journey;
}

async function getCareerProfile(userId) {
  const users = readData('users');
  if (!users[userId]) return null;
  return readData('careerProfiles')[userId] || null;
}

async function saveCareerProfile(userId, profile) {
  const users = readData('users');
  if (!users[userId]) return null;
  const profiles = readData('careerProfiles');
  profiles[userId] = profile;
  writeData('careerProfiles', profiles);
  return profile;
}

async function createFeedback(feedback) {
  const entries = readData('feedback');
  entries.push(feedback);
  writeData('feedback', entries);
}

async function getAdminOverview(limit, offset) {
  const users = readData('users');
  const entries = readData('feedback');
  const feedback = entries
    .slice()
    .sort((first, second) => Number(second.createdAt) - Number(first.createdAt))
    .slice(offset, offset + limit)
    .map((entry) => Object.assign({}, entry, { status: entry.status || 'new' }));
  return {
    registeredCount: Object.keys(users).length,
    feedbackCount: entries.length,
    feedback
  };
}

async function updateFeedbackStatus(feedbackId, status) {
  const entries = readData('feedback');
  const feedback = entries.find((entry) => entry.id === feedbackId);
  if (!feedback) return null;
  feedback.status = status;
  writeData('feedback', entries);
  return feedback;
}

async function createSession(tokenHash, userId, expiresAt) {
  sessions.set(tokenHash, { userId, expiresAt: expiresAt.getTime() });
}

async function getSessionUserId(tokenHash) {
  const session = sessions.get(tokenHash);
  if (!session) return undefined;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(tokenHash);
    return undefined;
  }
  return session.userId;
}

async function deleteSession(tokenHash) {
  sessions.delete(tokenHash);
}

module.exports = {
  areUserFriends,
  communityExists,
  createCommunity,
  createSession,
  createUser,
  deleteSession,
  getAuthUser,
  getCareerProfile,
  getCommunityHistory,
  getDirectHistory,
  getProfile,
  getPublicProfile,
  getSessionUserId,
  healthCheck,
  initializeStorage,
  listCommunityTasks,
  listCommunities,
  listBuildJourneys,
  readData,
  respondToFriendRequest,
  saveCommunityMessage,
  saveDirectMessage,
  saveCareerProfile,
  getBuildJourney,
  joinBuildJourney,
  createCommunityTask,
  addBuildJourneyUpdate,
  completeBuildJourney,
  completeBuildJourneyMilestone,
  createBuildJourney,
  createFeedback,
  getAdminOverview,
  updateFeedbackStatus,
  sendFriendRequest,
  updateCommunityTaskStatus,
  updateProfile,
  userExists,
  close,
  writeData
};
