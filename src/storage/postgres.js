const { Pool } = require('pg');
const createError = require('../services/errors');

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

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number.parseInt(process.env.PG_POOL_MAX, 10) || 10,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

function normalizeMessage(row) {
  return { from: row.sender_id, text: row.body, ts: Number(row.created_at) };
}

function createUniqueError(error, message) {
  if (error.code !== '23505') return error;
  return createError(409, message);
}

async function withTransaction(action) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function initializeStorage() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT ''
    );
    CREATE UNIQUE INDEX IF NOT EXISTS users_id_ci_idx ON users (lower(id));
    CREATE TABLE IF NOT EXISTS communities (
      sort_order BIGSERIAL UNIQUE,
      name TEXT PRIMARY KEY,
      created_at BIGINT NOT NULL DEFAULT (extract(epoch from now()) * 1000)::BIGINT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS communities_name_ci_idx ON communities (lower(name));
    CREATE TABLE IF NOT EXISTS community_tasks (
      id TEXT PRIMARY KEY,
      community_name TEXT NOT NULL REFERENCES communities(name) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('todo', 'in_progress', 'done')),
      due_date DATE,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS community_tasks_board_idx
      ON community_tasks (community_name, updated_at DESC);
    CREATE TABLE IF NOT EXISTS community_build_journeys (
      id TEXT PRIMARY KEY,
      community_name TEXT NOT NULL REFERENCES communities(name) ON DELETE CASCADE,
      title TEXT NOT NULL,
      problem TEXT NOT NULL,
      deliverables TEXT NOT NULL,
      skills JSONB NOT NULL,
      tools JSONB NOT NULL,
      duration_weeks INTEGER NOT NULL CHECK (duration_weeks BETWEEN 1 AND 12),
      status TEXT NOT NULL CHECK (status IN ('recruiting', 'active', 'completed')),
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS community_build_journeys_recent_idx
      ON community_build_journeys (community_name, updated_at DESC);
    CREATE TABLE IF NOT EXISTS build_journey_members (
      journey_id TEXT NOT NULL REFERENCES community_build_journeys(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at BIGINT NOT NULL,
      PRIMARY KEY (journey_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS build_journey_milestones (
      id TEXT PRIMARY KEY,
      journey_id TEXT NOT NULL REFERENCES community_build_journeys(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      position INTEGER NOT NULL,
      completed_at BIGINT,
      completed_by TEXT REFERENCES users(id),
      UNIQUE (journey_id, position)
    );
    CREATE TABLE IF NOT EXISTS build_journey_updates (
      id TEXT PRIMARY KEY,
      journey_id TEXT NOT NULL REFERENCES community_build_journeys(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL CHECK (kind IN ('design', 'experiment', 'decision', 'reflection')),
      body TEXT NOT NULL,
      created_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS build_journey_updates_recent_idx
      ON build_journey_updates (journey_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS career_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      profile JSONB NOT NULL,
      updated_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS friendships (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, friend_id),
      CHECK (user_id <> friend_id)
    );
    CREATE TABLE IF NOT EXISTS friend_requests (
      from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (from_id, to_id),
      CHECK (from_id <> to_id)
    );
    CREATE TABLE IF NOT EXISTS community_messages (
      id BIGSERIAL PRIMARY KEY,
      community_name TEXT NOT NULL REFERENCES communities(name) ON DELETE CASCADE,
      sender_id TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS community_messages_recent_idx
      ON community_messages (community_name, id DESC);
    CREATE TABLE IF NOT EXISTS direct_messages (
      id BIGSERIAL PRIMARY KEY,
      sender_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      CHECK (sender_id <> recipient_id)
    );
    CREATE INDEX IF NOT EXISTS direct_messages_conversation_idx
      ON direct_messages (sender_id, recipient_id, id DESC);
    CREATE INDEX IF NOT EXISTS direct_messages_recipient_idx
      ON direct_messages (recipient_id, sender_id, id DESC);
    CREATE TABLE IF NOT EXISTS app_sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS app_sessions_expiry_idx ON app_sessions (expires_at);
    CREATE TABLE IF NOT EXISTS feedback_reports (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK (type IN ('bug', 'idea', 'other')),
      summary TEXT NOT NULL,
      details TEXT NOT NULL,
      current_view TEXT NOT NULL DEFAULT '',
      viewport TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved')),
      created_at BIGINT NOT NULL
    );
    ALTER TABLE feedback_reports
      ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'new';
    CREATE INDEX IF NOT EXISTS feedback_reports_recent_idx
      ON feedback_reports (created_at DESC);
    CREATE TABLE IF NOT EXISTS app_migrations (
      migration_id TEXT PRIMARY KEY,
      completed_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  for (const name of defaultCommunities) {
    await pool.query(
      'INSERT INTO communities (name) VALUES ($1) ON CONFLICT DO NOTHING',
      [name]
    );
  }
}

async function userExists(userId) {
  const result = await pool.query('SELECT 1 FROM users WHERE lower(id) = lower($1)', [userId]);
  return result.rowCount > 0;
}

async function createUser(userId, user) {
  try {
    await pool.query(
      'INSERT INTO users (id, password_hash, created_at, display_name, bio) VALUES ($1, $2, $3, $4, $5)',
      [userId, user.passwordHash, user.createdAt, user.profile.displayName, user.profile.bio]
    );
  } catch (error) {
    throw createUniqueError(error, 'That ID is already taken. Choose another or generate one.');
  }
}

async function getAuthUser(userId) {
  const result = await pool.query(
    'SELECT id, password_hash, created_at, display_name, bio FROM users WHERE lower(id) = lower($1)',
    [userId]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    passwordHash: row.password_hash,
    createdAt: Number(row.created_at),
    profile: { displayName: row.display_name, bio: row.bio }
  };
}

async function getProfile(userId) {
  const result = await pool.query(
    `SELECT id, display_name, bio,
      COALESCE((SELECT json_agg(friend_id ORDER BY friend_id) FROM friendships WHERE user_id = users.id), '[]'::json) AS friends,
      COALESCE((SELECT json_agg(from_id ORDER BY created_at) FROM friend_requests WHERE to_id = users.id), '[]'::json) AS requests
     FROM users WHERE id = $1`,
    [userId]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    profile: { displayName: row.display_name, bio: row.bio },
    friends: row.friends,
    requests: row.requests
  };
}

async function getPublicProfile(userId) {
  const result = await pool.query(
    'SELECT id, display_name, bio FROM users WHERE id = $1',
    [userId]
  );
  const row = result.rows[0];
  return row ? { id: row.id, profile: { displayName: row.display_name, bio: row.bio } } : null;
}

async function updateProfile(userId, profile) {
  const result = await pool.query(
    'UPDATE users SET display_name = $2, bio = $3 WHERE id = $1 RETURNING display_name, bio',
    [userId, profile.displayName, profile.bio]
  );
  const row = result.rows[0];
  return row ? { displayName: row.display_name, bio: row.bio } : null;
}

async function sendFriendRequest(fromId, toId) {
  return withTransaction(async (client) => {
    const [first, second] = [fromId, toId].sort();
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
      [first, second]
    );
    const users = await client.query('SELECT id FROM users WHERE id = $1 OR id = $2', [fromId, toId]);
    if (!users.rows.some((user) => user.id === fromId)) throw createError(404, 'Your account was not found.');
    if (!users.rows.some((user) => user.id === toId)) throw createError(404, 'No account exists with that ID.');

    const friendship = await client.query(
      'SELECT 1 FROM friendships WHERE user_id = $1 AND friend_id = $2',
      [fromId, toId]
    );
    if (friendship.rowCount) throw createError(409, 'You are already friends.');

    const existing = await client.query(
      'SELECT from_id FROM friend_requests WHERE (from_id = $1 AND to_id = $2) OR (from_id = $2 AND to_id = $1)',
      [fromId, toId]
    );
    if (existing.rows.some((row) => row.from_id === fromId)) {
      throw createError(409, 'Your request is already pending.');
    }
    if (existing.rows.some((row) => row.from_id === toId)) {
      throw createError(409, 'This person has already sent you a request. Accept it instead.');
    }

    await client.query(
      'INSERT INTO friend_requests (from_id, to_id, created_at) VALUES ($1, $2, $3)',
      [fromId, toId, Date.now()]
    );
    return { from: fromId, to: toId };
  }).catch((error) => {
    throw createUniqueError(error, 'A friend request is already pending.');
  });
}

async function respondToFriendRequest(userId, fromId, accept) {
  return withTransaction(async (client) => {
    const [first, second] = [userId, fromId].sort();
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
      [first, second]
    );
    const result = await client.query(
      'DELETE FROM friend_requests WHERE from_id = $1 AND to_id = $2 RETURNING from_id',
      [fromId, userId]
    );
    if (!result.rowCount) throw createError(404, 'That friend request is no longer available.');
    if (accept) {
      const createdAt = Date.now();
      await client.query(
        'INSERT INTO friendships (user_id, friend_id, created_at) VALUES ($1, $2, $3), ($2, $1, $3) ON CONFLICT DO NOTHING',
        [userId, fromId, createdAt]
      );
    }
    return { from: fromId, to: userId, accept };
  });
}

async function areUserFriends(firstId, secondId) {
  const result = await pool.query(
    'SELECT 1 FROM friendships WHERE user_id = $1 AND friend_id = $2',
    [firstId, secondId]
  );
  return result.rowCount > 0;
}

async function listCommunities() {
  const result = await pool.query('SELECT name FROM communities ORDER BY sort_order');
  return result.rows.map((row) => row.name);
}

async function createCommunity(name) {
  try {
    await pool.query('INSERT INTO communities (name) VALUES ($1)', [name]);
  } catch (error) {
    throw createUniqueError(error, 'That community already exists.');
  }
}

async function communityExists(name) {
  const result = await pool.query('SELECT 1 FROM communities WHERE name = $1', [name]);
  return result.rowCount > 0;
}

async function getCommunityHistory(community, limit = 200) {
  const result = await pool.query(
    'SELECT sender_id, body, created_at FROM community_messages WHERE community_name = $1 ORDER BY id DESC LIMIT $2',
    [community, limit]
  );
  return result.rows.reverse().map(normalizeMessage);
}

async function saveCommunityMessage(community, message) {
  await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`community:${community}`]);
    await client.query(
      `INSERT INTO community_messages (community_name, sender_id, body, created_at)
       VALUES ($1, $2, $3, $4)`,
      [community, message.from, message.text, message.ts]
    );
    await client.query(
      `DELETE FROM community_messages
       WHERE community_name = $1
         AND id NOT IN (
           SELECT id FROM community_messages
           WHERE community_name = $1
           ORDER BY id DESC LIMIT 200
         )`,
      [community]
    );
  });
}

async function getDirectHistory(firstId, secondId, limit = 500) {
  const result = await pool.query(
    `SELECT sender_id, body, created_at FROM direct_messages
     WHERE (sender_id = $1 AND recipient_id = $2) OR (sender_id = $2 AND recipient_id = $1)
     ORDER BY id DESC LIMIT $3`,
    [firstId, secondId, limit]
  );
  return result.rows.reverse().map(normalizeMessage);
}

async function saveDirectMessage(firstId, secondId, message) {
  const [first, second] = [firstId, secondId].sort();
  await withTransaction(async (client) => {
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
      [first, second]
    );
    await client.query(
      `INSERT INTO direct_messages (sender_id, recipient_id, body, created_at)
       VALUES ($1, $2, $3, $4)`,
      [firstId, secondId, message.text, message.ts]
    );
    await client.query(
      `DELETE FROM direct_messages
       WHERE ((sender_id = $1 AND recipient_id = $2) OR (sender_id = $2 AND recipient_id = $1))
         AND id NOT IN (
           SELECT id FROM direct_messages
           WHERE (sender_id = $1 AND recipient_id = $2) OR (sender_id = $2 AND recipient_id = $1)
           ORDER BY id DESC LIMIT 500
         )`,
      [firstId, secondId]
    );
  });
}

function normalizeTask(row) {
  return {
    id: row.id,
    community: row.community_name,
    title: row.title,
    description: row.description,
    status: row.status,
    dueDate: row.due_date,
    createdBy: row.created_by,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  };
}

async function listCommunityTasks(community) {
  const result = await pool.query(
    `SELECT id, community_name, title, description, status, due_date::TEXT AS due_date,
            created_by, created_at, updated_at
     FROM community_tasks
     WHERE community_name = $1
     ORDER BY updated_at DESC, id`,
    [community]
  );
  return result.rows.map(normalizeTask);
}

async function createCommunityTask(task) {
  const result = await pool.query(
    `INSERT INTO community_tasks
       (id, community_name, title, description, status, due_date, created_by, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, community_name, title, description, status, due_date::TEXT AS due_date,
               created_by, created_at, updated_at`,
    [
      task.id,
      task.community,
      task.title,
      task.description,
      task.status,
      task.dueDate,
      task.createdBy,
      task.createdAt,
      task.updatedAt
    ]
  );
  return normalizeTask(result.rows[0]);
}

async function updateCommunityTaskStatus(community, taskId, status, updatedAt) {
  const result = await pool.query(
    `UPDATE community_tasks
     SET status = $3, updated_at = $4
     WHERE community_name = $1 AND id = $2
     RETURNING id, community_name, title, description, status, due_date::TEXT AS due_date,
               created_by, created_at, updated_at`,
    [community, taskId, status, updatedAt]
  );
  if (!result.rowCount) throw createError(404, 'That task no longer exists.');
  return normalizeTask(result.rows[0]);
}

function normalizeBuildJourney(row) {
  return {
    id: row.id,
    community: row.community_name,
    title: row.title,
    problem: row.problem,
    deliverables: row.deliverables,
    skills: row.skills,
    tools: row.tools,
    durationWeeks: row.duration_weeks,
    status: row.status,
    createdBy: row.created_by,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    members: row.members,
    milestones: row.milestones,
    updates: row.updates
  };
}

const buildJourneySelect = `
  SELECT journey.id, journey.community_name, journey.title, journey.problem,
         journey.deliverables, journey.skills, journey.tools, journey.duration_weeks,
         journey.status, journey.created_by, journey.created_at, journey.updated_at,
         COALESCE((
           SELECT json_agg(
             json_build_object('id', member.user_id, 'joinedAt', member.joined_at)
             ORDER BY member.joined_at
           )
           FROM build_journey_members AS member
           WHERE member.journey_id = journey.id
         ), '[]'::json) AS members,
         COALESCE((
           SELECT json_agg(
             json_build_object(
               'id', milestone.id, 'title', milestone.title,
               'completedAt', milestone.completed_at, 'completedBy', milestone.completed_by
             )
             ORDER BY milestone.position
           )
           FROM build_journey_milestones AS milestone
           WHERE milestone.journey_id = journey.id
         ), '[]'::json) AS milestones,
         COALESCE((
           SELECT json_agg(recent.item ORDER BY recent.created_at)
           FROM (
             SELECT json_build_object(
               'id', activity.id, 'author', activity.user_id, 'kind', activity.kind,
               'message', activity.body, 'createdAt', activity.created_at
             ) AS item, activity.created_at
             FROM build_journey_updates AS activity
             WHERE activity.journey_id = journey.id
             ORDER BY activity.created_at DESC
             LIMIT 50
           ) AS recent
         ), '[]'::json) AS updates
  FROM community_build_journeys AS journey
`;

async function queryBuildJourney(database, community, journeyId) {
  const result = await database.query(
    `${buildJourneySelect} WHERE journey.community_name = $1 AND journey.id = $2`,
    [community, journeyId]
  );
  return result.rows[0] ? normalizeBuildJourney(result.rows[0]) : null;
}

async function listBuildJourneys(community) {
  const result = await pool.query(
    `${buildJourneySelect} WHERE journey.community_name = $1 ORDER BY journey.updated_at DESC`,
    [community]
  );
  return result.rows.map(normalizeBuildJourney);
}

async function getBuildJourney(community, journeyId) {
  return queryBuildJourney(pool, community, journeyId);
}

async function createBuildJourney(journey) {
  return withTransaction(async (client) => {
    await client.query(
      `INSERT INTO community_build_journeys
         (id, community_name, title, problem, deliverables, skills, tools, duration_weeks,
          status, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::JSONB, $7::JSONB, $8, $9, $10, $11, $12)`,
      [
        journey.id, journey.community, journey.title, journey.problem, journey.deliverables,
        JSON.stringify(journey.skills), JSON.stringify(journey.tools), journey.durationWeeks,
        journey.status, journey.createdBy, journey.createdAt, journey.updatedAt
      ]
    );
    await client.query(
      'INSERT INTO build_journey_members (journey_id, user_id, joined_at) VALUES ($1, $2, $3)',
      [journey.id, journey.createdBy, journey.createdAt]
    );
    for (const [position, milestone] of journey.milestones.entries()) {
      await client.query(
        'INSERT INTO build_journey_milestones (id, journey_id, title, position) VALUES ($1, $2, $3, $4)',
        [milestone.id, journey.id, milestone.title, position]
      );
    }
    return queryBuildJourney(client, journey.community, journey.id);
  });
}

async function joinBuildJourney(community, journeyId, userId, joinedAt) {
  return withTransaction(async (client) => {
    const journey = await client.query(
      'SELECT status FROM community_build_journeys WHERE community_name = $1 AND id = $2 FOR UPDATE',
      [community, journeyId]
    );
    if (!journey.rowCount) return null;
    if (journey.rows[0].status === 'completed') {
      throw createError(409, 'This build journey is complete and no longer accepting members.');
    }
    await client.query(
      `INSERT INTO build_journey_members (journey_id, user_id, joined_at)
       VALUES ($1, $2, $3) ON CONFLICT (journey_id, user_id) DO NOTHING`,
      [journeyId, userId, joinedAt]
    );
    await client.query(
      `UPDATE community_build_journeys
       SET status = 'active', updated_at = $3
       WHERE community_name = $1 AND id = $2 AND status = 'recruiting'`,
      [community, journeyId, joinedAt]
    );
    return queryBuildJourney(client, community, journeyId);
  });
}

async function completeBuildJourneyMilestone(community, journeyId, milestoneId, userId, completedAt) {
  return withTransaction(async (client) => {
    const membership = await client.query(
      'SELECT 1 FROM build_journey_members WHERE journey_id = $1 AND user_id = $2',
      [journeyId, userId]
    );
    if (!membership.rowCount) throw createError(403, 'Join this build journey before updating it.');
    const updated = await client.query(
      `UPDATE build_journey_milestones AS milestone
       SET completed_at = $4, completed_by = $5
       FROM community_build_journeys AS journey
       WHERE milestone.journey_id = journey.id AND journey.community_name = $1
         AND journey.id = $2 AND milestone.id = $3 AND journey.status <> 'completed'
         AND milestone.completed_at IS NULL
       RETURNING milestone.id`,
      [community, journeyId, milestoneId, completedAt, userId]
    );
    if (!updated.rowCount) {
      const exists = await client.query(
        `SELECT milestone.completed_at
         FROM build_journey_milestones AS milestone
         JOIN community_build_journeys AS journey ON journey.id = milestone.journey_id
         WHERE journey.community_name = $1 AND journey.id = $2 AND milestone.id = $3
           AND journey.status <> 'completed'`,
        [community, journeyId, milestoneId]
      );
      if (!exists.rowCount) return null;
      if (!exists.rows[0].completed_at) return null;
    }
    await client.query(
      'UPDATE community_build_journeys SET updated_at = $3 WHERE community_name = $1 AND id = $2',
      [community, journeyId, completedAt]
    );
    return queryBuildJourney(client, community, journeyId);
  });
}

async function addBuildJourneyUpdate(community, journeyId, update) {
  return withTransaction(async (client) => {
    const membership = await client.query(
      `SELECT 1 FROM build_journey_members AS member
       JOIN community_build_journeys AS journey ON journey.id = member.journey_id
       WHERE journey.community_name = $1 AND journey.id = $2
         AND member.user_id = $3 AND journey.status <> 'completed'`,
      [community, journeyId, update.author]
    );
    if (!membership.rowCount) {
      const journey = await client.query(
        'SELECT status FROM community_build_journeys WHERE community_name = $1 AND id = $2',
        [community, journeyId]
      );
      if (!journey.rowCount) return null;
      throw createError(403, 'Join an active build journey before posting an update.');
    }
    await client.query(
      `INSERT INTO build_journey_updates (id, journey_id, user_id, kind, body, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [update.id, journeyId, update.author, update.kind, update.message, update.createdAt]
    );
    await client.query(
      `DELETE FROM build_journey_updates
       WHERE journey_id = $1 AND id NOT IN (
         SELECT id FROM build_journey_updates WHERE journey_id = $1
         ORDER BY created_at DESC LIMIT 100
       )`,
      [journeyId]
    );
    await client.query(
      'UPDATE community_build_journeys SET updated_at = $3 WHERE community_name = $1 AND id = $2',
      [community, journeyId, update.createdAt]
    );
    return queryBuildJourney(client, community, journeyId);
  });
}

async function completeBuildJourney(community, journeyId, userId, completedAt) {
  const result = await pool.query(
    `UPDATE community_build_journeys
     SET status = 'completed', updated_at = $4
     WHERE community_name = $1 AND id = $2 AND created_by = $3 AND status <> 'completed'
     RETURNING id`,
    [community, journeyId, userId, completedAt]
  );
  if (!result.rowCount) {
    const journey = await pool.query(
      'SELECT created_by FROM community_build_journeys WHERE community_name = $1 AND id = $2',
      [community, journeyId]
    );
    if (!journey.rowCount) return null;
    if (journey.rows[0].created_by !== userId) {
      throw createError(403, 'Only the journey creator can mark it complete.');
    }
  }
  return getBuildJourney(community, journeyId);
}

async function getCareerProfile(userId) {
  const result = await pool.query(
    'SELECT profile FROM career_profiles WHERE user_id = $1',
    [userId]
  );
  return result.rows[0] ? result.rows[0].profile : null;
}

async function saveCareerProfile(userId, profile) {
  const result = await pool.query(
    `INSERT INTO career_profiles (user_id, profile, updated_at)
     VALUES ($1, $2::JSONB, $3)
     ON CONFLICT (user_id) DO UPDATE
     SET profile = EXCLUDED.profile, updated_at = EXCLUDED.updated_at
     RETURNING profile`,
    [userId, JSON.stringify(profile), Date.now()]
  );
  return result.rows[0].profile;
}

async function createFeedback(feedback) {
  await pool.query(
    `INSERT INTO feedback_reports
       (id, user_id, type, summary, details, current_view, viewport, status, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      feedback.id, feedback.userId, feedback.type, feedback.summary, feedback.details,
      feedback.currentView, feedback.viewport, feedback.status, feedback.createdAt
    ]
  );
}

async function getAdminOverview(limit, offset) {
  const [usersResult, countResult, feedbackResult] = await Promise.all([
    pool.query('SELECT COUNT(*) AS count FROM users'),
    pool.query('SELECT COUNT(*) AS count FROM feedback_reports'),
    pool.query(
      `SELECT id, user_id, type, summary, details, current_view, viewport, status, created_at
       FROM feedback_reports
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    )
  ]);
  return {
    registeredCount: Number(usersResult.rows[0].count),
    feedbackCount: Number(countResult.rows[0].count),
    feedback: feedbackResult.rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      type: row.type,
      summary: row.summary,
      details: row.details,
      currentView: row.current_view,
      viewport: row.viewport,
      status: row.status,
      createdAt: Number(row.created_at)
    }))
  };
}

async function updateFeedbackStatus(feedbackId, status) {
  const result = await pool.query(
    `UPDATE feedback_reports SET status = $2
     WHERE id = $1
     RETURNING id, user_id, type, summary, details, current_view, viewport, status, created_at`,
    [feedbackId, status]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    summary: row.summary,
    details: row.details,
    currentView: row.current_view,
    viewport: row.viewport,
    status: row.status,
    createdAt: Number(row.created_at)
  };
}

async function createSession(tokenHash, userId, expiresAt) {
  await pool.query(
    'INSERT INTO app_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
    [tokenHash, userId, expiresAt]
  );
}

async function getSessionUserId(tokenHash) {
  const result = await pool.query(
    'SELECT user_id FROM app_sessions WHERE token_hash = $1 AND expires_at > now()',
    [tokenHash]
  );
  return result.rows[0] && result.rows[0].user_id;
}

async function deleteSession(tokenHash) {
  await pool.query('DELETE FROM app_sessions WHERE token_hash = $1', [tokenHash]);
}

async function close() {
  await pool.end();
}

async function healthCheck() {
  await pool.query('SELECT 1');
  return 'postgresql';
}

module.exports = {
  areUserFriends,
  close,
  communityExists,
  createCommunity,
  createSession,
  createUser,
  getCareerProfile,
  deleteSession,
  getAuthUser,
  getCommunityHistory,
  getDirectHistory,
  getProfile,
  getPublicProfile,
  getSessionUserId,
  healthCheck,
  initializeStorage,
  listCommunityTasks,
  listBuildJourneys,
  listCommunities,
  pool,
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
  sendFriendRequest,
  updateFeedbackStatus,
  updateCommunityTaskStatus,
  updateProfile,
  userExists
};
