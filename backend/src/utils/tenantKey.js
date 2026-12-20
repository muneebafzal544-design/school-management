const { schemaStore } = require('../db');

// Every school numbers its buses, rooms and users from 1, so anything shared by
// the whole server (socket rooms, in-memory caches) is keyed by school as well.
module.exports = (name) => `${schemaStore.getStore() || 'public'}|${name}`;
