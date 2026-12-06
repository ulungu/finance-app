const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Allow importing Drizzle migration files (.sql).
config.resolver.sourceExts.push('sql');

module.exports = config;
