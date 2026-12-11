// Production and the existing Android preview keep their original identities.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== "ios-preview") return config
  return {
    ...config,
    name: "Heartspirit Preview",
    scheme: "heartspirit-preview",
    ios: {
      ...config.ios,
      bundleIdentifier: "com.raised-vibes.heartspirit.preview",
    },
  }
}
