const fs = require('fs');
const path = require('path');
const storage = require('../storage/postgres');
const growthService = require('../services/growth');

const migrationId = 'import-local-json-v1';
const careerMigrationId = 'import-local-career-profiles-v1';
const journeyMigrationId = 'import-local-build-journeys-v1';
const projectRoot = path.join(__dirname, '..', '..');
const dataDirectory = path.join(projectRoot, 'data');
const backupDirectory = path.join(projectRoot, 'backups');
const sourceNames = ['users', 'communities', 'messages', 'conversations', 'tasks', 'career-profiles', 'build-journeys'];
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

function readSource() {
  const source = {};
  for (const name of sourceNames) {
    const file = path.join(dataDirectory, `${name}.json`);
    source[name] = ['tasks', 'career-profiles', 'build-journeys'].includes(name) && !fs.existsSync(file)
      ? {}
      : JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  if (!source.users || typeof source.users !== 'object' || Array.isArray(source.users)
      || !Array.isArray(source.communities)
      || !source.messages || typeof source.messages !== 'object' || Array.isArray(source.messages)
      || !source.conversations || typeof source.conversations !== 'object' || Array.isArray(source.conversations)
      || !source.tasks || typeof source.tasks !== 'object' || Array.isArray(source.tasks)
      || !source['career-profiles'] || typeof source['career-profiles'] !== 'object' || Array.isArray(source['career-profiles'])
      || !source['build-journeys'] || typeof source['build-journeys'] !== 'object' || Array.isArray(source['build-journeys'])) {
    throw new Error('Local JSON files have an unexpected shape. No data was imported.');
  }

  for (const [id, user] of Object.entries(source.users)) {
    if (!id || !user || typeof user.passwordHash !== 'string' || !Number.isFinite(Number(user.createdAt))) {
      throw new Error(`Local user "${id}" is invalid. No data was imported.`);
    }
    if (user.profile !== undefined && (!user.profile || typeof user.profile !== 'object' || Array.isArray(user.profile))) {
      throw new Error(`Local profile for "${id}" is invalid. No data was imported.`);
    }
    for (const field of ['friends', 'requests']) {
      if (user[field] !== undefined
          && (!Array.isArray(user[field]) || user[field].some((entry) => typeof entry !== 'string'))) {
        throw new Error(`Local ${field} list for "${id}" is invalid. No data was imported.`);
      }
    }

  }
  for (const name of source.communities) {
    if (typeof name !== 'string' || !name.trim()) {
      throw new Error('Local community list contains an invalid entry. No data was imported.');
    }
  }
  for (const collectionName of ['messages', 'conversations']) {
    for (const [key, messages] of Object.entries(source[collectionName])) {
      if (!Array.isArray(messages)) {
        throw new Error(`Local ${collectionName} collection "${key}" is invalid. No data was imported.`);
      }
      for (const message of messages) {
        if (!message || typeof message.from !== 'string' || typeof message.text !== 'string'
            || !Number.isFinite(Number(message.ts))) {
          throw new Error(`A message in local ${collectionName} collection "${key}" is invalid. No data was imported.`);
        }
      }
    }
  }
  for (const [community, tasks] of Object.entries(source.tasks)) {
    if (!Array.isArray(tasks)) {
      throw new Error(`Local tasks for community "${community}" are invalid. No data was imported.`);
    }
    for (const task of tasks) {
      if (!task || typeof task.id !== 'string' || typeof task.title !== 'string'
          || typeof task.description !== 'string'
          || !['todo', 'in_progress', 'done'].includes(task.status)
          || typeof task.createdBy !== 'string'
          || !Number.isFinite(Number(task.createdAt))
          || !Number.isFinite(Number(task.updatedAt))) {
        throw new Error(`A task in community "${community}" is invalid. No data was imported.`);
      }
    }
  }
  for (const [userId, profile] of Object.entries(source['career-profiles'])) {
    if (!source.users[userId]) {
      throw new Error(`Career profile owner "${userId}" does not exist. No data was imported.`);
    }
    try {
      growthService.normalizeCareerProfile(profile);
    } catch (error) {
      throw new Error(`Career profile for "${userId}" is invalid: ${error.message} No data was imported.`);
    }
  }
  return source;
}

function createSourceBackup() {
  fs.mkdirSync(backupDirectory, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destination = path.join(backupDirectory, `json-migration-${timestamp}`);
  fs.mkdirSync(destination);
  for (const name of sourceNames) {
    const sourcePath = path.join(dataDirectory, `${name}.json`);
    if (['tasks', 'career-profiles', 'build-journeys'].includes(name) && !fs.existsSync(sourcePath)) {
      fs.writeFileSync(path.join(destination, `${name}.json`), JSON.stringify({}, null, 2));
    } else {
      fs.copyFileSync(sourcePath, path.join(destination, `${name}.json`));
    }
  }
  return destination;
}

async function ensureTargetIsReady(client) {
  const counts = await client.query(`
    SELECT
      (SELECT count(*) FROM users) AS users,
      (SELECT count(*) FROM community_messages) AS community_messages,
      (SELECT count(*) FROM direct_messages) AS direct_messages,
      (SELECT count(*) FROM friendships) AS friendships,
      (SELECT count(*) FROM friend_requests) AS friend_requests,
      (SELECT count(*) FROM community_tasks) AS community_tasks,
      (SELECT count(*) FROM career_profiles) AS career_profiles,
      (SELECT count(*) FROM community_build_journeys) AS build_journeys
  `);
  const row = counts.rows[0];
  if (Object.values(row).some((count) => Number(count) !== 0)) {
    throw new Error('The PostgreSQL database already contains user data. Refusing to merge and risk overwriting it.');
  }
  const communities = await client.query('SELECT name FROM communities');
  const knownDefaults = new Set(defaultCommunities);
  if (communities.rows.some((community) => !knownDefaults.has(community.name))) {
    throw new Error('The PostgreSQL database has custom communities. Refusing to merge unrelated data.');
  }
}

async function importSource(client, source) {
  const userIds = new Set(Object.keys(source.users));
  for (const [id, user] of Object.entries(source.users)) {
    const profile = user.profile || {};
    await client.query(
      `INSERT INTO users (id, password_hash, created_at, display_name, bio)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        id,
        user.passwordHash,
        Number(user.createdAt),
        typeof profile.displayName === 'string' ? profile.displayName : '',
        typeof profile.bio === 'string' ? profile.bio : ''
      ]
    );
  }

  const importedFriendships = new Set();
  for (const [userId, user] of Object.entries(source.users)) {
    for (const friendId of user.friends || []) {
      if (!userIds.has(friendId)) throw new Error(`Friend "${friendId}" for "${userId}" does not exist.`);
      if (friendId === userId) throw new Error(`User "${userId}" is listed as their own friend.`);
      const pair = [userId, friendId].sort().join('\0');
      if (importedFriendships.has(pair)) continue;
      importedFriendships.add(pair);
      const createdAt = Date.now();
      await client.query(
        `INSERT INTO friendships (user_id, friend_id, created_at)
         VALUES ($1, $2, $3), ($2, $1, $3)`,
        [userId, friendId, createdAt]
      );
    }
  }

  for (const [toId, user] of Object.entries(source.users)) {
    for (const fromId of user.requests || []) {
      if (!userIds.has(fromId)) throw new Error(`Friend request sender "${fromId}" does not exist.`);
      if (fromId === toId) throw new Error(`User "${toId}" has a friend request from themselves.`);
      await client.query(
        `INSERT INTO friend_requests (from_id, to_id, created_at)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [fromId, toId, Date.now()]
      );
    }
  }

  const communityNames = [...new Set([
    ...source.communities,
    ...Object.keys(source.messages)
  ])];
  for (const name of communityNames) {
    await client.query(
      'INSERT INTO communities (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
      [name]
    );
  }

  const offset = 1000000000;
  await client.query('UPDATE communities SET sort_order = sort_order + $1', [offset]);
  for (let index = 0; index < communityNames.length; index += 1) {
    const updated = await client.query(
      'UPDATE communities SET sort_order = $1 WHERE name = $2',
      [index + 1, communityNames[index]]
    );
    if (updated.rowCount !== 1) {
      throw new Error(`Community "${communityNames[index]}" could not be imported without ambiguity.`);
    }
  }

  for (const [community, messages] of Object.entries(source.messages)) {
    for (const message of messages) {
      if (!userIds.has(message.from)) {
        throw new Error(`Community message sender "${message.from}" does not exist.`);
      }
      await client.query(
        `INSERT INTO community_messages (community_name, sender_id, body, created_at)
         VALUES ($1, $2, $3, $4)`,
        [community, message.from, message.text, Number(message.ts)]
      );
    }
  }

  for (const [conversation, messages] of Object.entries(source.conversations)) {
    const participants = conversation.split(':');
    if (participants.length !== 2 || !userIds.has(participants[0]) || !userIds.has(participants[1])) {
      throw new Error(`Direct conversation key "${conversation}" cannot be safely mapped to two existing users.`);
    }
    for (const message of messages) {
      if (!userIds.has(message.from) || !participants.includes(message.from)) {
        throw new Error(`Direct message sender "${message.from}" does not match conversation "${conversation}".`);
      }
      const recipientId = participants.find((id) => id !== message.from);
      await client.query(
        `INSERT INTO direct_messages (sender_id, recipient_id, body, created_at)
         VALUES ($1, $2, $3, $4)`,
        [message.from, recipientId, message.text, Number(message.ts)]
      );
    }
  }

  for (const [community, tasks] of Object.entries(source.tasks)) {
    if (!communityNames.includes(community)) {
      throw new Error(`Task board community "${community}" is not present in the community list.`);
    }
    for (const task of tasks) {
      if (!userIds.has(task.createdBy)) {
        throw new Error(`Task creator "${task.createdBy}" does not exist.`);
      }
      if (task.dueDate && (typeof task.dueDate !== 'string'
          || !/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)
          || !Number.isFinite(Date.parse(`${task.dueDate}T00:00:00Z`))
          || new Date(`${task.dueDate}T00:00:00Z`).toISOString().slice(0, 10) !== task.dueDate)) {
        throw new Error(`Task "${task.id}" has an invalid due date.`);
      }
      await client.query(
        `INSERT INTO community_tasks
           (id, community_name, title, description, status, due_date, created_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          task.id,
          community,
          task.title,
          task.description,
          task.status,
          task.dueDate || null,
          task.createdBy,
          Number(task.createdAt),
          Number(task.updatedAt)
        ]
      );
    }
  }

  await importCareerProfiles(client, source['career-profiles']);
  await importBuildJourneys(client, source['build-journeys'], userIds, communityNames);
}

async function importCareerProfiles(client, profiles) {
  for (const [userId, profile] of Object.entries(profiles)) {
    const user = await client.query('SELECT 1 FROM users WHERE id = $1', [userId]);
    if (!user.rowCount) throw new Error(`Career profile owner "${userId}" does not exist.`);
    const existing = await client.query('SELECT 1 FROM career_profiles WHERE user_id = $1', [userId]);
    if (existing.rowCount) {
      throw new Error(`A career profile for "${userId}" already exists in PostgreSQL. Refusing to overwrite it.`);
    }
    await client.query(
      'INSERT INTO career_profiles (user_id, profile, updated_at) VALUES ($1, $2::JSONB, $3)',
      [userId, JSON.stringify(growthService.normalizeCareerProfile(profile)), Date.now()]
    );
  }
}

async function importBuildJourneys(client, communities, userIds, communityNames) {
  const statuses = new Set(['recruiting', 'active', 'completed']);
  const updateKinds = new Set(['design', 'experiment', 'decision', 'reflection']);
  for (const [community, journeys] of Object.entries(communities)) {
    if (!communityNames.includes(community)) {
      throw new Error(`Build journeys refer to unknown community "${community}".`);
    }
    if (!Array.isArray(journeys)) {
      throw new Error(`Build journeys for "${community}" must be an array.`);
    }
    for (const journey of journeys) {
      if (!journey || journey.community !== community || typeof journey.id !== 'string'
          || typeof journey.title !== 'string' || typeof journey.problem !== 'string'
          || typeof journey.deliverables !== 'string' || !Array.isArray(journey.skills)
          || !journey.skills.every((entry) => typeof entry === 'string')
          || !Array.isArray(journey.tools) || !journey.tools.every((entry) => typeof entry === 'string')
          || !Number.isInteger(journey.durationWeeks) || journey.durationWeeks < 1 || journey.durationWeeks > 12
          || !statuses.has(journey.status) || !userIds.has(journey.createdBy)
          || !Number.isFinite(Number(journey.createdAt)) || !Number.isFinite(Number(journey.updatedAt))
          || !Array.isArray(journey.members) || !journey.members.some((member) => member && member.id === journey.createdBy)
          || !Array.isArray(journey.milestones) || journey.milestones.length < 2 || journey.milestones.length > 8
          || !Array.isArray(journey.updates)) {
        throw new Error(`Build journey "${journey && journey.id}" in "${community}" is invalid.`);
      }
      for (const member of journey.members) {
        if (!member || !userIds.has(member.id) || !Number.isFinite(Number(member.joinedAt))) {
          throw new Error(`Build journey "${journey.id}" has an invalid team member.`);
        }
      }
      for (const milestone of journey.milestones) {
        if (!milestone || typeof milestone.id !== 'string' || typeof milestone.title !== 'string'
            || !milestone.title.trim()
            || (milestone.completedAt !== null && !Number.isFinite(Number(milestone.completedAt)))
            || (milestone.completedBy !== null && !userIds.has(milestone.completedBy))) {
          throw new Error(`Build journey "${journey.id}" has an invalid milestone.`);
        }
      }
      for (const update of journey.updates) {
        if (!update || typeof update.id !== 'string' || !userIds.has(update.author)
            || !journey.members.some((member) => member.id === update.author)
            || !updateKinds.has(update.kind) || typeof update.message !== 'string'
            || !update.message.trim() || !Number.isFinite(Number(update.createdAt))) {
          throw new Error(`Build journey "${journey.id}" has an invalid progress note.`);
        }
      }

      await client.query(
        `INSERT INTO community_build_journeys
           (id, community_name, title, problem, deliverables, skills, tools, duration_weeks,
            status, created_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6::JSONB, $7::JSONB, $8, $9, $10, $11, $12)`,
        [
          journey.id, community, journey.title, journey.problem, journey.deliverables,
          JSON.stringify(journey.skills), JSON.stringify(journey.tools), journey.durationWeeks,
          journey.status, journey.createdBy, Number(journey.createdAt), Number(journey.updatedAt)
        ]
      );
      for (const member of journey.members) {
        await client.query(
          'INSERT INTO build_journey_members (journey_id, user_id, joined_at) VALUES ($1, $2, $3)',
          [journey.id, member.id, Number(member.joinedAt)]
        );
      }
      for (const [position, milestone] of journey.milestones.entries()) {
        await client.query(
          `INSERT INTO build_journey_milestones
             (id, journey_id, title, position, completed_at, completed_by)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            milestone.id, journey.id, milestone.title, position,
            milestone.completedAt === null ? null : Number(milestone.completedAt),
            milestone.completedBy
          ]
        );
      }
      for (const update of journey.updates) {
        await client.query(
          `INSERT INTO build_journey_updates (id, journey_id, user_id, kind, body, created_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [update.id, journey.id, update.author, update.kind, update.message, Number(update.createdAt)]
        );
      }
    }
  }
}

async function migrate() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Set DATABASE_URL before importing local JSON data.');
  }
  const source = readSource();
  await storage.initializeStorage();

  const previous = await storage.pool.query(
    'SELECT 1 FROM app_migrations WHERE migration_id = $1',
    [migrationId]
  );
  if (previous.rowCount) {
    const source = readSource();
    const client = await storage.pool.connect();
    let backupPath;
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['import-local-supplemental-v1']);
      const completed = await client.query(
        'SELECT migration_id FROM app_migrations WHERE migration_id = ANY($1::TEXT[])',
        [[careerMigrationId, journeyMigrationId]]
      );
      const completedIds = new Set(completed.rows.map((row) => row.migration_id));
      const importCareer = !completedIds.has(careerMigrationId);
      const importJourneys = !completedIds.has(journeyMigrationId);
      if (!importCareer && !importJourneys) {
        await client.query('COMMIT');
        console.log('The local JSON imports were already completed; no data was changed.');
        return;
      }
      backupPath = createSourceBackup();
      if (importCareer) {
        await importCareerProfiles(client, source['career-profiles']);
        await client.query('INSERT INTO app_migrations (migration_id) VALUES ($1)', [careerMigrationId]);
      }
      if (importJourneys) {
        await importBuildJourneys(
          client,
          source['build-journeys'],
          new Set(Object.keys(source.users)),
          [...new Set([...source.communities, ...Object.keys(source.messages)])]
        );
        await client.query('INSERT INTO app_migrations (migration_id) VALUES ($1)', [journeyMigrationId]);
      }
      await client.query('COMMIT');
      console.log(`Imported supplemental local JSON data. An untouched source backup is at ${backupPath}`);
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Failed to roll back supplemental JSON imports:', rollbackError);
      }
      if (backupPath) console.error(`The source JSON files remain unchanged; backup copy: ${backupPath}`);
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  const client = await storage.pool.connect();
  let backupPath;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [migrationId]);
    const completed = await client.query(
      'SELECT 1 FROM app_migrations WHERE migration_id = $1',
      [migrationId]
    );
    if (completed.rowCount) {
      await client.query('COMMIT');
      console.log('The local JSON import was already completed; no data was changed.');
      return;
    }
    await ensureTargetIsReady(client);
    backupPath = createSourceBackup();
    await importSource(client, source);
    await client.query('INSERT INTO app_migrations (migration_id) VALUES ($1)', [migrationId]);
    await client.query('INSERT INTO app_migrations (migration_id) VALUES ($1)', [careerMigrationId]);
    await client.query('INSERT INTO app_migrations (migration_id) VALUES ($1)', [journeyMigrationId]);
    await client.query('COMMIT');
    console.log(`Imported local JSON data. An untouched source backup is at ${backupPath}`);
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Failed to roll back the JSON import:', rollbackError);
    }
    if (backupPath) console.error(`The source JSON files remain unchanged; backup copy: ${backupPath}`);
    throw error;
  } finally {
    client.release();
  }
}

migrate()
  .catch((error) => {
    console.error('JSON-to-PostgreSQL migration failed:', error);
    process.exitCode = 1;
  })
  .finally(() => storage.close().catch((error) => {
    console.error('Failed to close PostgreSQL pool:', error);
    process.exitCode = 1;
  }));
