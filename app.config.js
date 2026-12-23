const appJson = require('./app.json');

module.exports = () => {
  const baseUrl = (process.env.EXPO_PUBLIC_BASE_URL || '').trim();
  return {
    ...appJson.expo,
    ...(baseUrl
      ? {
          experiments: {
            ...(appJson.expo.experiments || {}),
            baseUrl,
          },
        }
      : {}),
  };
};
