const sessions = require('../services/sessions');
const communitiesService = require('../services/communities');
const messagesService = require('../services/messages');
const socialService = require('../services/social');
const { normalizeCommunityId } = require('../services/identifiers');

function attachRealtime(io) {
  const onlineUsers = new Map();
  const userSockets = new Map();

  function runSocketAction(socket, name, action) {
    Promise.resolve()
      .then(action)
      .catch((error) => {
        console.error(`Socket action "${name}" failed:`, error);
        const message = error.status
          ? error.message
          : 'Chat is temporarily unavailable. Please try again.';
        if (name === 'auth') socket.emit('auth:error', message);
        else socket.emit('chat:error', message);
      });
  }

  io.on('connection', (socket) => {
    socket.on('auth', (token) => runSocketAction(socket, 'auth', async () => {
      const userId = await sessions.getUserId(token);
      if (!userId) {
        socket.emit('auth:error', 'Your session expired. Please sign in again.');
        return;
      }

      const previous = onlineUsers.get(socket.id);
      if (previous) {
        const oldSockets = userSockets.get(previous);
        if (oldSockets) oldSockets.delete(socket.id);
      }
      onlineUsers.set(socket.id, userId);
      const sockets = userSockets.get(userId) || new Set();
      sockets.add(socket.id);
      userSockets.set(userId, sockets);
      io.emit('presence:count', onlineUsers.size);
    }));

    socket.on('community:join', (name) => runSocketAction(socket, 'community:join', async () => {
      const userId = onlineUsers.get(socket.id);
      if (!userId) return;
      if (!await communitiesService.communityExists(name)) {
        socket.emit('chat:error', 'That community no longer exists.');
        return;
      }
      const currentRoom = socket.data.communityRoom;
      if (currentRoom) socket.leave(currentRoom);
      const room = `community:${name}`;
      socket.join(room);
      socket.data.communityRoom = room;
      socket.to(room).emit('system', `${userId} joined ${name}.`);
      socket.emit('history', {
        community: name,
        messages: await messagesService.getCommunityHistory(name)
      });
    }));

    socket.on('community:message', (payload = {}) => runSocketAction(socket, 'community:message', async () => {
      const userId = onlineUsers.get(socket.id);
      const community = typeof payload.community === 'string' ? payload.community : '';
      const text = typeof payload.text === 'string' ? payload.text.trim().slice(0, 2000) : '';
      const room = `community:${community}`;
      if (!userId || !text || socket.data.communityRoom !== room) return;

      const message = { from: userId, text, ts: Date.now() };
      await messagesService.saveCommunityMessage(community, message);
      socket.to(room).emit('message', message);
    }));

    socket.on('private:message', (payload = {}) => runSocketAction(socket, 'private:message', async () => {
      const fromId = onlineUsers.get(socket.id);
      const toId = normalizeCommunityId(payload.to);
      const text = typeof payload.text === 'string' ? payload.text.trim().slice(0, 2000) : '';
      if (!fromId || !toId || !text) return;

      if (!await socialService.areFriends(fromId, toId)) {
        socket.emit('chat:error', 'You can only message a friend.');
        return;
      }

      const message = { from: fromId, text, ts: Date.now() };
      await messagesService.saveDirectMessage(fromId, toId, message);
      (userSockets.get(toId) || new Set()).forEach((socketId) => {
        io.to(socketId).emit('private:message', message);
      });
    }));

    socket.on('disconnect', () => {
      const userId = onlineUsers.get(socket.id);
      if (userId) {
        const sockets = userSockets.get(userId);
        if (sockets) {
          sockets.delete(socket.id);
          if (!sockets.size) userSockets.delete(userId);
        }
      }
      onlineUsers.delete(socket.id);
      io.emit('presence:count', onlineUsers.size);
    });
  });

  return { userSockets };
}

module.exports = attachRealtime;
