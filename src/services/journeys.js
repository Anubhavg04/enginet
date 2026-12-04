const crypto = require('crypto');
const storage = require('../config/storage');
const createError = require('./errors');

const updateKinds = new Set(['design', 'experiment', 'decision', 'reflection']);

function requiredText(value, label, maxLength) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (!result) throw createError(400, `${label} is required.`);
  if (result.length > maxLength) {
    throw createError(400, `${label} must be ${maxLength} characters or fewer.`);
  }
  return result;
}

function optionalTextList(value, label, maximumItems, maximumLength) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maximumItems) {
    throw createError(400, `Add no more than ${maximumItems} ${label.toLowerCase()}.`);
  }
  const entries = value.map((entry) => requiredText(entry, label, maximumLength));
  if (new Set(entries.map((entry) => entry.toLocaleLowerCase())).size !== entries.length) {
    throw createError(400, `${label} cannot contain duplicates.`);
  }
  return entries;
}

async function findJourney(community, journeyId) {
  if (!await storage.communityExists(community)) throw createError(404, 'Community not found.');
  const journey = await storage.getBuildJourney(community, journeyId);
  if (!journey) throw createError(404, 'Build journey not found.');
  return journey;
}

function requireMember(journey, userId) {
  if (!journey.members.some((member) => member.id === userId)) {
    throw createError(403, 'Join this build journey before contributing.');
  }
  if (journey.status === 'completed') {
    throw createError(409, 'This build journey is complete and no longer accepting updates.');
  }
}

async function listBuildJourneys(community) {
  if (!await storage.communityExists(community)) throw createError(404, 'Community not found.');
  return storage.listBuildJourneys(community);
}

async function createBuildJourney(community, createdBy, input = {}) {
  if (!await storage.communityExists(community)) throw createError(404, 'Community not found.');
  const durationWeeks = input.durationWeeks === undefined ? 2 : Number(input.durationWeeks);
  if (!Number.isInteger(durationWeeks) || durationWeeks < 1 || durationWeeks > 12) {
    throw createError(400, 'Choose a project duration from 1 to 12 weeks.');
  }
  if (!Array.isArray(input.milestones) || input.milestones.length < 2 || input.milestones.length > 8) {
    throw createError(400, 'Add between 2 and 8 project milestones.');
  }
  const milestones = input.milestones.map((title) => ({
    id: crypto.randomUUID(),
    title: requiredText(title, 'Milestone title', 80),
    completedAt: null,
    completedBy: null
  }));
  const now = Date.now();
  return storage.createBuildJourney({
    id: crypto.randomUUID(),
    community,
    title: requiredText(input.title, 'Project title', 80),
    problem: requiredText(input.problem, 'Problem statement', 800),
    deliverables: requiredText(input.deliverables, 'Definition of done', 600),
    skills: optionalTextList(input.skills, 'Skill', 8, 40),
    tools: optionalTextList(input.tools, 'Tool', 10, 40),
    durationWeeks,
    status: 'recruiting',
    createdBy,
    createdAt: now,
    updatedAt: now,
    members: [{ id: createdBy, joinedAt: now }],
    milestones,
    updates: []
  });
}

async function joinBuildJourney(community, journeyId, userId) {
  const journey = await findJourney(community, journeyId);
  if (journey.status === 'completed') {
    throw createError(409, 'This build journey is complete and no longer accepting members.');
  }
  return storage.joinBuildJourney(community, journeyId, userId, Date.now());
}

async function completeMilestone(community, journeyId, milestoneId, userId) {
  const journey = await findJourney(community, journeyId);
  requireMember(journey, userId);
  if (!journey.milestones.some((milestone) => milestone.id === milestoneId)) {
    throw createError(404, 'Milestone not found.');
  }
  const updated = await storage.completeBuildJourneyMilestone(
    community,
    journeyId,
    milestoneId,
    userId,
    Date.now()
  );
  if (!updated) throw createError(404, 'Milestone not found.');
  return updated;
}

async function addUpdate(community, journeyId, userId, input = {}) {
  const journey = await findJourney(community, journeyId);
  requireMember(journey, userId);
  if (!updateKinds.has(input.kind)) {
    throw createError(400, 'Choose design, experiment, decision, or reflection for your update.');
  }
  const update = {
    id: crypto.randomUUID(),
    author: userId,
    kind: input.kind,
    message: requiredText(input.message, 'Progress note', 1000),
    createdAt: Date.now()
  };
  const updated = await storage.addBuildJourneyUpdate(community, journeyId, update);
  if (!updated) throw createError(404, 'Build journey not found.');
  return updated;
}

async function completeBuildJourney(community, journeyId, userId) {
  const journey = await findJourney(community, journeyId);
  if (journey.createdBy !== userId) {
    throw createError(403, 'Only the journey creator can mark it complete.');
  }
  if (journey.status === 'completed') return journey;
  if (journey.milestones.some((milestone) => !milestone.completedAt)) {
    throw createError(409, 'Complete every milestone before closing this build journey.');
  }
  return storage.completeBuildJourney(community, journeyId, userId, Date.now());
}

module.exports = {
  addUpdate,
  completeBuildJourney,
  completeMilestone,
  createBuildJourney,
  joinBuildJourney,
  listBuildJourneys
};
