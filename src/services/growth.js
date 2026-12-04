const crypto = require('crypto');
const storage = require('../config/storage');
const createError = require('./errors');

const skillLevels = new Set(['learning', 'practicing', 'confident']);
const emptyCareerProfile = () => ({
  targetRole: '',
  headline: '',
  about: '',
  education: '',
  skills: [],
  projects: []
});

function text(value, field, maxLength, { optional = true } = {}) {
  if (typeof value !== 'string') throw createError(400, `${field} must be text.`);
  const normalized = value.trim();
  if (!optional && !normalized) throw createError(400, `${field} is required.`);
  if (normalized.length > maxLength) {
    throw createError(400, `${field} must be ${maxLength} characters or fewer.`);
  }
  return normalized;
}

function normalizeCareerProfile(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw createError(400, 'Career profile must be an object.');
  }
  const skills = input.skills === undefined ? [] : input.skills;
  const projects = input.projects === undefined ? [] : input.projects;
  if (!Array.isArray(skills) || skills.length > 30) {
    throw createError(400, 'Add no more than 30 skills.');
  }
  if (!Array.isArray(projects) || projects.length > 12) {
    throw createError(400, 'Add no more than 12 portfolio projects.');
  }

  const normalizedSkills = skills.map((skill) => {
    if (!skill || typeof skill !== 'object' || Array.isArray(skill)) {
      throw createError(400, 'Each skill must include a name and a progress level.');
    }
    const name = text(skill.name, 'Skill name', 40, { optional: false });
    if (!skillLevels.has(skill.level)) {
      throw createError(400, `Choose a valid progress level for ${name}.`);
    }
    return { id: typeof skill.id === 'string' && skill.id.length <= 80 ? skill.id : crypto.randomUUID(), name, level: skill.level };
  });
  if (new Set(normalizedSkills.map((skill) => skill.name.toLocaleLowerCase())).size !== normalizedSkills.length) {
    throw createError(400, 'Each skill can only be listed once.');
  }

  const normalizedProjects = projects.map((project) => {
    if (!project || typeof project !== 'object' || Array.isArray(project)) {
      throw createError(400, 'Each project must include a title and details.');
    }
    const title = text(project.title, 'Project title', 80, { optional: false });
    const description = text(project.description, 'Project description', 600);
    const link = text(project.link, 'Project link', 300);
    if (link) {
      let parsed;
      try {
        parsed = new URL(link);
      } catch {
        throw createError(400, `Enter a complete web address for ${title}.`);
      }
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
        throw createError(400, `Project links for ${title} must use http or https.`);
      }
    }
    if (!Array.isArray(project.technologies) || project.technologies.length > 10) {
      throw createError(400, `Add no more than 10 technologies to ${title}.`);
    }
    const technologies = project.technologies.map((technology) => (
      text(technology, 'Technology', 32, { optional: false })
    ));
    return {
      id: typeof project.id === 'string' && project.id.length <= 80 ? project.id : crypto.randomUUID(),
      title,
      description,
      technologies,
      link
    };
  });

  return {
    targetRole: text(input.targetRole, 'Target role', 80),
    headline: text(input.headline, 'Professional headline', 120),
    about: text(input.about, 'About', 600),
    education: text(input.education, 'Education', 160),
    skills: normalizedSkills,
    projects: normalizedProjects
  };
}

async function getCareerProfile(userId) {
  const profile = await storage.getCareerProfile(userId);
  if (profile === null && !await storage.userExists(userId)) {
    throw createError(404, 'Account not found.');
  }
  return profile || emptyCareerProfile();
}

async function saveCareerProfile(userId, input) {
  const profile = normalizeCareerProfile(input);
  const saved = await storage.saveCareerProfile(userId, profile);
  if (!saved) throw createError(404, 'Account not found.');
  return saved;
}

module.exports = {
  emptyCareerProfile,
  getCareerProfile,
  normalizeCareerProfile,
  saveCareerProfile
};
