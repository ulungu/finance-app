module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Drizzle migrations are .sql files that get inlined into the bundle.
    plugins: [['inline-import', { extensions: ['.sql'] }]],
  };
};
